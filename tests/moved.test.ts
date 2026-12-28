import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { SITE } from '../src/config';

// The website moved from cut-to-90.vercel.app to calsandreps.vercel.app on 26 December 2026. On 28 December the owner had the old one
// closed: "remove all the silly things like the old vercel site". It leads to the new one and shows nothing of its own.
const OLD = 'cut-to-90.vercel.app';
const v = JSON.parse(readFileSync('vercel.json', 'utf8')) as { redirects: { source: string; destination: string; permanent: boolean; has?: { type: string; value: string }[] }[] };

describe('the old web address', () => {
  const [r] = v.redirects,
    leads = (path: string) => new RegExp(`^${r.source}$`).test(path);
  it('leads to the same place at the new one', () => {
    expect(v.redirects).toHaveLength(1);
    expect(r.destination).toBe(`${SITE}$1`);
    for (const p of ['/', '/index.html', '/privacy.html', '/delete-account.html', '/assets/index-abc.js', '/foods.json']) expect(leads(p), p).toBe(true);
    // Only from there, or the new address would send people round in circles. A browser never forgets a permanent one.
    expect([r.has, r.permanent]).toEqual([[{ type: 'host', value: OLD }], false]);
  });
  it('keeps the page the videos of older apps go through, and the worker that takes the stored app away', () => {
    for (const p of ['/yt.html', '/yt.js', '/sw.js']) expect(leads(p), p).toBe(false);
  });
  it('has nothing in the app any more', () => {
    for (const f of ['src/main.ts', 'src/views/today.ts', 'src/views/settings.ts', 'src/sync/hook.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/moved'|new address/);
  });
});

describe('the worker of the website', () => {
  /** Runs public/sw.js for an address and says what it does with each thing it is told of. */
  const at = (hostname: string) => {
    const on: Record<string, ((e: unknown) => void)[]> = {},
      gone: string[] = [],
      unregister = vi.fn(async () => true),
      caches = { keys: async () => ['c90-3.0.0', 'older'], delete: async (k: string) => void gone.push(k), open: async () => ({ addAll: async () => {}, match: async () => undefined, put: async () => {}, keys: async () => [] }), match: async () => undefined };
    const self = { location: { hostname, origin: `https://${hostname}` }, registration: { scope: `https://${hostname}/`, unregister }, clients: { claim: async () => {} }, skipWaiting: vi.fn(), addEventListener: (k: string, f: (e: unknown) => void) => (on[k] ??= []).push(f) };
    runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, URL, Promise, fetch: async () => new Response('x'), setTimeout, Response });
    const tell = async (k: string, more: object = {}) => {
      const waits: unknown[] = [],
        respondWith = vi.fn();
      for (const f of on[k] ?? []) f({ waitUntil: (p: unknown) => waits.push(p), respondWith, ...more });
      await Promise.all(waits);
      return respondWith;
    };
    return { tell, gone, unregister, self };
  };
  const page = { request: { method: 'GET', mode: 'navigate', url: `https://${OLD}/` } };
  it('at the old address empties its store, goes, and answers nothing', async () => {
    const w = at(OLD);
    await w.tell('install');
    expect(w.self.skipWaiting).toHaveBeenCalled();
    await w.tell('activate');
    expect(w.gone).toEqual(['c90-3.0.0', 'older']);
    expect(w.unregister).toHaveBeenCalled();
    expect(await w.tell('fetch', page)).not.toHaveBeenCalled();
  });
  it('anywhere else stays, and drops only what older versions stored', async () => {
    const w = at('calsandreps.vercel.app');
    await w.tell('activate');
    expect(w.gone).toEqual(['older']);
    expect(w.unregister).not.toHaveBeenCalled();
    expect(await w.tell('fetch', { request: { ...page.request, url: SITE } })).toHaveBeenCalled();
  });
});
