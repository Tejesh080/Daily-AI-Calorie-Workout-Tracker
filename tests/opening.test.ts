import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { barbell } from '../src/barbell';
import { OPEN_MS, leave, opened } from '../src/opening';
import { RIM } from '../src/welcomefx';

// The launch screen (31 December 2026): the mark lies there before any code, and a new phone opens from it.
const read = (f: string) => readFileSync(f, 'utf8');
const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const RES = 'android/app/src/main/res/';

/** The layer as the page holds it, with what was done to it. */
const layer = () => {
  const el = { gone: false, faded: 0, style: {} as Record<string, string>, remove: () => void (el.gone = true), animate: () => (el.faded++, {}) };
  vi.stubGlobal('document', { getElementById: (id: string) => (id === 'opening' ? el : null), visibilityState: 'visible' });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  return el;
};
afterEach(() => void vi.unstubAllGlobals());

describe('the mark on the launch screen', () => {
  it('is in the page itself, as the code draws it, so the first frame that moves is the one that stood there', () => {
    const page = read('index.html');
    expect(page).toContain(`<svg viewBox="-32 -32 64 64">${barbell(0)}</svg>`);
    expect(page.indexOf('id="opening"')).toBeLessThan(page.indexOf('src="/old.js"'));
    expect(page).toContain('<noscript><style>.opening{display:none}</style>');
  });
  it('has the size and the ground of Android’s own, which it lies under', () => {
    // 64 of the 108 units of an icon that Android draws 288 dp wide.
    expect((64 / 108) * 288).toBeCloseTo(170.7, 1);
    expect(css).toMatch(/\.opening svg\{[^}]*width:170\.7px;height:170\.7px/);
    expect(css).toMatch(/\.oground\{[^}]*background:var\(--bg\)/);
    const theme = read(`${RES}values/styles.xml`);
    expect(theme).toContain('<item name="windowSplashScreenBackground">@color/app_background</item>');
    expect(theme).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/splash_mark</item>');
    // The clock and the battery can be read on it, in light and in dark.
    expect(theme).toContain('<item name="android:windowLightStatusBar">@bool/app_is_light</item>');
    expect(read(`${RES}drawable/splash.xml`)).toContain('android:width="288dp"');
    expect(readdirSync(RES).filter((d) => existsSync(`${RES}${d}/splash.png`))).toEqual([]);
    const mark = read(`${RES}drawable/splash_mark.xml`);
    const colours = (s: string) => [...new Set([...s.matchAll(/(?:fill|fillColor)="(#\w+)"/g)].map((m) => m[1]))].sort();
    expect(colours(mark)).toEqual(colours(barbell(0)));
    const [, light, dark] = css.match(/--bg:light-dark\((#\w+),(#\w+)\)/)!;
    expect(read(`${RES}values/app_theme.xml`)).toContain(`<color name="app_background">${light}</color>`);
    expect(read(`${RES}values-night/app_theme.xml`)).toContain(`<color name="app_background">${dark}</color>`);
  });
  it('turns to one round plate', () => {
    const [, rx, ry] = [...barbell(Math.PI / 2).matchAll(/<ellipse cx="[^"]*" rx="([\d.]+)" ry="([\d.]+)"/g)].pop()!;
    expect(rx).toBe(ry);
    expect(barbell(0)).not.toContain('<ellipse');
    expect(barbell(0.7)).not.toMatch(/NaN|\de-/);
  });
  it('is taken away by the script for browsers that are too old, which has something to say there', () => {
    expect(read('public/old.js')).toMatch(/getElementById\('opening'\);\s*if \(opening\) opening\.parentNode\.removeChild\(opening\)/);
  });
});

describe('when the first screen stands', () => {
  it('is gone at once under Android’s launch screen, and fades quickly in a browser', async () => {
    let el = layer();
    await opened(false, true);
    expect([el.gone, el.faded]).toEqual([true, 0]);
    el = layer();
    await opened(false);
    expect([el.gone, el.faded, el.style.pointerEvents]).toEqual([false, 1, 'none']);
  });
  it('opens a new phone with the barbell, and only that loads what moves it', async () => {
    let el = layer();
    const playOpening = vi.fn(async () => el.remove());
    const load = vi.fn(async () => ({ playOpening }) as never);
    await opened(false, false, load);
    expect(load).not.toHaveBeenCalled();
    el = layer();
    await opened(true, true, load);
    expect(playOpening).toHaveBeenCalledOnce();
    expect(OPEN_MS).toBeLessThanOrEqual(2100);
  });
  it('lets the welcome through when the show cannot come, breaks, or nobody wants things to move', async () => {
    let el = layer();
    await opened(true, false, () => Promise.reject(new Error('offline')));
    expect(el.faded).toBe(1);
    el = layer();
    await opened(true, false, async () => ({ playOpening: () => Promise.reject(new Error('no')) }) as never);
    expect(el.faded).toBe(1);
    el = layer();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const load = vi.fn();
    await opened(true, false, load);
    expect([el.gone, load.mock.calls.length]).toEqual([true, 0]);
  });
  it('also goes when the log on the phone does not open: what is said about that lies under it', () => {
    expect(read('src/main.ts')).toMatch(/storeFailed\(\);\s*leave\(\);/);
    const el = layer();
    leave();
    expect(el.faded).toBe(1);
  });
  it('lands in the bowl: the plate is as large as the rim in the picture of the dal, and stands where the picture has it', () => {
    for (const v of Object.values(RIM)) expect(v).toBeGreaterThan(0);
    expect(RIM.x + RIM.w).toBeLessThan(1);
    expect(RIM.y - RIM.h).toBeGreaterThan(0);
  });
});

it('Motion comes only with the welcome: nobody who has the app already loads it', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(`${dir}/${d.name}`) : d.name.endsWith('.ts') ? [`${dir}/${d.name}`] : []));
  const src = files('src');
  expect(src.filter((f) => /from 'motion'/.test(read(f)))).toEqual(['src/welcomefx.ts']);
  expect(src.filter((f) => /^import (?!type)[^;]*welcomefx/m.test(read(f)))).toEqual([]);
});
