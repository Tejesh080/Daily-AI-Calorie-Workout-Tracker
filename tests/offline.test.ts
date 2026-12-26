import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The website's offline copy (public/sw.js), run here against a stand-in for the browser's cache. Found on 21 December
// 2026: the app did not open offline after a first visit, and after reading the privacy policy the offline app opened
// as the privacy policy.

const BASE = 'https://app.example/calsandreps/';
type Handler = (e: any) => void;
let handlers: Record<string, Handler>;
let store: Map<string, Response>;
let net: { online: boolean; pages: Record<string, () => Response>; asked: string[] };

const abs = (u: string | Request) => new URL(typeof u === 'string' ? u : u.url, BASE).href;
const page = (body: string, status = 200) => () => new Response(body, { status, headers: { 'content-type': 'text/html', vary: 'Origin' } });

beforeEach(() => {
  handlers = {};
  store = new Map();
  net = { online: true, asked: [], pages: { [BASE]: page('APP'), [`${BASE}index.html`]: page('APP'), [`${BASE}privacy.html`]: page('PRIVACY'), [`${BASE}yt.html?v=abc`]: page('VIDEO'), [`${BASE}foods.json`]: page('[]'), [`${BASE}manifest.webmanifest`]: page('{}'), [`${BASE}icons/icon-192.png`]: page('png'), [`${BASE}assets/index-1.js`]: page('js'), [`${BASE}assets/index-1.css`]: page('css') } };
  const cache = {
    put: async (r: string | Request, res: Response) => void store.set(abs(r), res),
    match: async (r: string | Request) => store.get(abs(r))?.clone(),
    addAll: async (us: string[]) => void (await Promise.all(us.map(async (u) => store.set(abs(u), await fetchStub(u))))),
    keys: async () => [...store.keys()].map((u) => new Request(u)),
    delete: async (r: string | Request) => store.delete(abs(r)),
  };
  const fetchStub = async (r: string | Request) => {
    net.asked.push(abs(r));
    if (!net.online) throw new TypeError('Failed to fetch');
    return net.pages[abs(r)]?.() ?? new Response('not found', { status: 404 });
  };
  const self = { addEventListener: (k: string, f: Handler) => (handlers[k] = f), skipWaiting: () => {}, clients: { claim: async () => {} }, location: new URL(`${BASE}sw.js`), registration: { scope: BASE } };
  // Chromium: a copy the worker fetched does not match the page's own request for it when the server says Vary: Origin.
  const varies = (r: string | Request, o?: { ignoreVary?: boolean }) => !o?.ignoreVary && typeof r !== 'string' && store.get(abs(r))?.headers.has('vary');
  const caches = { open: async () => cache, match: async (r: string | Request, o?: { ignoreVary?: boolean }) => (varies(r, o) ? undefined : cache.match(r)), keys: async () => ['c90-3.0.0'], delete: async () => true };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch: fetchStub, URL, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) });
});

