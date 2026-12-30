// Looks once a day whether the live website and its server are there (.github/workflows/daily-check.yml, owner, 27 December 2026).
// It uses what anybody can use, no key of ours, logs no meal and asks the AI nothing, so it costs nothing. What it cannot see:
// whether the AI service still has credit, and whether a real Google sign-in goes through.
//
//   node scripts/daily-check.mjs
//
// This repository is public, and so are its logs and issues: a table that a stranger could read is said in words that give nothing
// away (`HUSH`). Details of that go to the owner in chat only.
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const src = (f, re) => re.exec(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))?.[1] ?? '';
/** Read from the app's own files, so the check cannot go on looking at an address the app has left. */
export const PLACES = {
  site: src('src/config.ts', /SITE = '([^']+)'/),
  before: `https://${src('vercel.json', /"type": "host",\s*"value": "([^"]+)"/)}/`,
  server: src('src/config.ts', /SUPABASE_URL = '([^']+)'/),
  key: src('src/config.ts', /SUPABASE_ANON =\s*'([^']+)'/),
};
const HUSH = 'The server gave an answer that it should not give. Ask Claude to look at it today';
/** A new version is on the website within minutes. After an hour, something held it back. */
const LATE_S = 3600;
const TABLES = ['sync_records', 'entitlements', 'ai_usage', 'ai_tester_usage', 'handovers', 'usage_counts', 'food_requests'];

/**
 * What is wrong, each in words the owner can read; empty when all is well. `get(url, options)` answers { status, type, text }, or
 * throws when nothing came. `main` is the newest version there should be, `{ sha, at }` in seconds, or null where nobody knows.
 */
export async function look(get, main, now = Date.now() / 1000, P = PLACES) {
  const wrong = [];
  const step = async (what, run) => {
    try {
      const why = await run();
      if (why) wrong.push(why);
    } catch (e) {
      wrong.push(`${what} did not answer (${e.message})`);
    }
  };
  const there = (what, url, has) => step(what, async () => {
    const r = await get(url);
    if (r.status !== 200) return `${what} answers with an error (${r.status})`;
    return has.test(r.text) ? '' : `${what} shows something else than it should`;
  });
  const asStranger = { apikey: P.key, Authorization: `Bearer ${P.key}`, 'Content-Type': 'application/json' };

  await step('The website', async () => {
    const r = await get(P.site);
    if (r.status !== 200) return `The website answers with an error (${r.status})`;
    const live = /name="build" content="[^"]*\.([0-9a-f]{7,})[^"]*production"/.exec(r.text)?.[1];
    if (!live) return 'The website does not show the app';
    // The app itself: a page whose parts are missing stays on "Loading…".
    const parts = [...r.text.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(js|css|woff2))"/g)];
    if (parts.length < 3) return 'The website does not name the parts of the app';
    const lost = (await Promise.all(parts.map(async ([, f, kind]) => {
      const a = await get(P.site + f).catch(() => null);
      // A part that is gone can be answered with a page.
      return a?.status === 200 && { js: /javascript/, css: /css/, woff2: /font|octet/ }[kind].test(a.type) ? '' : f;
    }))).filter(Boolean);
    if (lost.length) return `The website cannot load parts of the app (${lost.length} of ${parts.length})`;
    if (main && now - main.at > LATE_S && !main.sha.startsWith(live)) return `The website still shows an older version (${live} instead of ${main.sha.slice(0, 7)})`;
  });
  await step('The food list', async () => {
    const r = await get(`${P.site}foods.json`);
    if (r.status !== 200) return `The food list answers with an error (${r.status})`;
    const n = JSON.parse(r.text).f?.length ?? 0;
    return n > 13_000 ? '' : `The food list has only ${n} foods`;
  });
  await there('The privacy page', `${P.site}privacy.html`, /Privacy policy/i);
  await there('The page for deleting an account', `${P.site}delete-account.html`, /Delete your account/i);
  await there('The player for the exercise videos', `${P.site}yt.html`, /<script/i);
  await there('The old web address, through which older apps play their videos,', `${P.before}yt.html`, /<script/i);

  await step('Signing in', async () => {
    const r = await get(`${P.server}/auth/v1/settings`, { headers: asStranger });
    if (r.status !== 200) return `Signing in answers with an error (${r.status})`;
    const on = Object.entries(JSON.parse(r.text).external ?? {}).filter(([, v]) => v).map(([k]) => k);
    if (!on.includes('google')) return 'Signing in with Google is switched off on the server';
    if (on.length > 1) return HUSH;
  });
  // Each of these is a question to the database, which a free project needs now and then, or it is put to sleep after a quiet week.
  await step('The database', async () => {
    const rs = await Promise.all(TABLES.map((t) => get(`${P.server}/rest/v1/${t}?select=*&limit=1`, { headers: asStranger })));
    if (rs.some((r) => r.status === 200)) return HUSH;
    const bad = rs.find((r) => !(r.status === 401 && /42501/.test(r.text)));
    return bad ? `The database answers with an error (${bad.status})` : '';
  });
  const post = { method: 'POST', body: '{}', headers: asStranger };
  await step('The server for AI logging', async () => {
    const r = await get(`${P.server}/functions/v1/ai-food`, post);
    return r.status === 401 && /signin/.test(r.text) ? '' : `The server for AI logging answers with an error (${r.status})`;
  });
  await step('The server that keeps iPhones signed in', async () => {
    const r = await get(`${P.server}/functions/v1/handover`, post);
    return r.status === 400 && /input/.test(r.text) ? '' : `The server that keeps iPhones signed in answers with an error (${r.status})`;
  });
  await step('The server that counts how the app is used', async () => {
    // Nothing to count: it only has to take the call.
    const r = await get(`${P.server}/rest/v1/rpc/count_usage`, { method: 'POST', body: '{"p_platform":"web","p_events":[]}', headers: { ...asStranger, 'Content-Type': 'application/json' } });
    return r.status === 204 || r.status === 200 ? '' : `The server that counts how the app is used answers with an error (${r.status})`;
  });
  return [...new Set(wrong)];
}

async function overTheNet(url, o = {}) {
  const r = await fetch(url, { ...o, signal: AbortSignal.timeout(25_000) }).catch((e) => {
    throw new Error(e.name === 'TimeoutError' ? 'no answer in 25 seconds' : (e.cause?.code ?? e.name));
  });
  return { status: r.status, type: r.headers.get('content-type') ?? '', text: await r.text() };
}
/** The newest version of the main branch, where this runs on it. */
function newest() {
  if (process.env.GITHUB_REF !== 'refs/heads/main') return null;
  const [sha, at] = execFileSync('git', ['log', '-1', '--format=%H %ct'], { encoding: 'utf8' }).trim().split(' ');
  return { sha, at: Number(at) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let wrong = [];
  // A short hiccup of the internet is no reason for an email: only what is still wrong the third time counts.
  for (const wait of [0, 45, 120]) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    wrong = await look(overTheNet, newest());
    console.log(wrong.length ? `Found:\n- ${wrong.join('\n- ')}` : 'All is well: the website, the food list, the videos, sign-in, the database and AI logging answer as they should.');
    if (!wrong.length) break;
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `wrong<<END\n${wrong.map((w) => `- ${w}`).join('\n')}\nEND\n`);
  process.exitCode = wrong.length ? 1 : 0;
}
