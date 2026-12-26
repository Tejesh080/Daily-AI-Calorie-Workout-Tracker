import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanReport, cleanText, engine, ownFile, type Moment } from '../src/crash-clean';

// A report is built from nothing: whatever is not named in src/crash-clean.ts stays on the phone. These tests put a mark
// into every place an error can carry something, one at a time, and look for it in what would be sent.

const BASE = 'https://localhost/';
const texts = JSON.parse(readFileSync('tests/errortexts.json', 'utf8')) as { real: [string, string][]; hostile: [string, string, string][] };
const at = (more: Partial<Moment> = {}): Moment => ({
  release: 'cals-and-reps@3.0.0+20261225.0733.7f82fae',
  env: 'production',
  dist: '245',
  app: 'android',
  screens: ['today', 'today > food', 'today'],
  base: BASE,
  agent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Pro Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.7499.52 Mobile Safari/537.36',
  online: true,
  ...more,
});
const ID = '0f3a5c1e-7b2d-4c8e-9a1f-5d6e7f8a9b0c';
/** An event as the Sentry client hands it to the network, with something in every field it knows. */
const full = () => ({
  event_id: 'a'.repeat(32),
  timestamp: 1798184064.98,
  platform: 'javascript',
  level: 'error',
  release: 'r',
  environment: 'e',
  dist: 'd',
  message: 'Paneer tikka',
  logentry: { message: 'Paneer', params: ['Paneer'] },
  transaction: '#today?food=Paneer',
  logger: 'Paneer',
  server_name: 'phone',
  fingerprint: ['Paneer'],
  modules: { a: '1' },
  user: { id: 'u1', email: 'ravi@example.com', username: 'Ravi', ip_address: '{{auto}}', geo: { city: 'Pune' } },
  tags: { food: 'Paneer' },
  extra: { __serialized__: { food: 'Paneer', kg: 62.5 }, arguments: ['Paneer'] },
  contexts: { trace: { trace_id: 'b'.repeat(32), span_id: 'c'.repeat(16), data: { q: 'Paneer' } }, state: { value: 'Paneer' }, culture: { timezone: 'Asia/Kolkata', locale: 'en-IN' } },
  request: { url: 'https://localhost/?code=secret#today?food=Paneer', headers: { Cookie: 'x', Referer: 'y', 'User-Agent': 'z' }, cookies: { a: 'b' }, data: 'Paneer', query_string: 'q=Paneer' },
  breadcrumbs: [{ category: 'console', message: 'Paneer', data: { arguments: ['Paneer'] }, timestamp: 1, level: 'info', type: 'debug' }],
  exception: {
    values: [
      {
        type: 'TypeError',
        value: 'Cannot read properties of undefined',
        module: 'Paneer',
        thread_id: 'Paneer',
        mechanism: { type: 'chained', handled: true, source: 'cause', exception_id: 1, parent_id: 0, data: { q: 'Paneer' }, description: 'Paneer', help_link: 'Paneer', meta: { errno: 'Paneer' } },
        stacktrace: { frames: [{ filename: `${BASE}assets/index-Z0OAfdQA.js`, abs_path: `${BASE}assets/index-Z0OAfdQA.js`, function: 'save', module: 'Paneer', lineno: 1, colno: 2345, in_app: true, context_line: 'Paneer', pre_context: ['Paneer'], post_context: ['Paneer'], vars: { food: 'Paneer' }, module_metadata: { a: 'Paneer' }, platform: 'x' }], registers: { a: 'Paneer' } },
      },
      {
        type: 'Error',
        value: 'The database did not answer',
        mechanism: { type: 'onerror', handled: false },
        stacktrace: { frames: [{ filename: `${BASE}assets/logic-DGdpgaN3.js`, function: '?', lineno: 7, colno: 9, in_app: true }] },
      },
    ],
  },
  debug_meta: { images: [{ type: 'sourcemap', code_file: `${BASE}assets/index-Z0OAfdQA.js`, debug_id: ID }, { type: 'macho', code_file: 'Paneer', debug_file: 'Paneer', debug_id: ID }] },
  sdk: { name: 'sentry.javascript.browser', version: '11.18.0', integrations: ['Paneer'], packages: [{ name: 'Paneer', version: '1' }], settings: { infer_ip: 'auto' } },
  spans: [{ description: 'Paneer' }],
  measurements: { kg: { value: 62.5, unit: 'none' } },
  attachments: ['Paneer'],
  threads: { values: [{ name: 'Paneer' }] },
  type: undefined,
  start_timestamp: 1,
  sdkProcessingMetadata: { q: 'Paneer' },
  user_feedback: 'Paneer',
}); // prettier-ignore

