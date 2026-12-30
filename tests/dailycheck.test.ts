import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script
import { PLACES, look } from '../scripts/daily-check.mjs';

// The check that looks at the live website and its server once a day (the owner, 27 December 2026: "yes set up the free daily check").
interface Answer { status: number; type: string; text: string }
const page = (sha = '8aaefff') => `<meta name="build" content="cals-and-reps@3.0.0+20261227060226.${sha} production"><script src="./assets/index-1.js"></script><link href="./assets/brand-2.css"><link href="./assets/text-3.woff2">`;
const foods = (n: number) => JSON.stringify({ f: Array(n).fill(0) });
const FULL = '8aaefff14c021120afdf871c126f11a158ef236f',
  NOW = 1_800_000_000;
/** The website and the server on a good day; `but` changes some of the answers, by the end of their address. */
const net = (but: Record<string, Partial<Answer> | Error> = {}) => async (url: string): Promise<Answer> => {
  const good: Record<string, Answer> = {
    [PLACES.site]: { status: 200, type: 'text/html', text: page() },
    'index-1.js': { status: 200, type: 'application/javascript', text: '' },
    'brand-2.css': { status: 200, type: 'text/css', text: '' },
    'text-3.woff2': { status: 200, type: 'font/woff2', text: '' },
    'foods.json': { status: 200, type: 'application/json', text: foods(13_304) },
    'privacy.html': { status: 200, type: 'text/html', text: '<h1>Privacy policy</h1>' },
    'delete-account.html': { status: 200, type: 'text/html', text: '<h1>Delete your account</h1>' },
    'yt.html': { status: 200, type: 'text/html', text: '<script src="yt.js"></script>' },
    '/auth/v1/settings': { status: 200, type: 'application/json', text: '{"external":{"google":true,"email":false}}' },
    'limit=1': { status: 401, type: 'application/json', text: '{"code":"42501"}' },
    '/ai-food': { status: 401, type: 'application/json', text: '{"error":"signin"}' },
    '/handover': { status: 400, type: 'application/json', text: '{"error":"input"}' },
    '/rpc/count_usage': { status: 204, type: '', text: '' },
  };
  const of = <T>(all: Record<string, T>) => Object.entries(all).find(([k]) => (k === PLACES.site ? url === k : url.includes(k)))?.[1];
  const x = of(but);
  if (x instanceof Error) throw x;
  return { ...of(good)!, ...x };
};
const found = (but?: Parameters<typeof net>[0], main: { sha: string; at: number } | null = null) => look(net(but), main, NOW);

describe('the daily check', () => {
  it('says nothing on a good day, and looks where the app itself goes', async () => {
    expect(await found()).toEqual([]);
    expect(PLACES.site).toBe('https://calsandreps.vercel.app/');
    expect(PLACES.server).toMatch(/^https:\/\/\w+\.supabase\.co$/);
    expect(PLACES.key.split('.')).toHaveLength(3);
    expect(PLACES.before).toMatch(/^https:\/\/[\w-]+\.vercel\.app\/$/);
  });
  it('says in plain words what does not answer', async () => {
    expect(await found({ [PLACES.site]: { status: 503 } })).toEqual(['The website answers with an error (503)']);
    expect(await found({ '/ai-food': new Error('no answer in 25 seconds') })).toEqual(['The server for AI logging did not answer (no answer in 25 seconds)']);
    expect(await found({ 'limit=1': { status: 544, text: '' } })).toEqual(['The database answers with an error (544)']);
    expect(await found({ '/auth/v1/settings': { text: '{"external":{"google":false}}' } })).toEqual(['Signing in with Google is switched off on the server']);
  });
  it('sees that counting how the app is used has stopped working, and that its tables stay shut', async () => {
    expect(await found({ '/rpc/count_usage': { status: 404, text: '{"code":"PGRST202"}' } })).toEqual(['The server that counts how the app is used answers with an error (404)']);
    for (const table of ['usage_counts', 'food_requests']) expect((await found({ [`${table}?`]: { status: 200, text: '[]' } }))[0]).toMatch(/^The server gave an answer that it should not give/);
  });
  it('sees an app that would stay on "Loading…", and a food list that is cut short', async () => {
    expect(await found({ 'index-1.js': { type: 'text/html' } })).toEqual(['The website cannot load parts of the app (1 of 3)']);
    expect(await found({ 'foods.json': { text: foods(12) } })).toEqual(['The food list has only 12 foods']);
  });
  it('sees a new version that never came, but gives it an hour', async () => {
    const newer = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
    expect(await found({}, { sha: FULL, at: NOW - 90_000 })).toEqual([]);
    expect(await found({}, { sha: newer, at: NOW - 600 })).toEqual([]);
    expect(await found({}, { sha: newer, at: NOW - 7200 })).toEqual(['The website still shows an older version (8aaefff instead of a1b2c3d)']);
  });
  it('never says in public which door stands open', async () => {
    const open: Record<string, Partial<Answer>>[] = [{ 'ai_usage?': { status: 200, text: '[]' } }, { '/auth/v1/settings': { text: '{"external":{"google":true,"email":true}}' } }];
    for (const but of open) {
      const [said, ...more] = await found(but);
      expect(more).toEqual([]);
      expect(said).toMatch(/^The server gave an answer that it should not give/);
      expect(said).not.toMatch(/table|usage|email|stranger/i);
    }
  });
  it('runs every day, writes to the owner only from the main branch, and may change nothing in the code', () => {
    const yml = readFileSync('.github/workflows/daily-check.yml', 'utf8');
    expect(yml).toMatch(/cron: '\d+ \d+ \* \* \*'/);
    expect(yml).toMatch(/permissions:\n {2}contents: read\n {2}issues: write\n/);
    for (const step of yml.split('- name: ').filter((s) => s.includes('gh issue'))) expect(step).toContain("github.ref == 'refs/heads/main'");
    expect(yml).not.toContain('secrets.');
  });
});
