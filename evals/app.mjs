// The AI test in the app: the real app in a browser, the real server code (supabase/functions/ai-food) and the real AI.
// For every case of evals/appcases.mjs it does what a person does, adds the meal or the workout, and reads what was saved.
// Needs the key and the address of the AI service, a build in dist/ and Playwright. Run by hand: Actions, AI test set, with the kinds in "app".
//   ONLY=label,pack   which kinds   TIMES=3   how often each   AT=5   how many at once   EFFORT=low   to try more thinking
import { chromium } from 'playwright';
import ts from 'typescript';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DISHES, FIXES, LABELS, NONSENSE, PACKS, PLATES, TOLD, TYPED } from './appcases.mjs';

const { ELEVENVOICE_API_KEY_FOR_GPT: KEY, ELEVENVOICE_BASE_URL: BASE, AI_MODEL = '' } = process.env;
if (!KEY || !BASE) throw new Error('The AI service has no key or address here');
const CODE = 'a-tester-code-for-the-test',
  AT = +(process.env.AT || 4),
  TIMES = +(process.env.TIMES || 1),
  ONLY = (process.env.ONLY || 'label,pack,plate,dish,typed,fix,nofood,told').split(',');

// ---------- the server, as it runs at Supabase ----------
const dir = new URL('../node_modules/.cache/ai-app/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
for (const f of ['index', 'sanitize', 'product', 'workout']) {
  const src = readFileSync(new URL(`../supabase/functions/ai-food/${f}.ts`, import.meta.url), 'utf8').replace(/from '\.\/(\w+)\.ts'/g, "from './$1.mjs'");
  writeFileSync(`${dir}${f}.mjs`, ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText);
}
const env = { SUPABASE_URL: 'http://db', SUPABASE_ANON_KEY: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', AI_TESTER_CODE: CODE, AI_TESTER_DAILY_CAP: '100000', ELEVENVOICE_API_KEY_FOR_GPT: KEY, ELEVENVOICE_BASE_URL: BASE, AI_MODEL, AI_WEB_SEARCH: process.env.AI_WEB_SEARCH || '' };
let handler;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => (handler = h) };
const net = globalThis.fetch,
  said = new Map(); // the words of the AI for each case, for the report
// What was asked and answered for each case, word for word, for the report.
const now = new AsyncLocalStorage(),
  note = (x) => now.getStore() && said.set(now.getStore(), [...(said.get(now.getStore()) ?? []), x]);
globalThis.fetch = async (url, o) => {
  if (String(url).startsWith('http://db')) return Response.json(1);
  const chat = String(url).includes('/chat/completions');
  if (chat && process.env.EFFORT) o = { ...o, body: JSON.stringify({ ...JSON.parse(o.body), reasoning_effort: process.env.EFFORT }) };
  const t = Date.now(),
    res = await net(url, o);
  if (!res.ok) return note(`${res.status} after ${Date.now() - t} ms`), res;
  const text = await res.text(),
    out = JSON.parse(text);
  if (chat) note(`AI ${Date.now() - t} ms: ${out.choices?.[0]?.message?.content}`);
  else if (out.hits) note(`SHOP: ${out.hits.slice(0, 14).map((h) => `${h.product_name} ${Math.round(h.nutriments?.['energy-kcal_100g'] ?? 0)}/100 ${h.product_quantity ?? '?'}g`).join(' | ')}`);
  return new Response(text, { status: res.status, headers: { 'content-type': 'application/json' } });
};
await import(pathToFileURL(`${dir}index.mjs`));
const { extractJson } = await import(pathToFileURL(`${dir}sanitize.mjs`));
const log = console.log,
  lines = [];
console.log = (...x) => {
  if (!/^ai-food/.test(String(x[0]))) return log(...x);
  lines.push(String(x[0]).trim());
  note(String(x[0]).trim());
};
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/json' };
const server = createServer(async (q, r) => {
  const url = new URL(q.url, 'http://localhost');
  if (url.pathname === '/ai-food') {
    const body = [];
    for await (const b of q) body.push(b);
    const res = await now.run(url.searchParams.get('case'), () => handler(new Request('http://localhost/ai-food', { method: q.method, headers: { ...q.headers, 'cf-ipcountry': 'IN' }, body: q.method === 'POST' ? Buffer.concat(body) : undefined })));
    r.writeHead(res.status, Object.fromEntries(res.headers));
    if (!res.body) return r.end();
    for await (const b of res.body) r.write(b);
    return r.end();
  }
  const f = join('dist', url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  if (!existsSync(f) || !statSync(f).isFile()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise((ok) => server.listen(4700, ok));
const APP = 'http://localhost:4700';

// ---------- the photos ----------
const AGENT = { headers: { 'User-Agent': 'food-photo-test/1.0' } };
// Wikipedia refuses who asks for many pictures at once, so its photos are fetched one after the other.
let queue = Promise.resolve();
const kept = new Map();
const photo = (c) => {
  const k = c.file ?? c.image ?? c.wiki;
  if (!kept.has(k)) kept.set(k, c.wiki ? (queue = queue.catch(() => 0).then(() => new Promise((ok) => setTimeout(ok, 1500))).then(() => fetchPhoto(c))) : fetchPhoto(c));
  return kept.get(k);
};
async function fetchPhoto(c) {
  if (c.file) return { name: c.file, mimeType: 'image/jpeg', buffer: readFileSync(new URL(`./images/${c.file}`, import.meta.url)) };
  let url = c.image;
  if (c.wiki) {
    let res;
    for (let i = 0; i < 5 && !res?.ok; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 5000 * i));
      res = await net(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(c.wiki.replace(/ /g, '_'))}`, AGENT);
    }
    const page = await res.json();
    url = page.originalimage?.source ?? page.thumbnail?.source;
  }
  if (!url) throw new Error('no photo');
  for (let i = 0; ; i++) {
    const res = await net(url, AGENT);
    if (res.ok) return { name: `food${extname(new URL(url).pathname).toLowerCase() || '.jpg'}`, mimeType: res.headers.get('content-type') ?? 'image/jpeg', buffer: Buffer.from(await res.arrayBuffer()) };
    if (i > 3) throw new Error(`photo ${res.status}`);
    await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
  }
}

// ---------- one meal, from the + to the food log ----------
const browser = await chromium.launch();
async function meal(c, key) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, bypassCSP: true, serviceWorkers: 'block', colorScheme: 'light' }),
    p = await ctx.newPage(),
    faults = [];
  p.on('pageerror', (e) => faults.push(`page error: ${e.message}`));
  p.setDefaultTimeout(8000);
  try {
    // The app takes them for signed in. The server here knows them by the code of the paid tests instead, and the real one is not asked.
    await ctx.route(/supabase\.co/, (r) => r.abort());
    await p.addInitScript(([app, k, code]) => {
      localStorage.setItem('calsandreps-auth', JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, user: { id: 'eval', email: 'eval@example.com' } }));
      const f = window.fetch;
      window.fetch = (u, o) => (String(u).includes('/functions/v1/ai-food') ? f(`${app}/ai-food?case=${encodeURIComponent(k)}`, { ...o, headers: { ...o?.headers, 'x-tester-code': code } }) : f(u, o));
    }, [APP, key, CODE]);
    await p.goto(`${APP}/licences.html`);
    await p.evaluate((state) => new Promise((ok) => {
      const q = indexedDB.open('cutto90', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), s = t.objectStore('kv'); s.put(state, 'state'); t.oncomplete = () => (q.result.close(), ok()); };
    }), { profile: { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'nonveg' }, targets: { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 }, days: {}, prefs: { crash: false, move: 'gym', gymDays: [0, 2, 4] } });
    if (c.kind === 'told') return await workout(p, c, faults);
    await p.goto(`${APP}/#today`);
    await p.waitForSelector('#view .hero');
    await p.click('.diary [data-act=logslot] >> nth=1');
    const file = c.image || c.wiki || c.file ? await photo(c) : null,
      viaButton = c.kind === 'label' && c.button;
    const t0 = Date.now();
    if (file && !viaButton) {
      await p.click('#fai .qcam');
      await p.setInputFiles('#aifpick', file);
      await p.waitForSelector('.aishot.has', { timeout: 20000 });
      if (c.text) await p.fill('#ait', c.text);
    } else {
      await p.click('#fai .qask');
      await p.fill('#ait', c.text ?? `1 serving of ${c.name}`);
    }
    await p.click('[data-act=aiask]');
    await p.waitForSelector('#aiadd, .aierr, #sheet .warn', { timeout: 90000 });
    const s1 = (Date.now() - t0) / 1000;
    // The numbers of a product found online come a moment later: a person sees them arrive before they tap.
    if (!viaButton) await p.waitForFunction(() => !/Looking up/.test(document.querySelector('#sheet')?.textContent ?? ''), null, { timeout: 40000 });
    const words = (q) => p.locator(q).allInnerTexts().then((l) => l.join(' ').replace(/\s+/g, ' ').trim());
    if (!(await p.locator('#aiadd').count())) return { said: await words('#sheet .warn'), s: s1, faults };
    let s2 = 0, told = '';
    if (viaButton) {
      const t = Date.now();
      if (!(await p.locator('[data-ailbl="0"]').count())) return { said: 'no button for a photo of the label', s: s1, faults };
      await p.waitForFunction(() => !/Looking up/.test(document.querySelector('#sheet')?.textContent ?? ''), null, { timeout: 40000 }); // or it draws the button again under the test
      await p.locator('[data-ailbl="0"]').last().setInputFiles(file);
      await p.waitForFunction(() => /label/.test(document.querySelector('#ais0')?.textContent ?? '') || document.querySelector('#toastbox .no, .berr'), null, { timeout: 90000 });
      s2 = (Date.now() - t) / 1000;
      told = await words('#toastbox .no');
    }
    let want = null;
    if (c.kind === 'fix') {
      const kcal = async () => Number((await words('#aiadd')).match(/([\d,]+)\s*kcal/)[1].replace(/,/g, ''));
      const parts = extractJson((said.get(key) ?? []).findLast((x) => x.startsWith('AI ')).replace(/^AI \d+ ms: /, '')).items;
      let before = await kcal();
      if (c.chip) {
        await p.locator('[data-act=aipiece]', { hasText: new RegExp(`^${c.chip}$`) }).click();
        if (c.say) before = await kcal();
      }
      if (c.say) {
        const t = Date.now();
        await p.fill('#aifix', c.say);
        await p.click('[data-act=aiagain]');
        await p.waitForFunction((n) => !document.querySelector('.tpill') && document.querySelector('#aiadd') && !document.querySelector('#aifix')?.value && n, 1, { timeout: 90000 });
        await p.waitForFunction(() => !/Looking up/.test(document.querySelector('#sheet')?.textContent ?? ''), null, { timeout: 40000 });
        s2 = (Date.now() - t) / 1000;
      }
      want = c.above ? { above: before * c.above } : { kcal: c.right(before, (re) => parts.filter((x) => re.test(x.name)).reduce((a, x) => a + x.kcal, 0)) };
    }
    const shown = { add: await words('#aiadd'), amount: await words('#aic0'), source: await words('#ais0'), pieces: await words('#aiq0'), note: await words('#ainote') };
    await p.click('#aiadd');
    await p.waitForFunction(() => !document.querySelector('#sheet .sheet-p'));
    await p.waitForTimeout(900);
    const es = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('cutto90', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('state'); g.onsuccess = () => ok(Object.values(g.result.days).flatMap((d) => d.e)); }; }));
    const sum = (i) => es.reduce((a, e) => a + (e.v[i] ?? 0), 0);
    return { want, es: es.map((e) => ({ name: e.name, g: e.g, v: e.v })), kcal: sum(0), protein: sum(1), carbs: sum(2), fat: sum(3), g: es.reduce((a, e) => a + (e.g ?? 0), 0), shown, told, s: s1, s2, faults, thumb: file && (await p.evaluate(() => document.querySelector('.mpic img')?.src ?? '')) };
  } finally {
    await ctx.close();
  }
}

// ---------- one workout, from the card on Train to what is saved ----------
const wait = (p) => p.waitForSelector('#sheet :is(#tladd, .aierr, #tlfix)', { timeout: 90000 });
async function workout(p, c, faults) {
  await p.goto(`${APP}/#train`);
  await p.click('#view [data-act=tellopen]');
  await p.fill('#tlt', c.text);
  const t = Date.now();
  await p.click('[data-act=tellask]');
  await wait(p);
  const s = (Date.now() - t) / 1000,
    words = () => p.locator('#sheet').innerText().then((x) => x.replace(/\s+/g, ' ').trim());
  let s2 = 0;
  if (c.say) {
    const again = Date.now();
    await p.fill('#tlfix', c.say);
    await p.press('#tlfix', 'Enter');
    await p.waitForSelector('#sheet .aithink');
    await wait(p);
    s2 = (Date.now() - again) / 1000;
  }
  for (const [box, v] of Object.entries(c.fill ?? {})) await p.fill(`#sheet [data-tl="${box}"]`, v);
  const shown = await words();
  if (await p.locator('#tladd').count()) {
    await p.click('#tladd');
    await p.waitForFunction(() => !document.querySelector('#tladd'));
  }
  await p.waitForTimeout(900);
  const lifts = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('cutto90', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('state'); g.onsuccess = () => ok(Object.values(g.result.lifts ?? {})); }; }));
  return { lifts, shown, after: await words(), s, s2, faults };
}
/** What was saved against what was said: the exercises with every set, the walks with their minutes, and the day. */
function judgeTold(c, r) {
  const why = [...r.faults];
  if (!r.lifts) return [...why, r.said];
  const d = new Date();
  d.setDate(d.getDate() - (c.ago ?? 0));
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    gym = r.lifts.filter((l) => !l.min),
    acts = r.lifts.filter((l) => l.min),
    want = Object.keys(c.ex);
  if (gym.length !== Math.min(1, want.length)) why.push(`${gym.length} workouts saved`);
  const ex = Object.assign({}, ...gym.map((l) => l.ex));
  for (const k of new Set([...want, ...Object.keys(ex)])) {
    const is = JSON.stringify(ex[k]?.map((x) => [x.kg || null, x.r])),
      right = JSON.stringify(c.ex[k]);
    if (is !== right) why.push(`${k}: ${is ?? 'not saved'}, right is ${right ?? 'nothing'}`);
  }
  const min = Object.fromEntries(acts.map((l) => [l.name, l.min]));
  if (JSON.stringify(min) !== JSON.stringify(c.acts ?? {})) why.push(`${JSON.stringify(min)}, right is ${JSON.stringify(c.acts ?? {})}`);
  for (const l of r.lifts) if (l.date !== day) why.push(`saved for ${l.date}, right is ${day}`);
  return why;
}