type Path = (string | number)[];
/** Every place in `v` that holds something, as the way to it. */
function places(v: unknown, at: Path = []): Path[] {
  if (v == null || typeof v !== 'object') return [at];
  return [at, ...Object.keys(v).flatMap((k) => places((v as Record<string, unknown>)[k], [...at, Array.isArray(v) ? +k : k]))];
}
const put = (v: any, way: Path, x: unknown) => way.slice(0, -1).reduce((o, k) => o[k], v)[way.at(-1)!] = x; // prettier-ignore
const MARK = 'Rajmazz';

describe('an error report is built from nothing', () => {
  it('holds exactly this', () => {
    expect(cleanReport(full(), at())).toEqual({
      event_id: 'a'.repeat(32),
      timestamp: 1798184064.98,
      platform: 'javascript',
      level: 'error',
      release: 'cals-and-reps@3.0.0+20261225.0733.7f82fae',
      environment: 'production',
      dist: '245',
      transaction: 'today',
      tags: { app: 'android', screen: 'today', online: 'yes', 'client.as.number': '0' },
      contexts: { browser: { name: 'Chrome', version: '143' }, os: { name: 'Android', version: '15' } },
      // No place and no internet provider: Sentry looks them up from the connection when a report has none.
      user: { geo: { country_code: 'ZZ' } },
      breadcrumbs: [
        { category: 'screen', message: 'today' },
        { category: 'screen', message: 'today > food' },
        { category: 'screen', message: 'today' },
      ],
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Cannot read properties of undefined',
            mechanism: { type: 'chained', handled: true, exception_id: 1, parent_id: 0 },
            stacktrace: { frames: [{ filename: 'app:///assets/index-Z0OAfdQA.js', lineno: 1, colno: 2345, in_app: true }] },
          },
          {
            type: 'Error',
            value: 'The database did not answer',
            mechanism: { type: 'onerror', handled: false },
            stacktrace: { frames: [{ filename: 'app:///assets/logic-DGdpgaN3.js', lineno: 7, colno: 9, in_app: true }] },
          },
        ],
      },
      debug_meta: { images: [{ type: 'sourcemap', code_file: 'app:///assets/index-Z0OAfdQA.js', debug_id: ID }] },
      sdk: { name: 'sentry.javascript.browser', version: '11.18.0', settings: { infer_ip: 'never' } },
    });
  });

  it('carries nothing of what is put into any one place of an event', () => {
    const ways = places(full()).filter((w) => w.length);
    expect(ways.length).toBeGreaterThan(130);
    for (const way of ways)
      for (const x of [MARK, { [MARK]: MARK }, [MARK], `${MARK} 62.5 kg`, `https://localhost/assets/${MARK} x.js`]) {
        const e = full();
        put(e, way, x);
        expect(JSON.stringify(cleanReport(e, at())) ?? '', way.join('.')).not.toContain(MARK);
      }
  });

  it('carries nothing of a field nobody has thought of', () => {
    for (const way of places(full())) {
      const e = full(),
        o = way.reduce<any>((v, k) => v[k], e);
      if (!o || typeof o !== 'object') continue;
      o[MARK] = MARK;
      o.note = MARK;
      expect(JSON.stringify(cleanReport(e, at())) ?? '', way.join('.')).not.toContain(MARK);
    }
  });

  it('never throws, and has nothing to say about what is not an error', () => {
    const trap = new Proxy({}, { get: () => { throw new Error('no'); }, ownKeys: () => { throw new Error('no'); } }); // prettier-ignore
    for (const x of [undefined, null, 0, 'Paneer', [], {}, { exception: null }, { exception: { values: 'x' } }, { exception: { values: [] } }, trap]) expect(cleanReport(x, at())).toBeNull();
    for (const way of places(full()).filter((w) => w.length))
      for (const x of [null, undefined, NaN, Infinity, -1, 1e21, true, [], {}, () => MARK, trap]) {
        const e = full();
        put(e, way, x);
        expect(() => JSON.stringify(cleanReport(e, at())), way.join('.')).not.toThrow();
      }
  });

  it('keeps an endless chain of errors, stack and line of screens short', () => {
    const e = full();
    e.exception.values = Array.from({ length: 40 }, () => e.exception.values[1]);
    e.exception.values[39] = { ...e.exception.values[39], stacktrace: { frames: Array.from({ length: 400 }, () => e.exception.values[0].stacktrace.frames[0]) } } as any;
    const r = cleanReport(e, at({ screens: Array.from({ length: 60 }, (_, i) => (i % 2 ? 'today' : 'meals')) }))!;
    expect(r.exception.values.length).toBeLessThanOrEqual(5);
    expect(r.exception.values.at(-1)!.stacktrace!.frames.length).toBeLessThanOrEqual(50);
    expect(r.breadcrumbs).toHaveLength(10);
    expect(JSON.stringify(r).length).toBeLessThan(12_000);
  });

  it('says nothing about the errors of a browser extension', () => {
    const e = full();
    for (const v of e.exception.values) v.stacktrace.frames.forEach((f) => (f.filename = 'chrome-extension://abcdef/inject.js'));
    expect(cleanReport(e, at())).toBeNull();
  });
  it('keeps an error that has no stack at all, like one of the database', () => {
    const e = { ...full(), exception: { values: [{ type: 'QuotaExceededError', value: 'x' }] } };
    expect(cleanReport(e, at())!.exception.values).toEqual([{ type: 'QuotaExceededError', value: '…' }]);
  });
  it('knows only the names of screens that stand in the code', () => {
    const r = cleanReport(full(), at({ screens: ['today', 'Paneer', 'today > Paneer', 'progress food > weight'] }))!;
    expect(r.breadcrumbs.map((b) => b.message)).toEqual(['today', 'other', 'other', 'progress food > weight']);
  });
});

