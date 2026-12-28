// Signing in with Google, tried from end to end in a real browser: the built website at its real addresses, the real Supabase
// library and the real database rules (the migrations, in a Postgres of its own), with stand-ins for Google's page and for
// Supabase's sign-in server. Nothing of it touches the network or the live project.
//
//   npm run build && NODE_PATH=$(npm root -g) node scripts/signin-check.mjs [part of a step's name]
//
// Run it after a change to src/sync/, to signing in or to what the website does at its old address. Exits 1 on a miss.
// What it cannot try is Google's own dialog in the Android app: that takes a real phone.
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
const { chromium } = createRequire(import.meta.url)('playwright');
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const NEW = 'https://calsandreps.vercel.app/', OLD = 'https://cut-to-90.vercel.app/', SB = 'https://yqgvnqeexiytedrwjkzw.supabase.co';
const ALLOWED = [NEW, NEW + 'delete-account.html'];
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2', wasm: 'application/wasm' };
const vercel = JSON.parse(readFileSync(`${REPO}/vercel.json`, 'utf8'));
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };

async function world() {
  const src = readFileSync(`${REPO}/tests/pg.ts`, 'utf8');
  const db = new PGlite();
  await db.exec(/SUPABASE_STUBS = `([\s\S]*?)`;/.exec(src)[1]);
  for (const f of [...src.matchAll(/migrations\/(\w+\.sql)/g)].map((m) => m[1])) await db.exec(readFileSync(`${REPO}/supabase/migrations/${f}`, 'utf8'));
  /** The people Google knows, by email; `id` once they have an account here. */
  const people = {}, codes = new Map(), refresh = new Map();
  let line = Promise.resolve();
  const asUser = (uid, sql, args = []) => (line = line.catch(() => {}).then(async () => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
    try { return await db.query(sql, args); } finally { await db.exec('reset role'); }
  }));
  const admin = (sql, args) => (line = line.catch(() => {}).then(() => db.query(sql, args)));
  const session = async (email) => {
    const p = (people[email] ??= { email });
    if (!p.id || !(await admin('select 1 from auth.users where id = $1', [p.id])).rows.length) { p.id = randomUUID(); p.made = new Date().toISOString(); await admin('insert into auth.users (id) values ($1)', [p.id]); }
    const r = randomUUID(), exp = Math.floor(Date.now() / 1000) + 3600; refresh.set(r, email);
    const user = { id: p.id, aud: 'authenticated', role: 'authenticated', email, created_at: p.made, last_sign_in_at: new Date().toISOString(), app_metadata: { provider: 'google' }, user_metadata: { full_name: email }, identities: [] };
    return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: p.id, role: 'authenticated', exp, email })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: r, user };
  };
  const w = { db, people, admin, asUser, log: [] };
  w.rows = async (email) => (people[email]?.id ? (await admin('select kind, id, data, deleted_at is not null as deleted from public.sync_records where user_id = $1 order by kind, id', [people[email].id])).rows : []);
  w.accounts = async () => (await admin('select count(*)::int as n from auth.users')).rows[0].n;

  w.browser = await chromium.launch();
  /** One phone's browser. `net.mode`: ok, off, or stall; `net.left`: how many more answers of the server come before the signal is gone. */
  w.phone = async (name, { google = ['priya@example.com'], save, width = 360, dark = false, big = 1, at = NEW, ...more } = {}) => {
    const net = { mode: 'ok', left: Infinity, slow: 0 };
    const ctx = await w.browser.newContext({ viewport: { width, height: 760 }, colorScheme: dark ? 'dark' : 'light', isMobile: true, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true, ...more });
    if (save) await ctx.addInitScript(([s, o]) => { if (location.origin + '/' === o && !localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('cutto90.state', s); } }, [JSON.stringify(save), at]);
    if (big > 1) await ctx.addInitScript((k) => addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = 16 * k + 'px'; }), big);
    const site = async (route) => {
      const u = new URL(route.request().url());
      if (net.mode === 'off') return route.abort('internetdisconnected');
      // Playwright does not see what a redirect leads to, so the page goes there by itself.
      const moved = (vercel.redirects ?? []).find((r) => r.source === u.pathname && r.has.every((h) => h.type === 'host' && h.value === u.host));
      if (moved) return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(moved.destination)})</script>` });
      const path = `${REPO}/dist${u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)}`;
      if (!existsSync(path) || !statSync(path).isFile()) return route.fulfill({ status: 404, body: 'not found' });
      const headers = Object.assign({}, ...vercel.headers.filter((h) => new RegExp(`^${h.source}$`).test(u.pathname) && (!h.has || h.has.every((x) => x.value === u.host))).map((h) => Object.fromEntries(h.headers.map((x) => [x.key, x.value]))));
      return route.fulfill({ body: readFileSync(path), contentType: TYPE[path.split('.').pop()] ?? 'application/octet-stream', headers });
    };
    await ctx.route(`${NEW}**`, site);
    await ctx.route(`${OLD}**`, site);
    await ctx.route(`${SB}/**`, async (route) => {
      const q = route.request(), u = new URL(q.url()), json = (status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) }).catch(() => {});
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (net.mode === 'off' || net.left <= 0) return route.abort('internetdisconnected').catch(() => {});
      if (net.mode === 'stall') return; // no answer, for ever
      net.left--;
      if (net.slow) await new Promise((r) => setTimeout(r, net.slow));
      w.log.push(`${name} ${q.method()} ${u.pathname}${u.search.slice(0, 60)}`);
      if (u.pathname === '/auth/v1/authorize') {
        const p = Object.fromEntries(u.searchParams), to = ALLOWED.includes(p.redirect_to) ? p.redirect_to : NEW;
        w.asked = p;
        const link = (email) => { const code = randomUUID(); codes.set(code, { email, challenge: p.code_challenge }); return `${to}?code=${code}`; };
        const no = 'error=access_denied&error_code=access_denied&error_description=The+user+denied+the+request';
        return route.fulfill({ contentType: 'text/html', body: `<meta name=viewport content="width=device-width"><h1>Choose an account</h1>${google.map((e) => `<p><a href="${link(e)}">${e}</a>`).join('')}<p><a href="${to}?${no}#${no}">Cancel</a>` });
      }
      const uid = (() => { try { return JSON.parse(Buffer.from((q.headers().authorization ?? '').split('.')[1], 'base64url').toString()).sub ?? null; } catch { return null; } })();
      const body = (() => { try { return q.postDataJSON() ?? {}; } catch { return {}; } })();
      if (u.pathname === '/auth/v1/token') {
        if (u.searchParams.get('grant_type') === 'pkce') {
          const c = codes.get(body.auth_code); codes.delete(body.auth_code);
          if (!c || createHash('sha256').update(body.code_verifier).digest('base64url') !== c.challenge) return json(400, { code: 'bad_code_verifier', message: 'code challenge does not match previously saved code verifier' });
          return json(200, await session(c.email));
        }
        // Straight from Google: its signed note about the person, for this one sign-in (src/sync/google.ts).
        if (u.searchParams.get('grant_type') === 'id_token') {
          const note = JSON.parse(Buffer.from(body.id_token.split('.')[1], 'base64url').toString());
          return createHash('sha256').update(body.nonce ?? '').digest('hex') === note.nonce ? json(200, await session(note.email)) : json(400, { code: 'bad_jwt', message: 'Nonces mismatch' });
        }
        const email = refresh.get(body.refresh_token); refresh.delete(body.refresh_token);
        if (!email || !(await admin('select 1 from auth.users where id = $1', [people[email].id])).rows.length) return json(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found' });
        return json(200, await session(email));
      }
      if (u.pathname === '/auth/v1/logout') return json(204);
      if (u.pathname === '/auth/v1/user') return (await admin('select 1 from auth.users where id = $1', [uid])).rows.length ? json(200, { id: uid }) : json(403, { code: 403, error_code: 'user_not_found', msg: 'User from sub claim in JWT does not exist' });
      const fn = u.pathname.split('/').pop();
      try {
        if (fn === 'sync_push') return json(200, (await asUser(uid, 'select coalesce(jsonb_agg(t), $2::jsonb) as rows from public.sync_push($1::jsonb) t', [JSON.stringify(body.ops), '[]'])).rows[0].rows);
        if (fn === 'sync_pull') return json(200, (await asUser(uid, 'select coalesce(jsonb_agg(t), $3::jsonb) as rows from public.sync_pull($1, $2) t', [body.after_rev, body.max_rows, '[]'])).rows[0].rows);
        if (fn === 'delete_my_account') { await asUser(uid, 'select public.delete_my_account()'); return json(204); }
      } catch (e) { return json(400, { code: e.code, message: e.message }); }
      return json(404, { message: `nothing at ${u.pathname}` });
    });
    // Google's own page, where the website goes since 27 December 2026. By way of the sign-in server (/authorize above) go the page
    // for deleting an account and a build made with VITE_GOOGLE_DIRECT=0.
    await ctx.route('https://accounts.google.com/**', async (route) => {
      if (net.mode === 'off') return route.abort('internetdisconnected');
      const q = Object.fromEntries(new URL(route.request().url()).searchParams), at = (more) => `${q.redirect_uri}#state=${q.state}&${more}`;
      w.asked = { ...q, redirect_to: q.redirect_uri };
      if (q.redirect_uri !== NEW || q.response_type !== 'id_token' || !q.nonce) return route.fulfill({ status: 400, body: 'redirect_uri_mismatch' });
      const link = (email) => at(`id_token=${b64({ alg: 'RS256' })}.${b64({ email, nonce: q.nonce })}.sig&authuser=0`);
      return route.fulfill({ contentType: 'text/html', body: `<meta name=viewport content="width=device-width"><h1>Choose an account</h1>${google.map((e) => `<p><a href="${link(e)}">${e}</a>`).join('')}<p><a href="${at('error=access_denied')}">Cancel</a>` });
    });
    await ctx.route(/open(foodfacts)|ingest\.us\.sentry|youtube/, (r) => r.abort());
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET|Failed to load resource/.test(m.text()) && errors.push(m.text()));
    const me = {
      name, ctx, p, net, errors,
      open: (path = '') => p.goto((at === OLD ? OLD : NEW) + path).then(() => p.waitForTimeout(700)),
      tap: async (q) => { await p.locator(q).first().click({ timeout: 5000 }); await p.waitForTimeout(350); },
      text: (q = 'body') => p.locator(q).first().innerText({ timeout: 3000 }),
      toast: () => p.evaluate(() => document.querySelector('#toastbox')?.innerText.trim() ?? ''),
      tab: () => p.evaluate(() => document.body.dataset.tab),
      state: () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('cutto90'); r.onsuccess = () => { const t = r.result.transaction('kv').objectStore('kv'), g = t.getAll(), k = t.getAllKeys(); k.onsuccess = () => { r.result.close(); const o = Object.fromEntries(k.result.map((x, i) => [x, g.result[i]])); o.state ??= JSON.parse(localStorage.getItem('cutto90.state') ?? 'null'); ok(o); }; }; })),
      /** Agrees in the sheet, then takes one of the accounts of Google's page, or Cancel. */
      google: async (who) => { await me.tap('[data-act="signinok"]'); await p.waitForURL(/\/authorize|accounts\.google/); await p.getByRole('link', { name: who }).click(); await p.waitForURL(/vercel\.app/); },
      offline: async (off) => { net.mode = off ? 'off' : 'ok'; await ctx.setOffline(off); },
    };
    return me;
  };
  return w;
}
let bad = 0;
const ok = (cond, what, more = '') => { if (!cond) bad++; console.log(`${cond ? 'ok ' : 'BAD'} ${what}${cond ? '' : ` | ${typeof more === 'string' ? more : JSON.stringify(more)}`}`.slice(0, 400)); };
const firstDiff = (a, b, p = '') => { if (JSON.stringify(a) === JSON.stringify(b)) return ''; if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], `${p}/${k}`); if (d) return d; } return `${p}: ${JSON.stringify(a)?.slice(0, 80)} <> ${JSON.stringify(b)?.slice(0, 80)}`; };
const done = () => { console.log(bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0); };
/** What an account holds of a save, for comparing two phones. */
const core = (s) => { const v = (s.state?.v?.days ? s.state.v : s.state) ?? s; const days = Object.fromEntries(Object.entries(v.days).filter(([, d]) => d.e.length || d.w || d.st || d.steps || d.hide).map(([k, d]) => [k, { ...d, e: [...d.e].sort((a, b) => (a.id < b.id ? -1 : 1)) }])); return sort({ profile: v.profile, targets: v.targets, prefs: { ...v.prefs, crash: 0, meals: 0, health: 0, ckSeen: 0 }, days, weights: v.weights, tape: v.tape ?? {}, lifts: Object.fromEntries(Object.entries(v.lifts).filter(([, l]) => l.done)), myFoods: [...v.myFoods].sort((a, b) => (a.id < b.id ? -1 : 1)), favs: v.favs ?? [], shop: v.shop, prep: v.prep, prog: v.prog ?? null, mealplan: v.mealplan ?? null }); };
const sort = (x) => (Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined && x[k] !== null).map((k) => [k, sort(x[k])])) : x);
const same = (a, b) => JSON.stringify(core(a)) === JSON.stringify(core(b));
const diff = (a, b) => firstDiff(core(a), core(b));