const run = async (name: string, e: Record<string, unknown> = {}) => {
  const waits: Promise<unknown>[] = [];
  let answer: Promise<Response | undefined> | undefined;
  handlers[name]({ ...e, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
  const res = await answer?.catch(() => undefined);
  await Promise.all(waits);
  await new Promise((r) => setTimeout(r, 0));
  return res;
};
/** A page opened in the tab, or in a frame inside it. */
const visit = async (path: string) => {
  const req = Object.assign(new Request(abs(path)), {});
  Object.defineProperty(req, 'mode', { value: 'navigate' });
  return (await run('fetch', { request: req }))?.text();
};
const get = async (path: string) => (await run('fetch', { request: new Request(abs(path)) }))?.text();

describe('the website offline', () => {
  it('opens as the app after the privacy policy, a technique video or an error page was opened', async () => {
    await run('install');
    expect(await visit('./')).toBe('APP');
    expect(await visit('privacy.html')).toBe('PRIVACY');
    expect(await visit('yt.html?v=abc')).toBe('VIDEO');
    net.pages[BASE] = page('SERVER ERROR', 500);
    await visit('./');
    net.online = false;
    expect(await visit('./')).toBe('APP');
    expect(await visit('index.html')).toBe('APP');
  });

  // 23 December 2026, with the page for deleting an account: without a network it opened as the app, which then ran
  // under that page's address. A page that is not the app is itself or nothing, and so is a video in its frame.
  it('never opens the app in the place of another page', async () => {
    net.pages[`${BASE}delete-account.html`] = page('DELETE');
    await run('install');
    expect(await visit('./')).toBe('APP');
    expect(await visit('delete-account.html')).toBe('DELETE');
    net.online = false;
    expect(await visit('./')).toBe('APP');
    for (const other of ['delete-account.html', 'privacy.html', 'yt.html?v=abc']) expect(await visit(other), other).toBeUndefined();
  });

  it('has the code and styles the page loaded before the worker was there, after one visit', async () => {
    await run('install');
    // what src/main.ts sends once the worker is ready; another site's file is none of our business
    await run('message', { data: { cache: [`${BASE}assets/index-1.js`, `${BASE}assets/index-1.css`, 'https://elsewhere.example/x.js', `${BASE}assets/gone.js`] } });
    net.online = false;
    expect(await get('assets/index-1.js')).toBe('js');
    expect(await get('assets/index-1.css')).toBe('css');
    expect([...store.keys()].filter((u) => /elsewhere|gone/.test(u))).toEqual([]);
  });

  it('takes a new version of the page as soon as there is one', async () => {
    await run('install');
    net.pages[BASE] = page('APP 2');
    expect(await visit('./')).toBe('APP 2');
    net.online = false;
    expect(await visit('./')).toBe('APP 2');
  });

  // Found on 22 December 2026: the signal was lost after a new version's page had arrived and before its code had. The page
  // was stored all the same, so from then on the app opened offline as "Loading…", for good.
  const app = (n: number) => page(`<html>APP ${n}<script type="module" crossorigin src="./assets/app-${n}.js"></script><link rel="stylesheet" crossorigin href="./assets/app-${n}.css"></html>`);
  const version = (n: number, files = true) => {
    net.pages[BASE] = net.pages[`${BASE}index.html`] = app(n);
    if (files) for (const x of ['js', 'css']) net.pages[`${BASE}assets/app-${n}.${x}`] = page(`${x} ${n}`);
  };
  const shown = async () => /APP \d/.exec((await visit('./')) ?? '')?.[0];

  it('keeps the version it has until every file of the new one is there', async () => {
    version(1);
    await run('install');
    version(2, false); // the page is there, its files do not arrive
    expect(await shown()).toBe('APP 2');
    net.online = false;
    expect(await shown()).toBe('APP 1');
    expect(await get('assets/app-1.js')).toBe('js 1');
    net.online = true;
    version(2);
    expect(await shown()).toBe('APP 2');
    net.online = false;
    expect(await shown()).toBe('APP 2');
    expect(await get('assets/app-2.js')).toBe('js 2');
    expect(await get('assets/app-2.css')).toBe('css 2');
  });

  // The review of 23 December 2026: every release has files of its own, 2.3 MB of them, and none was ever removed.
  describe('after many releases', () => {
    const LATER = (n: number) => [`ai-${n}.js`, `reader-${n}.wasm`, 'font-A.woff2'],
      build = (n: number) => [`ai-${n}.js`, `app-${n}.css`, `app-${n}.js`, `reader-${n}.wasm`];
    /** Puts a release on the server as the build makes it: the page names its code and styles, the code names what it loads later, the styles their font. */
    const publish = (n: number) => {
      for (const f of build(n - 1)) delete net.pages[`${BASE}assets/${f}`]; // the server has only the newest
      version(n);
      const text: Record<string, string> = { [`app-${n}.js`]: `js ${n};import("./ai-${n}.js")`, [`app-${n}.css`]: `css ${n} url(./font-A.woff2)`, [`ai-${n}.js`]: `ai ${n};new URL("reader-${n}.wasm",import.meta.url)`, [`reader-${n}.wasm`]: `wasm ${n}`, 'font-A.woff2': 'font' };
      for (const [f, t] of Object.entries(text)) net.pages[`${BASE}assets/${f}`] = page(t);
    };
    /** The app is opened, and loads the rest of its files while nobody waits for them. */
    const open = async (n: number) => {
      expect(await shown()).toBe(`APP ${n}`);
      for (const f of LATER(n)) await get(`assets/${f}`);
    };
    const kept = () => [...store.keys()].filter((u) => u.includes('/assets/')).map((u) => u.split('/').pop()).sort();
    beforeEach(async () => {
      publish(1);
      await run('install');
      await open(1);
    });

    it('has the files of the last two and no older ones, whoever named them', async () => {
      for (let n = 2; n <= 9; n++) {
        publish(n);
        await open(n);
      }
      expect(kept()).toEqual([...build(8), ...build(9), 'font-A.woff2'].sort());
      expect(store.has(`${BASE}foods.json`) && store.has(`${BASE}icons/icon-192.png`)).toBe(true);
      net.online = false;
      expect(await shown()).toBe('APP 9');
      for (const f of build(9)) expect(await get(`assets/${f}`), f).toMatch(/ 9/);
    });
    it('lets a tab that still runs the version before load the rest of it', async () => {
      publish(2);
      await open(2);
      await open(2); // the same page again is no new release
      expect(await get('assets/ai-1.js')).toContain('ai 1');
      expect(await get('assets/reader-1.wasm')).toBe('wasm 1');
    });
    // The page also says which build it is, so it changes with every commit, also one that only touched the notes.
    it('keeps the version before when only the name of the build is new', async () => {
      publish(2);
      await open(2);
      const at = [BASE, `${BASE}index.html`].filter((u) => net.pages[u]);
      expect(at.length).toBeGreaterThan(0);
      for (const u of at) net.pages[u] = page(`${await net.pages[u]().text()}<!-- the next commit -->`);
      expect(await shown()).toContain('APP 2');
      expect(kept()).toEqual([...build(1), ...build(2), 'font-A.woff2'].sort());
    });
    it('takes nothing away while the new version is not whole', async () => {
      publish(2);
      await open(2);
      version(3, false);
      expect(await shown()).toBe('APP 3');
      expect(kept()).toEqual([...build(1), ...build(2), 'font-A.woff2'].sort());
    });
  });

  it('a new worker is not taken in without the files its page names, so the one before stays', async () => {
    version(1);
    await run('install');
    expect(store.has(`${BASE}assets/app-1.js`)).toBe(true);
    version(2, false);
    await expect(run('install')).rejects.toThrow();
  });

  it('shows its own copy when the server has trouble, or does not answer', async () => {
    version(1);
    await run('install');
    net.pages[BASE] = page('SERVER ERROR', 503);
    expect(await shown()).toBe('APP 1');
    expect(await visit('privacy.html')).toBe('PRIVACY');
    // A signal too weak to carry anything: the browser would wait for minutes.
    let arrive = () => {};
    net.pages[BASE] = (() => new Promise<Response>((r) => (arrive = () => r(app(2)())))) as never;
    vi.useFakeTimers();
    const answer = shown();
    await vi.advanceTimersByTimeAsync(5000);
    arrive();
    await vi.advanceTimersByTimeAsync(5000);
    vi.useRealTimers();
    expect(await answer).toBe('APP 1');
  });

  it('is told by the page which files it loaded', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/serviceWorker\.ready[\s\S]{0,300}postMessage\(\{ cache:/);
  });
});