// ---------- right or wrong ----------
const off = (x, want, tol, least) => Math.abs(x - want) > Math.max(want * tol, least);
/** The order of the numbers of a logged food (NKEYS in src/nutrients.ts), as far as a label goes. */
const VEC = ['kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'fibre', 'sodium'];
function judge(c, r) {
  if (c.kind === 'told') return judgeTold(c, r);
  const why = [...r.faults];
  if (c.kind === 'nofood') return r.es?.length ? [...why, `logged ${r.es.map((e) => e.name).join(', ')}`] : why;
  if (!r.es?.length) return [...why, `nothing logged: ${r.said ?? r.told}`];
  if (r.told) why.push(r.told);
  const names = r.es.map((e) => e.name).join(', ');
  for (const n of [c.is, ...(c.needs ?? [])].filter(Boolean)) if (!n.test(names)) why.push(`no ${n.source}`);
  const button = Number(/([\d,]+) ?kcal/.exec(r.shown.add)?.[1].replace(/,/g, ''));
  if (Math.abs(button - r.kcal) > 1.5) why.push(`the button said ${button}, the log has ${r.kcal.toFixed(0)}`);
  if (c.kind === 'label') {
    const e = r.es[0];
    if (r.es.length > 1) why.push(`${r.es.length} foods`);
    for (const [k, want] of Object.entries(c.per100)) {
      const got = e.v[VEC.indexOf(k)],
        is = got == null ? null : c.oneServing ? got : (got / e.g) * 100;
      if (is == null || off(is, want, 0.04, k === 'sodium' ? 12 : k === 'kcal' ? 4 : 0.45)) why.push(`${k} ${is == null ? 'missing' : is.toFixed(1)}, printed ${want}`);
    }
    // "1 small pack (56 g)" is three servings of 20 g: a whole number of them is right where the words went before the label.
    if (c.serve && off(e.g, c.button ? c.serve * Math.min(3, Math.max(1, Math.round(e.g / c.serve))) : c.serve, 0.03, 0.6)) why.push(`${e.g} g, a serving is ${c.serve} g`);
    return why;
  }
  if (r.want?.above) return r.kcal < r.want.above ? [...why, `${r.kcal.toFixed(0)} kcal, more than ${r.want.above.toFixed(0)} expected`] : why;
  if (r.want) return off(r.kcal, r.want.kcal, 0.12, 5) ? [...why, `${r.kcal.toFixed(0)} kcal after the correction, right is ${r.want.kcal.toFixed(0)}`] : why;
  if (c.atMost != null) return r.kcal > c.atMost ? [...why, `${r.kcal.toFixed(0)} kcal, at most ${c.atMost}`] : why;
  if (c.lo) return r.kcal < c.lo || r.kcal > c.hi ? [...why, `${r.kcal.toFixed(0)} kcal, ${c.lo} to ${c.hi} expected`] : why;
  if (off(r.kcal, c.kcal, c.tol, 8)) why.push(`${r.kcal.toFixed(0)} kcal, right is ${c.kcal}`);
  if (c.kind === 'typed' && c.protein && off(r.protein, c.protein, 0.1, 1)) why.push(`${r.protein.toFixed(0)} g protein, right is ${c.protein}`);
  return why;
}

const cases = [...LABELS, ...LABELS.filter((c) => !c.only).map((c) => ({ ...c, id: `${c.id} (label button)`, button: true })), ...PACKS, ...PLATES, ...DISHES, ...TYPED, ...FIXES, ...NONSENSE, ...TOLD].filter((c) => ONLY.includes(c.button ? 'button' : c.kind));
const jobs = Array.from({ length: TIMES }, (_, t) => cases.map((c) => ({ c, key: `${c.id}#${t + 1}` }))).flat(),
  out = [];
let next = 0;
await Promise.all(Array.from({ length: AT }, async () => {
  while (next < jobs.length) {
    const j = jobs[next++];
    let r;
    try {
      r = await meal(j.c, j.key);
    } catch (e) {
      r = { faults: [String(e.message ?? e).split('\n')[0]], said: 'the test stopped' };
    }
    out.push({ ...j, r, why: judge(j.c, r) });
  }
}));
await new Promise((ok) => setTimeout(ok, 300));
out.sort((a, b) => jobs.findIndex((j) => j.key === a.key) - jobs.findIndex((j) => j.key === b.key));
const n0 = (x) => (x == null ? '-' : Math.round(x));
log('RESULT | case | logged | g | kcal | P C F | right | seconds | what was off');
for (const { c, key, r, why } of out)
  if (c.kind === 'told') log(`${why.length ? 'WRONG' : 'right'} | ${key} | ${(r.lifts ?? []).map((l) => (l.min ? `${l.name} ${l.min} min` : `${l.name}: ${Object.entries(l.ex).map(([k, x]) => `${k} ${x.map((y) => `${y.kg || '-'}x${y.r}`).join(' ')}`).join(', ')}`)).join('; ') || 'nothing saved'} | ${r.s?.toFixed(1) ?? '-'}${r.s2 ? `+${r.s2.toFixed(1)}` : ''} | ${why.join('; ')} | CHECK: ${r.shown?.slice(0, 420) ?? ''} | AFTER: ${r.after?.slice(0, 260) ?? ''}`);
  else log(`${why.length ? 'WRONG' : 'right'} | ${key} | ${(r.es ?? []).map((e) => `${e.name} ${n0(e.g)}g ${n0(e.v[0])}`).join('; ') || `nothing: ${r.said}`} | ${n0(r.g)} | ${n0(r.kcal)} | ${n0(r.protein)} ${n0(r.carbs)} ${n0(r.fat)} | ${c.per100 ? Object.values(c.per100).slice(0, 4).join(' ') : c.lo ? `${c.lo}-${c.hi}` : c.atMost != null ? `<=${c.atMost}` : (c.kcal ?? (r.want?.kcal ? Math.round(r.want.kcal) : 'none'))} | ${r.s?.toFixed(1) ?? '-'}${r.s2 ? `+${r.s2.toFixed(1)}` : ''} | ${why.join('; ')} | ${r.shown?.amount ?? ''} | ${r.shown?.pieces ?? ''}`);
for (const kind of [...new Set(out.map((x) => (x.c.button ? 'label button' : x.c.kind)))]) {
  const l = out.filter((x) => (x.c.button ? 'label button' : x.c.kind) === kind),
    s = l.map((x) => (x.c.button ? x.r.s2 : x.r.s)).filter(Boolean).sort((a, b) => a - b);
  log(`TOTAL ${kind}: ${l.filter((x) => !x.why.length).length} of ${l.length} right, half within ${s[s.length >> 1]?.toFixed(1)} s, slowest ${s.at(-1)?.toFixed(1)} s`);
}
const plates = out.filter((x) => x.c.kind === 'plate' && x.r.kcal);
if (plates.length) log(`PLATES: calories off by ${n0(plates.reduce((a, x) => a + Math.abs(x.r.kcal / x.c.kcal - 1), 0) / plates.length * 100)}% on average, all together ${n0(plates.reduce((a, x) => a + x.r.kcal, 0))} for ${n0(plates.reduce((a, x) => a + x.c.kcal, 0))}`);
for (const { key, why } of out) if (why.length) log(`SAID ${key}: ${(said.get(key) ?? []).join(' ## ').replace(/\n+/g, ' ').slice(0, 2600)}`);
for (const l of lines.filter((x) => /product|lookup/.test(x))) log(`SERVER ${l}`);
// The photos with what was made of them, as one small picture in the log.
const seen = out.filter((x) => x.r.thumb && x.c.kind !== 'label');
if (seen.length) {
  const p = await browser.newPage({ viewport: { width: 1500, height: 400 } });
  await p.setContent(`<body style="margin:0;font:12px sans-serif;display:grid;grid-template-columns:repeat(8,1fr);gap:6px;background:#fff">${seen.map(({ key, r, why }) => `<div style="border:2px solid ${why.length ? 'red' : '#9c9'}"><img src="${r.thumb}" style="width:100%;height:120px;object-fit:cover"><b>${key}</b><br>${n0(r.kcal)} kcal, ${n0(r.g)} g<br>${r.es.map((e) => e.name).join(', ').slice(0, 110)}</div>`).join('')}</body>`);
  const jpg = (await p.screenshot({ fullPage: true, type: 'jpeg', quality: 50 })).toString('base64');
  for (let i = 0; i * 3000 < jpg.length; i++) log(`PIC ${i} ${jpg.slice(i * 3000, i * 3000 + 3000)}`);
}
await browser.close();
server.close();
process.exit(0);
