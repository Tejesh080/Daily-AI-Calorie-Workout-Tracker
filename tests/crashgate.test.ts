import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '../src/crash-clean';

// The real Sentry client with a network that only listens: what is looked at here is what would leave the phone, letter by
// letter, whatever the app throws at it.

const WORDS = ['Paneer', 'tikka', 'Ravi', 'ravi@example.com', '62.5', '103.4', 'rajma', 'secret'];
/** Those of them that stand in `s`. A number counts only whole: the time of a report can be 1798186103.4. */
const personal = (s: string) => WORDS.filter((w) => new RegExp(/^\d/.test(w) ? `(^|[^\\d.])${w.replace('.', '\\.')}(?!\\d)` : w, 'i').test(s));
const moment: Moment = { release: 'cals-and-reps@3.0.0+1.abc', env: 'production', app: 'web', screens: ['today'], base: 'https://localhost/', agent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Pro) Chrome/143.0.1.2', online: true };
let calls: { url: string; init: RequestInit }[] = [],
  now: Moment | null = moment;
/** What the network answers. The client takes hold of fetch when it is made, so a test changes this and not fetch. */
const fine = async () => new Response('{}', { status: 200 });
let answer: () => Promise<Response> = fine;
/** The listeners on the page, to put the page away with. */
let heard: Record<string, (() => void)[]> = {};
let kept = new Map<string, string>();
const hide = () => ((globalThis.document as { visibilityState: string }).visibilityState = 'hidden', heard.visibilitychange?.forEach((f) => f()));
type Sdk = typeof import('../src/crash-sdk');
let sdk: Sdk;
/** Runs `f` as if it stood in a file of the app, so that the stack of an error made in it says so. */
const inApp: <A extends unknown[], R>(f: (...a: A) => R, ...a: A) => R = vm.runInThisContext('(f, ...a) => f(...a)', { filename: 'https://localhost/assets/index-Z0OAfdQA.js' });
const report = (make: () => unknown, uncaught = false) => inApp(() => sdk.report(make(), uncaught));
/** What was sent since the last look: the parts of each envelope, one for each line. */
async function sent() {
  await (await import('@sentry/browser')).flush(500); // until the client has nothing left to do, on a busy machine too
  return calls.splice(0).map((c) => ({ ...c, lines: String(c.init.body).split('\n').map((l) => JSON.parse(l)) })); // prettier-ignore
}

beforeEach(async () => {
  vi.resetModules();
  calls = [];
  now = moment;
  answer = fine;
  heard = {};
  kept = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal('addEventListener', (k: string, f: () => void) => (heard[k] ??= []).push(f));
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => (calls.push({ url, init }), answer()));
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (k: string, f: () => void) => (heard[k] ??= []).push(f) });
  sdk = await import('../src/crash-sdk');
  sdk.initSentry('https://e70799f8fd9bb065a9ee0e51846c41b4@o1.ingest.us.sentry.io/2', () => now, 'cutto90.waiting');
});
afterEach(() => vi.unstubAllGlobals());

/** The things that get thrown: errors, and what is none. */
class Odd extends Error {
  override name = 'Rajma';
  food = 'Paneer';
}
const thrown: [string, () => unknown][] = [
  ['an error that quotes a food', () => new Error('Could not save Paneer tikka 62.5 kg for ravi@example.com')],
  ['a broken backup', () => { try { JSON.parse('{"profile":{"name":"Ravi","kg":62.5}}, Paneer'); } catch (e) { return e; } }], // prettier-ignore
  ['an object', () => ({ food: 'Paneer', kg: 62.5, deep: { mail: 'ravi@example.com' } })],
  ['an object that holds an error', () => ({ food: 'Paneer', error: new Error('rajma') })],
  ['a word', () => 'Paneer'],
  ['a number', () => 62.5],
  ['nothing', () => undefined],
  ['a cause', () => new Error('Paneer', { cause: new TypeError('tikka', { cause: 'ravi@example.com' }) })],
  ['several errors', () => new AggregateError([new Error('Paneer'), new Error('tikka'), 'Ravi'], 'rajma')],
  ['an error of a kind of its own', () => new Odd('Paneer')],
  ['an error with a made-up stack', () => Object.assign(new Error('Paneer'), { stack: 'Paneer: tikka\n    at Ravi (https://localhost/Paneer.js:1:2)\n    at rajma (https://evil.com/secret.js:3:4)' })],
  ['an error of the database', () => new DOMException('Paneer tikka', 'QuotaExceededError')],
  ['an error with an address in it', () => new TypeError('Failed to fetch dynamically imported module: https://localhost/?code=secret#today?food=Paneer')],
  ['a frozen error', () => Object.freeze(new Error('Paneer'))],
  ['a ring', () => { const o: Record<string, unknown> = { food: 'Paneer' }; o.o = o; return o; }], // prettier-ignore
  ['an object that cannot be read', () => ({ food: 'Paneer', get kg() { throw new Error('Paneer'); } })], // prettier-ignore
  ['an error whose stack cannot be read', () => Object.defineProperty(new Error('Paneer'), 'stack', { get() { throw new Error('Paneer'); } })], // prettier-ignore
  ['an error whose words cannot be read', () => Object.defineProperty(new Error('x'), 'message', { get() { throw new Error('Paneer'); } })], // prettier-ignore
];