describe('the words of an error', () => {
  // 235 texts that browsers from Chrome 80 and Safari 15 on really give (25 December 2026), and 52 made to get past the lists.
  it.each(texts.real)('of a browser: %s', (said, sent) => expect(cleanText(said)).toBe(sent));
  it.each(texts.hostile)('made to get through: %s', (_why, said, sent) => expect(cleanText(said)).toBe(sent));

  // The proof of the lists, and what holds them: whoever adds a word that is also part of a food finds out here.
  it('are nothing at all for every food, dish, amount and thing that goes into a dish', () => {
    const db = JSON.parse(readFileSync('public/foods.json', 'utf8')),
      plan = readFileSync('src/data/plan.json', 'utf8');
    const names = new Set<string>();
    const collect = (v: unknown) => { if (typeof v === 'string') names.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(collect); }; // prettier-ignore
    collect(db.f);
    collect(JSON.parse(plan));
    const said = [...names].filter((n) => /\p{L}{3}/u.test(n));
    expect(said.length).toBeGreaterThan(13_000);
    expect(said.filter((n) => cleanText(n) !== '…')).toEqual([]);
  });
  it('are what the app says itself, whole', () => {
    for (const s of ['The database did not answer', 'The database could not be read', 'HTTP 503', 'thrown object', 'unreadable']) expect(cleanText(s)).toBe(s);
  });
  it('are few, however many there were, and found at once', () => {
    const t = performance.now();
    for (const x of ['undefined ', '(', '"', "'", '\u200b', 'a.', '-', '…', '7,']) expect(cleanText(x.repeat(300_000)).length).toBeLessThanOrEqual(300);
    expect(performance.now() - t).toBeLessThan(400);
  });
});

describe('the place of an error', () => {
  it('is a file of the app, named without the address it came from', () => {
    expect(ownFile('https://localhost/assets/index-Z0OAfdQA.js', BASE)).toBe('app:///assets/index-Z0OAfdQA.js');
    expect(ownFile('https://localhost/assets/index-Z0OAfdQA.js?x=Paneer#Paneer', BASE)).toBe('app:///assets/index-Z0OAfdQA.js');
    expect(ownFile('https://localhost/old.js', BASE)).toBe('app:///old.js');
    expect(ownFile('https://localhost/', BASE)).toBe('app:///index.html');
    expect(ownFile('https://localhost/?code=secret#today', BASE)).toBe('app:///index.html');
    expect(ownFile('https://x.github.io/calsandreps/assets/a-Z0OAfdQA.js', 'https://x.github.io/calsandreps/')).toBe('app:///assets/a-Z0OAfdQA.js');
  });
  it('is nothing for any other address', () => {
    for (const u of ['', 'https://evil.com/assets/index-Z0OAfdQA.js', 'chrome-extension://x/y.js', 'blob:https://localhost/uuid', 'data:text/js,Paneer', '<anonymous>', '[native code]', 'https://localhost/assets/Paneer tikka.js', 'https://localhost/Paneer', 'https://localhost.evil.com/old.js', 'https://localhost/assets/../../Paneer.js'])
      expect(ownFile(u, BASE), u).toBe('');
  });
});

describe('the phone', () => {
  const ua: [string, string, ReturnType<typeof engine>][] = [
    ['an Android phone', 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Pro Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.7499.52 Mobile Safari/537.36', { browser: { name: 'Chrome', version: '143' }, os: { name: 'Android', version: '15' } }],
    ['Chrome on Android, which always says Android 10', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', { browser: { name: 'Chrome', version: '143' }, os: { name: 'Android' } }],
    ['Safari on an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', { browser: { name: 'Safari', version: '18' }, os: { name: 'iOS', version: '18' } }],
    ['the app on an iPhone’s Home Screen', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', { browser: { name: 'Safari' }, os: { name: 'iOS', version: '18' } }],
    ['Firefox', 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', { browser: { name: 'Firefox', version: '140' } }],
    ['something else', `${MARK}/9.9 (${MARK})`, {}],
  ];
  it.each(ua)('%s, and never its model', (_name, agent, says) => {
    expect(engine(agent)).toEqual(says);
    expect(JSON.stringify(cleanReport(full(), at({ agent })))).not.toMatch(/Pixel|AP3A|7499|Rajma/);
  });
});

