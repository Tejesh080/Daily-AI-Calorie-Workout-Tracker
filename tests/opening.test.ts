import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The first second of a cold start (Molten Sun, 31 December 2026): liquid metal over the screen that runs off as soon as there is one under it.
const src = readFileSync('src/opening.ts', 'utf8'),
  main = readFileSync('src/main.ts', 'utf8');

/** A page with a clock that is turned by hand. */
async function phone(o: { less?: boolean; url?: string; before?: boolean } = {}) {
  vi.resetModules();
  const kept = new Map<string, string>(o.before ? [['opened', '1']] : []),
    heard = new Map<string, () => void>(),
    pics: { onload?: () => void; onerror?: () => void }[] = [];
  let on: unknown = null;
  const el = () => {
    const x = { id: '', classList: { add() {}, remove() {} }, setAttribute() {}, append() {}, prepend() {}, getContext: () => ({ canvas: x, clearRect() {}, drawImage() {} }), remove: () => void (on = null) };
    return x;
  };
  vi.useFakeTimers();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.stubGlobal('location', { href: o.url ?? 'https://localhost/', hash: '', protocol: 'https:', hostname: 'localhost' });
  vi.stubGlobal('matchMedia', () => ({ matches: !!o.less, addEventListener() {} }));
  vi.stubGlobal('window', { addEventListener() {}, matchMedia: () => ({ matches: !!o.less, addEventListener() {} }) });
  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('addEventListener', (k: string, f: () => void) => void heard.set(k, f));
  vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('Image', class { naturalWidth = 600; naturalHeight = 1800; constructor() { pics.push(this as never); } }); // prettier-ignore
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, createElement: el, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, documentElement: { dataset: {} }, body: { append: (x: unknown) => void (on = x), classList: { add() {}, remove() {} } } });
  const m = await import('../src/opening');
  return { m, kept, shown: () => on !== null, asked: () => pics.length > 0, ready: () => pics[0].onload!(), tap: () => heard.get('pointerdown')!() };
}
beforeEach(() => vi.useRealTimers());

describe('the opening', () => {
  it('covers a cold start, and goes by itself in about a second once there is a screen', async () => {
    const p = await phone();
    vi.advanceTimersByTime(50);
    p.ready();
    expect(p.shown()).toBe(true);
    const seen = vi.fn();
    p.m.opened(seen);
    p.m.uncover();
    expect(seen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1100);
    expect([p.shown(), seen.mock.calls.length]).toEqual([false, 1]);
  });
  it('is taken away by a tap, at once', async () => {
    const p = await phone();
    p.ready();
    const seen = vi.fn();
    p.m.opened(seen);
    p.tap();
    expect([p.shown(), seen.mock.calls.length]).toEqual([false, 1]);
  });
  it('never makes anybody wait: not with less motion, not a second time, not on the way back from Google', async () => {
    for (const o of [{ less: true }, { before: true }, { url: 'https://localhost/?code=abc' }, { url: 'https://localhost/#state=abc&id_token=xyz' }]) expect((await phone(o)).asked(), JSON.stringify(o)).toBe(false);
  });
  it('stays away when its picture is late, and what waited for it goes on', async () => {
    const p = await phone(),
      seen = vi.fn();
    p.m.opened(seen);
    p.m.uncover();
    p.ready();
    expect([p.shown(), seen.mock.calls.length]).toEqual([false, 1]);
  });
  it('goes even when no screen comes', async () => {
    const p = await phone();
    p.ready();
    vi.advanceTimersByTime(5000);
    expect(p.shown()).toBe(false);
  });
  it('starts before anything is read from the phone, and ends also when the first screen fails', () => {
    expect(main).toMatch(/finally \{\s*void hideSplash\(\);\s*uncover\(\);/);
    expect(main).toContain("import { uncover } from './opening';");
    expect(src).toMatch(/\nbegin\(\);\n$/);
    expect(readFileSync('src/motion.ts', 'utf8')).toMatch(/OPEN_MS = 820;/);
    // taps reach what lies below from the moment it runs
    expect(readFileSync('src/styles.css', 'utf8')).toContain('#open.runs{pointer-events:none}');
  });
});
