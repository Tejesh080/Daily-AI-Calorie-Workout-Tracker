import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUPABASE_ANON, SUPABASE_URL } from '../src/config';

// What the app counts and when (src/tally.ts). A phone is a localStorage of its own, and the build says it is the real one.
let stored: Map<string, string>, sent: { url: string; init: RequestInit; body: any }[], stage: string, online: boolean, answer: () => Response;
const phone = () => {
  stored = new Map();
  sent = [];
  stage = 'production';
  online = true;
  answer = () => new Response(null, { status: 204 });
};
vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
vi.stubGlobal('document', { querySelector: () => ({ getAttribute: () => `3.0.0 ${stage}` }) });
vi.stubGlobal('navigator', { get onLine() { return online; } }); // prettier-ignore
vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
  sent.push({ url, init, body: JSON.parse(String(init.body)) });
  return answer();
});
const tally = async () => {
  vi.resetModules(); // a new start of the app
  return import('../src/tally');
};
const names = () => sent.flatMap((s) => s.body.p_events as string[]);
beforeEach(() => {
  phone();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 1, 12));
});
afterEach(() => vi.useRealTimers());

describe('what is counted', () => {
  it('sends only the name and the kind of phone, signed with the public key alone', async () => {
    const t = await tally();
    t.startTally(false);
    t.countOnce('welcome_start');
    t.countOnce('welcome_start');
    await t.sendTally();
    expect(sent.map((s) => [s.url, s.body])).toEqual([[`${SUPABASE_URL}/rest/v1/rpc/count_usage`, { p_platform: 'web', p_events: ['welcome_start'] }]]);
    expect(sent[0].init.headers).toEqual({ apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}`, 'Content-Type': 'application/json' });
    expect(sent[0].init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    // Chrome 80 refuses a keepalive request that needs a preflight, as this one does: nothing would ever be sent there.
    expect(sent[0].init).not.toHaveProperty('keepalive');
  });
  it('counts from the real app only, and the test app apart', async () => {
    for (const s of ['preview', 'development']) {
      stage = s;
      const t = await tally();
      t.startTally(false);
      t.countOnce('welcome_start');
      await t.sendTally();
    }
    expect(sent).toEqual([]);
    stage = 'test-app';
    const t = await tally();
    t.countDaily('ai_failed');
    await t.sendTally();
    expect(sent[0].body).toEqual({ p_platform: 'test-app', p_events: ['ai_failed'] });
  });
  it('counts a step once on a phone and a trouble once a day, also after the app is closed', async () => {
    let t = await tally();
    t.startTally(false);
    t.countOnce('first_workout');
    t.countDaily('search_none');
    t.countDaily('search_none');
    await t.sendTally();
    t = await tally();
    t.countOnce('first_workout');
    t.countDaily('search_none');
    await t.sendTally();
    vi.setSystemTime(new Date(2026, 11, 2, 12));
    t.countDaily('search_none');
    await t.sendTally();
    expect(names()).toEqual(['first_workout', 'search_none', 'search_none']);
  });
  it('counts only the first food, whatever way it was logged', async () => {
    const t = await tally();
    t.startTally(false);
    t.countFirstFood('ai');
    t.countFirstFood('search');
    await t.sendTally();
    expect(names()).toEqual(['first_food_ai']);
  });
  it('counts coming back after 7 and after 30 days', async () => {
    const t = await tally();
    t.startTally(false);
    for (const day of [7, 8, 31, 40]) {
      vi.setSystemTime(new Date(2026, 11, day, 12));
      t.noteDay();
      await t.sendTally();
      if (day === 7) expect(names()).toEqual([]); // six days later
    }
    expect(names()).toEqual(['back_7', 'back_30']);
  });
  it('counts no first steps for someone who used the app before it counted, or who comes back to their account', async () => {
    let t = await tally();
    t.startTally(true);
    vi.setSystemTime(new Date(2027, 2, 1, 12));
    t.noteDay();
    for (const e of ['welcome_start', 'welcome_1', 'welcome_done', 'first_workout'] as const) t.countOnce(e);
    t.countFirstFood('search');
    t.countDaily('ai_failed');
    await t.sendTally();
    expect(names()).toEqual(['ai_failed']);
    phone();
    t = await tally();
    t.startTally(false);
    t.countReturn();
    t.countFirstFood('search');
    t.countOnce('first_workout');
    await t.sendTally();
    expect(names()).toEqual(['welcome_back']);
  });
  it('does not take a new person for one coming back, once they have finished the welcome here', async () => {
    const t = await tally();
    t.startTally(false);
    t.countOnce('welcome_done');
    t.countReturn();
    t.countFirstFood('typed');
    await t.sendTally();
    expect(names()).toEqual(['welcome_done', 'first_food_typed']);
  });
  it('sends nothing once switched off, not even what waited, and remembers that after all data is deleted', async () => {
    online = false;
    let t = await tally();
    t.startTally(false);
    t.countOnce('welcome_start');
    t.setCounting(false);
    online = true;
    t.countDaily('ai_failed');
    await t.sendTally();
    t.forgetTally();
    t = await tally();
    t.startTally(false);
    t.countOnce('welcome_start');
    await t.sendTally();
    expect([t.counting(), sent]).toEqual([false, []]);
  });
  it('keeps what could not be sent for the next time', async () => {
    online = false;
    const t = await tally();
    t.startTally(false);
    t.countOnce('welcome_start');
    await t.sendTally();
    expect(sent).toEqual([]);
    online = true;
    answer = () => new Response('', { status: 500 });
    await t.sendTally();
    answer = () => new Response(null, { status: 204 });
    await t.sendTally();
    await t.sendTally();
    expect(sent.map((s) => s.body.p_events)).toEqual([['welcome_start'], ['welcome_start']]);
  });
  it('knows the same names as the database', async () => {
    const t = await tally(),
      sql = readFileSync(new URL('../supabase/migrations/20261230000000_usage.sql', import.meta.url), 'utf8');
    const list = [...sql.slice(sql.indexOf('e = any (array['), sql.indexOf('group by e')).matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
    expect([...t.COUNTED].sort()).toEqual(list.sort());
  });
});

describe('asking for a food', () => {
  it('sends the words and nothing else, and says how it went', async () => {
    answer = () => new Response('true', { status: 200 });
    const t = await tally();
    expect(await t.askForFood('paneer roll')).toBe('sent');
    expect([sent[0].url, sent[0].body]).toEqual([`${SUPABASE_URL}/rest/v1/rpc/ask_food`, { p_name: 'paneer roll' }]);
    answer = () => new Response('false', { status: 200 });
    expect(await t.askForFood('x@y')).toBe('failed');
    online = false;
    answer = () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await t.askForFood('paneer roll')).toBe('offline');
  });
});