describe('what leaves the phone', () => {
  it('is looked through for whole words and numbers', () => {
    expect(personal('at 103.4 kg, PANEER')).toEqual(['Paneer', '103.4']);
    expect(personal('1798186103.412')).toEqual([]);
  });
  it.each(thrown)('is nothing personal: %s', async (name, make) => {
    report(make);
    const all = await sent();
    // Not reported: what did not happen in a file of the app.
    expect(all).toHaveLength(name.includes('made-up stack') ? 0 : 1);
    for (const { url, init, lines } of all) {
      expect(personal(JSON.stringify([url, init]))).toEqual([]);
      expect(lines).toHaveLength(3);
      expect(Object.keys(lines[0]).sort()).toEqual(['event_id', 'sdk', 'sent_at']);
      expect(lines[1]).toEqual({ type: 'event' });
      expect(Object.keys(lines[2]).filter((k) => !['event_id', 'timestamp', 'platform', 'level', 'release', 'environment', 'transaction', 'tags', 'contexts', 'user', 'breadcrumbs', 'exception', 'debug_meta', 'sdk'].includes(k))).toEqual([]);
    }
  });
  it('goes without cookies, sign-in or the address of the page', async () => {
    report(() => new Error('x'));
    const [{ url, init, lines }] = await sent(),
      sentUser = lines[2].user;
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(init.headers).toBeUndefined();
    expect([...new URL(url).searchParams.keys()].sort()).toEqual(['sentry_client', 'sentry_key', 'sentry_version']);
    expect(sentUser).toEqual({ geo: { country_code: 'ZZ' } });
  });
  it('says whether the app caught it', async () => {
    report(() => new Error('a'));
    report(() => new Error('b'), true);
    const how = (await sent()).map((s) => s.lines[2].exception.values.at(-1).mechanism);
    expect(how).toEqual([{ type: 'generic', handled: true }, { type: 'onerror', handled: false }]);
  });
  it('is nothing at all while the person has not said yes', async () => {
    now = null;
    for (const [, make] of thrown) report(make);
    expect(await sent()).toEqual([]);
  });
  it('is only what the app hands over: the client listens to nothing on the page', async () => {
    vi.resetModules();
    vi.stubGlobal('addEventListener', (k: string, f: () => void) => (heard[k] ??= []).push(f));
    const before = [globalThis.onerror, globalThis.onunhandledrejection, setTimeout, globalThis.fetch, console.error];
    (await import('../src/crash-sdk')).initSentry('https://a@o1.ingest.us.sentry.io/2', () => now, 'cutto90.waiting');
    expect([globalThis.onerror, globalThis.onunhandledrejection, setTimeout, globalThis.fetch, console.error]).toEqual(before);
    // Only when the page is put away, to hand over what is still on its way.
    expect(Object.keys(heard).filter((k) => !['visibilitychange', 'freeze', 'resume', 'pagehide', 'pageshow', 'online'].includes(k))).toEqual([]);
  });
  it('is nothing else, whatever the client is asked to send: only errors have a way out', async () => {
    const S = await import('@sentry/browser');
    S.setUser({ id: 'Ravi', email: 'ravi@example.com' });
    S.setTag('food', 'Paneer');
    S.setExtra('kg', 62.5);
    S.setContext('state', { food: 'Paneer' });
    S.addBreadcrumb({ message: 'Paneer' });
    S.captureMessage('Paneer');
    S.captureEvent({ type: 'transaction', transaction: 'Paneer' } as never);
    S.startSession();
    S.captureSession();
    S.endSession();
    S.captureFeedback({ message: 'Paneer', email: 'ravi@example.com' });
    S.logger.info('Paneer');
    S.metrics.count('Paneer', 1);
    S.startSpan({ name: 'Paneer' }, () => {});
    S.getCurrentScope().addAttachment({ filename: 'Paneer.txt', data: 'Paneer' });
    await S.flush(300);
    expect(await sent()).toEqual([]);
    report(() => new Error('Paneer'));
    const [one, ...more] = await sent();
    expect(more).toEqual([]);
    expect(one.lines).toHaveLength(3);
    expect(personal(JSON.stringify(one.init))).toEqual([]);
  });
  it('is no fault of its own when the network fails or refuses', async () => {
    const wrong = vi.fn();
    process.on('unhandledRejection', wrong);
    for (const a of [() => Promise.reject(new TypeError('Failed to fetch')), async () => new Response('', { status: 500 }), async () => new Response('', { status: 429, headers: { 'Retry-After': '60' } })]) {
      answer = a;
      report(() => new Error(String(a)));
      expect(await sent()).toHaveLength(1);
    }
    process.off('unhandledRejection', wrong);
    expect(wrong).not.toHaveBeenCalled();
    // Asked to wait, it waits.
    report(() => new Error('once more'));
    expect(await sent()).toHaveLength(0);
  });
  it('is nothing when reports were switched off, also when the app is put away: no count of what was held back', async () => {
    now = null;
    report(() => new Error('Paneer'));
    hide();
    expect(await sent()).toEqual([]);
  });
  it('stops after 20 in one run of the app: a fault in a loop is one fault', async () => {
    for (let i = 0; i < 300; i++) report(() => (i % 2 ? new Error('undefined') : new TypeError('null')));
    expect(await sent()).toHaveLength(20);
  });
  // The client counts what it is working on. An error that cannot be read left the count at one for good, and each time the
  // app was put away it began to look every millisecond whether that was done.
  it('leaves the client at rest after an error that cannot be read', async () => {
    for (const [name, make] of thrown) if (name.includes('cannot be read')) report(make);
    await sent();
    const timers = vi.spyOn(globalThis, 'setTimeout');
    hide();
    await new Promise((r) => setImmediate(() => setImmediate(r)));
    const t = performance.now();
    while (performance.now() - t < 60) await new Promise((r) => setImmediate(r));
    expect(timers.mock.calls.length).toBeLessThan(5);
    timers.mockRestore();
  });
});