/** A phone that has been in use for a while. */
const days = {}, weights = {};
for (let i = 1; i <= 40; i++) {
  const d = new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA');
  days[d] = { e: ['b', 'l', 'd', 's'].map((slot, k) => ({ id: `e${i}-${k}`, slot, name: `Food ${i * k}`, fid: null, g: 100 + k, v: [300 + i, 20], t: Date.now() - i * 864e5 + k })), w: 250 * (1 + (i % 9)), st: 4000 + i };
  weights[d] = 80 + i / 10;
}
const state = { v: 2, profile: { sex: 'f', age: 34, heightCm: 160, startKg: 84, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' }, targets: { kcal: 1730, protein: 120, carbs: 180, fat: 50, fibre: 30, custom: true }, prefs: { plan: true, haptics: true, crash: false, currency: 'INR', gymDays: [2] }, days, weights, lifts: {}, myFoods: [], prep: {}, shop: { items: [], have: {}, trim: false, checked: '2026-11-24' } };

const w = await world(), P = 'priya@example.com', M = 'mum@example.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv[2]; const step = async (name, f) => { if (only && !name.includes(only)) return; console.log(`--- ${name}`); try { await f(); } catch (e) { ok(false, name, e.message.split('\n')[0]); } };

await step('blank phone first', async () => {
  const b = await w.phone('blank', { google: [P, M] }), a = await w.phone('real', { save: state });
  await b.open(); await b.tap('[data-act="signin"]'); await b.google(P); await wait(1500);
  ok(await b.p.locator('.s1').isVisible(), 'with an empty account the questions come next', await b.text('#view'));
  ok(await b.tab() === 'welcome' && /Signed in as priya@example.com/.test(await b.text('.wzback')), 'the welcome stays and says who is signed in', await b.text('.wzback'));
 
  ok((await w.rows(P)).length === 0, 'nothing of the blank phone is in the account', await w.rows(P));
  await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(P); await wait(2500);
  ok(core(await a.state()).targets.kcal === 1730, 'the phone with the real targets keeps them', core(await a.state()).targets);
  await b.p.evaluate(() => dispatchEvent(new Event('online'))); await wait(2000);
  ok(await b.tab() === 'today' && same(await a.state(), await b.state()), 'the blank phone gets everything', diff(await a.state(), await b.state()));
  ok(!a.errors.length && !b.errors.length, 'no errors', [...a.errors, ...b.errors]); await a.ctx.close(); await b.ctx.close();
});
await step('new person', async () => {
  // Nobody has an account yet: from Google's page through the three steps to Today, on a good line, a slow one and one that dies (28 December 2026).
  for (const [how, net] of [['a good line', {}], ['a slow line', { slow: 1500 }], ['a line that dies after the sign-in', { left: 2 }]]) {
    const who = `new-${how.length}@example.com`, n = await w.phone(`new ${how}`, { google: [who] });
    await n.open(); await n.tap('[data-act="signin"]'); await n.tap('[data-act="signinok"]'); await n.p.waitForURL(/accounts\.google/); Object.assign(n.net, net);
    await n.p.getByRole('link', { name: who }).click(); await n.p.waitForURL(/vercel\.app/);
    const t0 = Date.now(); await n.p.locator('.s1').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    ok(await n.p.locator('.s1').isVisible(), `${how}: the questions come after ${Math.round((Date.now() - t0) / 100) / 10} s`, await n.text('#view'));
    await n.tap('[data-act="psex"][data-k="m"]'); for (const [k, v] of [['age', '29'], ['start', '82'], ['height', '176']]) await n.p.fill(`.s1 [name=${k}]`, v);
    await n.p.evaluate(() => { dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
    await n.tap('.s1 [data-act="wstep"][data-k="2"]'); await wait(900);
    ok(await n.p.locator('.s2').isVisible(), `${how}: Continue opens step 2, and it stays open`, [await n.toast(), await n.text('#view')]);
    await n.p.fill('[name=goal]', '74'); await n.tap('[data-act="pactivity"] >> nth=1'); await n.tap('.s2 [data-act="wstep"][data-k="3"]');
    await n.tap('[data-act="pdiet"] >> nth=0'); await n.tap('[data-act="pmove"][data-k="gym"]'); await n.tap('.s3 .btn >> nth=-1'); await wait(700);
    ok(await n.tab() === 'today', `${how}: Start opens Today`, [await n.toast(), await n.tab()]);
    ok(!n.errors.length, 'no errors', n.errors); await n.ctx.close();
  }
});
await step('wrong account', async () => {
  const b = await w.phone('wrong', { google: [P, M] });
  await b.open(); await b.tap('[data-act="signin"]'); await b.google(M); await wait(1500);
  await b.tap('[data-act="wzout"]'); await wait(800);
  ok(/Continue with Google/.test(await b.text('.wzhello')), 'signed out again from the welcome, back at the first choice', await b.text('#view'));
  ok(!(await b.p.evaluate(() => localStorage.getItem('calsandreps-auth'))), 'no session is left');
  await b.tap('[data-act="signin"]'); await b.google(P); await wait(2500);
  ok(await b.tab() === 'today' && core(await b.state()).targets.kcal === 1730, 'the right account brings the data', await b.tab());
  ok((await w.rows(M)).length === 0, 'nothing went into the wrong account'); ok(!b.errors.length, 'no errors', b.errors); await b.ctx.close();
});
await step('cancelled', async () => {
  const b = await w.phone('cancel'), a = await w.phone('cancel2', { save: state });
  await b.open(); await b.tap('[data-act="signin"]'); await b.google('Cancel'); await wait(900);
  ok(/Continue with Google/.test(await b.text('.wzhello')) && b.p.url() === NEW, 'back at the choice, address clean', [await b.text('.wzhello'), b.p.url()]);
  ok(/Google closed without signing you in/.test(await b.text('.wzhello')), 'and it says that nobody is signed in', await b.text('.wzhello')); if (process.env.SHOT) await b.p.screenshot({ path: process.env.SHOT });
  await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google('Cancel'); await wait(900);
  ok(/Sign-in cancelled/.test(await a.toast()) && a.p.url() === NEW + '#settings', 'and in Settings', [await a.toast(), a.p.url()]);
  await a.p.goto(NEW + '?code=used-before'); await wait(1500);
  ok(/Couldn’t sign in with Google|Google didn’t finish the sign-in/.test(await a.toast()) && a.p.url() === NEW + '#settings', 'a code that is not ours is refused with words', [await a.toast(), a.p.url()]);
  await a.offline(true); await a.tap('[data-act="signin"]'); await a.tap('[data-act="signinok"]'); await wait(500);
  ok(/offline/.test(await a.toast()), 'offline is said before the page is left', await a.toast());
  await b.ctx.close(); await a.ctx.close();
});
await step('signal lost', async () => {
  const b = await w.phone('lost');
  await b.open(); await b.tap('[data-act="signin"]');
  // One answer for the code, one for the first page of records, then nothing.
  await b.tap('[data-act="signinok"]'); await b.p.waitForURL(/\/authorize|accounts\.google/); b.net.left = 2; await b.p.getByRole('link', { name: P }).click(); await b.p.waitForURL(/vercel\.app/); await wait(1500);
  ok(await b.tab() === 'today', 'what has come is shown', await b.tab());
  b.net.left = Infinity; await wait(3500);
  await b.p.goto(NEW + '#settings?account'); await wait(400); ok(/Synced just now/.test(await b.text('#view')), 'and goes on by itself', await b.text('#view'));
  ok(core(await b.state()).targets.kcal === 1730, 'with everything', '');
  await b.ctx.close();
});
await step('two windows', async () => {
  const a = await w.phone('win'); await a.open(); await a.tap('[data-act="signin"]'); await a.google(P); await wait(2000);
  const q = await a.ctx.newPage(); await q.goto(NEW + '#settings'); await q.waitForTimeout(2500);
  ok(/priya@example.com/.test(await q.locator('#view').innerText()), 'a second window is signed in too');
  await a.p.evaluate(() => { location.hash = '#settings?account'; }); await wait(500); await a.tap('[data-act="signout"]'); await a.tap('[data-act="signoutclear"]'); await wait(2500);
  ok(await a.tab() === 'welcome', 'signed out and removed: the welcome', await a.tab());
  const kv = await a.state(), ls = await a.p.evaluate(() => Object.keys(localStorage));
  ok(!kv['backup-before-sync'] && !core(kv).profile && !Object.keys(core(kv).days).length && !ls.some((k) => /auth/.test(k)), 'nothing of the person is left on the phone', [Object.keys(kv), ls]);
  ok((await q.evaluate(() => document.body.dataset.tab)) === 'welcome', 'the other window goes to the welcome too', await q.evaluate(() => document.body.dataset.tab));
  ok((await w.rows(P)).filter((r) => !r.deleted).length > 150, 'the account keeps everything', (await w.rows(P)).filter((r) => !r.deleted).length);
  await a.ctx.close();
});
await step('sign out', async () => {
  const a = await w.phone('out', { save: state }); await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(P); await wait(2500);
  const before = core(await a.state()), out = async () => { await a.p.evaluate(() => { location.hash = '#settings?account'; }); await wait(500); await a.tap('[data-act="signout"]'); };
  // No signal, and something the account does not have yet: nothing goes, the sheet says why, and the person is still signed in.
  await a.offline(true); await a.p.evaluate(() => { location.hash = '#today'; }); await wait(400); await a.tap('[data-act="wopen"]'); await a.p.fill('form[data-form="wsheet"] [name="kg"]', '83.3'); await a.tap('form[data-form="wsheet"] .btn'); await wait(600);
  await out(); await a.tap('#sheet [data-act="signoutclear"]'); await wait(1500);
  ok(/not uploaded yet/.test(await a.text('#sheet')) && /Nothing was removed/.test(await a.text('#sheet')) && await a.tab() === 'settings', 'offline it says why and takes nothing away', await a.text('#sheet'));
  await a.offline(false); await wait(300); await a.tap('#sheet [data-act="signoutclear"]'); await wait(2500);
  ok(await a.tab() === 'welcome' && /Continue with Google/.test(await a.text('.wzhello')), 'then it leads to the start page', [await a.tab(), await a.text('#view')]);
  for (const h of ['#today', '#progress', '#settings', '#settings?account', '#meals']) { await a.p.evaluate((x) => { location.hash = x; }, h); await wait(250); ok(await a.tab() === 'welcome', `${h} opens nothing`, await a.tab()); }
  await a.p.goBack().catch(() => {}); await wait(400); ok(await a.tab() === 'welcome', 'nor does Back', await a.tab());
  await a.p.reload(); await wait(1200); ok(await a.tab() === 'welcome' && !Object.keys(core(await a.state()).weights).length, 'nor a new start', core(await a.state()).weights);
  await a.tap('[data-act="signin"]'); await a.google(P); await wait(2800);
  const after = core(await a.state()), T = Object.keys(after.weights).sort().pop();
  ok(await a.tab() === 'today' && after.weights[T] === 83.3 && Object.keys(after.days).length === Object.keys(before.days).length && after.targets.kcal === before.targets.kcal, 'signing in brings everything back, the last change too', [await a.tab(), after.weights[T]]);
  ok(!a.errors.length, 'no errors', a.errors); await a.ctx.close();
});
await step('two people', async () => {
  // Priya signs out without a signal and goes on without an account, so her log stays open; then Mum signs in on the same phone.
  const a = await w.phone('family', { save: state, google: [P, M] }), m = await w.phone('mums', { google: [M] });
  await m.open(); await m.tap('[data-act="signin"]'); await m.google(M); await wait(1500);
  await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(P); await wait(2500);
  await a.offline(true); await a.p.evaluate(() => { location.hash = '#today'; }); await wait(300); await a.tap('[data-act="wopen"]'); await a.p.fill('form[data-form="wsheet"] [name="kg"]', '91.7'); await a.tap('form[data-form="wsheet"] .btn'); await wait(600);
  await a.p.evaluate(() => { location.hash = '#settings?account'; }); await wait(400); await a.tap('[data-act="signout"]'); await a.tap('#sheet [data-act="signoutclear"]'); await wait(1500); await a.tap('#sheet [data-act="signoutkeep"]'); await wait(900);
  await a.offline(false); const mums = (await w.rows(M)).length;
  await a.p.evaluate(() => { location.hash = '#settings'; }); await wait(400); await a.tap('[data-act="signin"]'); await a.google(M); await wait(1800);
  ok(/Whose log is this/.test(await a.text('#sheet')), 'the phone asks whose log it is', await a.text('#sheet')); if (process.env.SHOTS) await a.p.screenshot({ path: `${process.env.SHOTS}/whose.png` });
  await a.tap('#sheet [data-act="whoseaside"]'); await wait(3000);
  ok(!Object.keys(core(await a.state()).weights).length && (await w.rows(M)).length <= mums + 3, 'nothing of hers is on the phone or in the other account', [(await w.rows(M)).length, mums, await a.text('#view')]);
  ok(/Step 1 of 3|Signed in as mum/.test(await a.text('#view')) && !/Getting what/.test(await a.text('#view')), 'an account with nothing in it goes on to the questions', await a.text('#view'));
  await a.tap('[data-act="wzout"]'); await wait(900); await a.tap('[data-act="signin"]'); await a.google(P); await wait(3000);
  const back = core(await a.state()), T = Object.keys(back.weights).sort().pop();
  ok(await a.tab() === 'today' && back.weights[T] === 91.7, 'and all of hers is back when she signs in, with what was never sent', [await a.tab(), back.weights[T]]);
  ok(!a.errors.length, 'no errors', a.errors); await a.ctx.close(); await m.ctx.close();
});
await step('gone without a word', async () => {
  // The account is deleted elsewhere while this phone has nothing to send.
  const G = 'gone@example.com', a = await w.phone('gone', { save: state, google: [G] }); await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(G); await wait(2500);
  await w.admin('delete from auth.users where id = $1', [w.people[G].id]);
  await a.p.evaluate(() => { location.hash = '#settings?account'; }); await wait(500); await a.tap('[data-act="signout"]'); await a.tap('#sheet [data-act="signoutclear"]'); await wait(1800);
  ok(/Your account was deleted/.test(await a.toast()) && Object.keys(core(await a.state()).days).length > 0 && await a.tab() === 'settings', 'signing out keeps the only copy and says so', [await a.toast(), await a.tab()]);
  ok(/Sign in with Google/.test(await a.text('#view')) || !/gone@example/.test(await a.text('#view')), 'and the account is no longer on the screen', await a.text('#view')); await a.ctx.close();
});
await step('back to the meal', async () => {
  const a = await w.phone('meal', { save: state }); await a.open('#today'); await a.tap('[data-act="logslot"][data-k="d"]'); await a.tap('[data-act="logdescribe"]'); await a.tap('#sheet [data-act="signin"]'); await a.google(P); await wait(3500);
  ok(await a.tab() === 'today' && /dinner/i.test(await a.text('#sheet')), 'signing in on the way to a meal leads back to that meal', [await a.tab(), await a.text('#sheet')]); if (process.env.SHOTS) await a.p.screenshot({ path: `${process.env.SHOTS}/meal.png` });
  ok(!a.errors.length, 'no errors', a.errors); await a.ctx.close();
});
await step('emptied elsewhere', async () => {
  const E = 'empty@example.com', a = await w.phone('ea', { save: state, google: [E] }), b = await w.phone('eb', { google: [E] });
  await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(E); await wait(2500); await b.open(); await b.tap('[data-act="signin"]'); await b.google(E); await wait(2500);
  await a.p.evaluate(() => { location.hash = '#settings?data'; }); await wait(400); await a.tap('[data-act="wipe"]'); await wait(600); await a.tap('[data-act="wipe"]'); await wait(3500);
  await b.p.evaluate(() => dispatchEvent(new Event('online'))); await wait(2500);
  ok(await b.tab() === 'welcome' && /deleted on another phone/.test(await b.text('#view')), 'the other phone says why its log is gone', await b.text('#view')); if (process.env.SHOTS) await b.p.screenshot({ path: `${process.env.SHOTS}/emptied.png` });
  await a.ctx.close(); await b.ctx.close();
});
await step('full account', async () => {
  const F = 'full@example.com', a = await w.phone('full', { save: state, google: [F] }); await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(F); await wait(2500);
  const n = (await w.admin("select count(*)::int as n from public.sync_records where user_id = $1 and deleted_at is null", [w.people[F].id])).rows[0].n;
  await w.admin(`create or replace function public.sync_room() returns table (max_records integer, max_bytes bigint) language sql stable set search_path = '' as $$ select ${n}, 25000000::bigint $$`);
  const log = async (q) => { await a.p.evaluate(() => { location.hash = '#today'; }); await wait(300); await a.tap('[data-act="logslot"][data-k="d"]'); await a.p.fill('#fq', q); await wait(900); await a.tap('#fres .radd'); await wait(300); await a.p.evaluate(() => document.querySelector('#sheet [data-act="closesheet"], #sheet .x')?.click()); };
  await log('banana'); await wait(4500);
  ok(/Your account is full/.test(await a.text('#view')), 'Today says that the account is full', (await a.text('#view')).slice(0, 200)); if (process.env.SHOTS) await a.p.screenshot({ path: `${process.env.SHOTS}/full.png` });
  await a.p.evaluate(async () => { document.querySelector('.mealopen, [data-act="mealopen"]'); });
  await w.admin("update public.sync_records set data = null, deleted_at = now() where ctid in (select ctid from public.sync_records where user_id = $1 and kind = 'entry' and deleted_at is null limit 2)", [w.people[F].id]); // as two foods deleted on another phone
  await a.p.evaluate(() => { location.hash = '#settings?account'; }); await wait(400); await a.tap('[data-act="syncnow"]'); await wait(2500);
  ok(/Synced just now/.test(await a.text('#view')), 'what is deleted makes room for the new one', await a.text('#view'));
  await a.p.evaluate(() => { location.hash = '#today'; }); await wait(500); ok(!/Your account is full/.test(await a.text('#view')), 'and the line is gone', '');
  await w.admin("create or replace function public.sync_room() returns table (max_records integer, max_bytes bigint) language sql stable set search_path = '' as $$ select 50000, (25 * 1024 * 1024)::bigint $$"); await a.ctx.close();
});
await step('old address', async () => {
  const b = await w.phone('oldblank', { at: OLD }), a = await w.phone('oldlog', { at: OLD, save: state });
  await b.open('#progress'); await wait(800); ok(b.p.url().startsWith(NEW), 'who has nothing there goes on to the new address', b.p.url());
  await a.open(); ok(a.p.url().startsWith(OLD), 'who has a log there stays', a.p.url());
  ok(/new address/.test(await a.text('#view')), 'and is told', '');
  const [d] = await Promise.all([a.p.waitForEvent('download', { timeout: 5000 }), a.tap('.moved [data-act="export"]')]); const file = await d.path();
  ok(JSON.parse(readFileSync(file, 'utf8')).targets.kcal === 1730, 'the backup downloads', '');
  await a.p.evaluate(() => { location.hash = '#settings'; }); await wait(500); ok(!/Sign in with Google/.test(await a.text('#view')) && /new address/.test(await a.text('#view')), 'no sign-in there, the card instead');
  await a.tap('.moved a.btn'); await wait(800); ok(a.p.url().startsWith(NEW) && await a.tab() === 'welcome', 'its button opens the new address', a.p.url());
  await a.p.setInputFiles('#importf', file); await wait(600); await a.tap('[data-act="restoreok"]'); await wait(900);
  ok(await a.tab() === 'today' && core(await a.state()).targets.kcal === 1730, 'and the backup comes in there', await a.tab());
  for (const f of ['privacy.html', 'delete-account.html']) { await b.p.goto(OLD + f); await wait(400); ok(b.p.url() === NEW + f, `${f} is redirected`, b.p.url()); }
  const r = await b.p.goto(OLD + 'yt.html?v=x').catch((e) => e); ok(b.p.url().startsWith(OLD) && r.status() === 200, 'the video relay is not', b.p.url());
  await a.ctx.close(); await b.ctx.close();
});
await step('deleted on the web', async () => {
  const a = await w.phone('del', { save: state }); await a.open('#settings'); await a.tap('[data-act="signin"]'); await a.google(P); await wait(2500);
  const q = await w.phone('delweb', { google: [P, M] }); await q.open('delete-account.html'); await q.tap('[data-act="signin"]'); await q.p.waitForURL(/\/authorize|accounts\.google/); await q.p.getByRole('link', { name: P }).click(); await q.p.waitForURL(/delete-account/); await wait(1200);
  const n = await w.accounts(); await q.tap('.ghost.danger'); await wait(500); await q.tap('.ghost.danger'); await wait(900);
  ok(await w.accounts() === n - 1, 'the account is gone from the server', await w.accounts());
  await a.p.evaluate(() => { location.hash = '#today'; }); await wait(400); await a.tap('[data-act="h2oadd"]'); await wait(4500);
  ok(/Your account was deleted, so this phone is signed out/.test(await a.toast()), 'the phone says that it is signed out', await a.toast());
  ok(core(await a.state()).targets.kcal === 1730 && Object.keys(core(await a.state()).days).length > 5, 'and keeps everything on it');
  await a.p.evaluate(() => { location.hash = '#settings'; }); await wait(500); ok(/Sign in with Google to keep/.test(await a.text('#view')), 'Settings offers to sign in again', '');
  await a.ctx.close(); await q.ctx.close();
});
done();