describe('a report with no connection', () => {
  const KEY = 'cutto90.waiting',
    waiting = () => JSON.parse(kept.get(KEY) ?? '[]') as { event_id: string; timestamp: number }[];
  const offline = () => (answer = () => Promise.reject(new TypeError('Failed to fetch')));
  it('waits on the phone, clean, and goes once there is one', async () => {
    offline();
    report(() => new Error('Paneer tikka 62.5 kg'));
    const [tried] = await sent();
    expect(waiting().map((r) => r.event_id)).toEqual([tried.lines[2].event_id]);
    expect(personal(kept.get(KEY)!)).toEqual([]);
    answer = fine;
    heard.online.forEach((f) => f());
    const [later, ...more] = await sent();
    expect([later.lines[2].event_id, later.lines[1], more, kept.has(KEY)]).toEqual([tried.lines[2].event_id, { type: 'event' }, [], false]);
  });
  it('goes at the next start too', async () => {
    offline();
    report(() => new Error('x'));
    await sent();
    answer = fine;
    vi.resetModules();
    (await import('../src/crash-sdk')).initSentry('https://a@o1.ingest.us.sentry.io/2', () => now, 'cutto90.waiting');
    expect(await sent()).toHaveLength(1);
    expect(kept.has(KEY)).toBe(false);
  });
  it('is one of the first five, and none older than two weeks is sent', async () => {
    offline();
    for (let i = 0; i < 9; i++) report(() => (i % 2 ? new Error('undefined') : new TypeError('null')));
    await sent();
    expect(waiting()).toHaveLength(5);
    const old = waiting().map((r, i) => ({ ...r, timestamp: i ? Date.now() / 1000 - 15 * 86400 : r.timestamp }));
    kept.set(KEY, JSON.stringify(old));
    answer = fine;
    heard.online.forEach((f) => f());
    expect((await sent()).map((s) => s.lines[2].event_id)).toEqual([old[0].event_id]);
    expect(kept.has(KEY)).toBe(false);
  });
  it('stays where it is while there still is none, or after a no', async () => {
    offline();
    report(() => new Error('x'));
    await sent();
    heard.online.forEach((f) => f());
    expect(await sent()).toHaveLength(1);
    expect(waiting()).toHaveLength(1);
    now = null;
    heard.online.forEach((f) => f());
    expect(await sent()).toHaveLength(0);
  });
  it('is not kept when Sentry refused it: it would be refused again', async () => {
    answer = async () => new Response('', { status: 400 });
    report(() => new Error('x'));
    await sent();
    expect(kept.has(KEY)).toBe(false);
  });
  it('is no fault of its own when what is kept cannot be read', async () => {
    for (const bad of ['no list {', '{"a":1}', '[null,"Paneer",{"note":"Paneer"}]']) {
      kept.set(KEY, bad);
      expect(() => heard.online.forEach((f) => f())).not.toThrow();
      expect(await sent()).toEqual([]);
      expect(kept.has(KEY)).toBe(false);
    }
  });
  it('says what kind of silent fault it is, when it is one we know', async () => {
    inApp(() => sdk.report(new Error('x'), false, 'save-lost'));
    inApp(() => sdk.report(new TypeError('y'), false, 'Paneer' as never));
    expect((await sent()).map((s) => s.lines[2].tags.what)).toEqual(['save-lost', undefined]);
  });
});
