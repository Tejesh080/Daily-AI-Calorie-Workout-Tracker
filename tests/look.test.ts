import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Owner, 2 January 2027: "the old version of this app looks much better", "only the welcome screen and onboarding page looks good". The two looks use the
// same names for different things, so what keeps them apart is that only one stylesheet is ever switched on.
interface El { tag: string; dataset: Record<string, string>; kids: El[]; className?: string; name?: string; content?: string; up?: El; remove(): void }
const el = (tag: string): El & Record<string, unknown> => {
  const e: any = { tag, dataset: {}, kids: [], setAttribute: (k: string, v: string) => (e[k] = v) };
  e.append = (x: any) => ((x.up = e), e.kids.push(x));
  e.prepend = (x: any) => ((x.up = e), e.kids.unshift(x));
  e.remove = () => e.up && (e.up.kids = e.up.kids.filter((k: unknown) => k !== e));
  e.querySelector = (q: string) => (q === ':scope>.room' ? (e.kids.find((k: any) => k.className === 'room') ?? null) : null);
  Object.defineProperty(e, 'childElementCount', { get: () => e.kids.length });
  Object.defineProperty(e, 'firstElementChild', { get: () => e.kids[0] });
  Object.defineProperty(e, 'previousElementSibling', { get: () => e.up?.kids[e.up.kids.indexOf(e) - 1] ?? null });
  return e;
};
let head: any, body: any, top: any, root: any, sheets: { ownerNode: unknown; disabled: boolean }[], app: typeof import('../src/app'), look: typeof import('../src/look'), step: string;
beforeEach(async () => {
  vi.resetModules();
  [head, body, top, root] = ['head', 'body', 'header', 'html'].map(el);
  const main = { ownerNode: el('link'), disabled: false };
  sheets = [main];
  const put = head.append;
  head.append = (x: any) => (put(x), x.tag === 'style' && sheets.push({ ownerNode: x, disabled: false }));
  vi.stubGlobal('Image', class {}); // prettier-ignore
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('window', { addEventListener() {}, matchMedia: () => ({ matches: true }) });
  vi.stubGlobal('document', {
    addEventListener() {}, createElement: el, head, body, documentElement: root, get styleSheets() { return sheets; }, getElementById: () => null,
    querySelector: (q: string) => (q === '.top' ? top : null), querySelectorAll: (q: string) => (q === '.room' ? [body, top].flatMap((x) => x.kids) : []),
  }); // prettier-ignore
  app = await import('../src/app');
  look = await import('../src/look');
  step = '0';
  app.partOf.welcome = () => step;
});
const on = () => sheets.map((s) => !s.disabled);
/** Draws a screen, as far as its look goes. */
const draw = (tab: string) => {
  vi.stubGlobal('location', { hash: `#${tab}`, search: '' });
  vi.spyOn(app, 'tab', 'get').mockReturnValue(tab as never);
  look.dress();
};

describe('the two looks', () => {
  it('leave every screen but the welcome as it is: no second stylesheet, no room', () => {
    for (const t of ['today', 'meals', 'train', 'progress', 'settings']) draw(t);
    expect([on(), body.kids, top.kids, root.dataset.room, head.kids]).toEqual([[true], [], [], undefined, []]);
  });
  it('change over whole, and back again without a trace', () => {
    draw('welcome');
    expect(on()).toEqual([false, true]);
    expect([root.dataset.room, body.kids.length, top.kids.length]).toEqual(['orange', 1, 1]);
    expect(head.kids[0]).toMatchObject({ name: 'theme-color', content: '#B23213' });
    step = '9';
    look.dress();
    expect([root.dataset.room, head.kids[0].content, body.kids[0].kids.map((k: El) => k.dataset.room)]).toEqual(['target', '#E1CDAC', ['target']]);
    draw('today');
    expect([on(), body.kids, top.kids, root.dataset.room, head.kids.map((k: El) => k.tag)]).toEqual([[true, false], [], [], undefined, ['style']]);
    draw('welcome');
    expect([on(), sheets.length]).toEqual([[false, true], 2]);
  });
  it('are told before anything on the screen is measured', () => {
    expect(app.dressing).toContain(look.dress);
    expect(app.drawn[0]).toBe(look.dress);
    expect(readFileSync('src/app.ts', 'utf8')).toMatch(/v\.innerHTML = html[^\n]*\n\s*dressing\.forEach\(\(f\) => f\(\)\);\n\s*renderHead\(\);/);
  });
});

describe('the phone’s own bars', () => {
  it('start as the splash screen does, go with each room, and are the app’s own again on every other screen', async () => {
    const said: unknown[] = [];
    vi.resetModules();
    vi.doMock('@capacitor/core', async (orig) => ({
      ...(await orig<object>()),
      Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true },
      SystemBars: { setStyle: async (o: { style: string }) => void said.push(o.style) },
      registerPlugin: () => ({ paint: async (o: { colour: string }) => void said.push(o.colour) }),
    }));
    app = await import('../src/app');
    look = await import('../src/look');
    app.partOf.welcome = () => step;
    draw('welcome');
    step = '9';
    look.dress();
    draw('today');
    vi.doUnmock('@capacitor/core');
    expect(said).toEqual(['DARK', '#B23213', 'LIGHT', '#E1CDAC', 'DEFAULT', '']);
    const res = (f: string) => readFileSync(`android/app/src/main/res/values/${f}.xml`, 'utf8');
    expect(res('app_theme')).toContain('<color name="splash_background">#B23213</color>');
    for (const k of ['android:windowBackground', 'android:statusBarColor', 'android:navigationBarColor', 'windowSplashScreenBackground']) expect(res('styles')).toContain(`<item name="${k}">@color/splash_background</item>`);
    // The splash screen goes in one step. To fade, it was drawn a second time, and the page showed through in between.
    expect(readFileSync('capacitor.config.ts', 'utf8')).toMatch(/SplashScreen: \{ launchAutoHide: false, launchFadeOutDuration: 0, backgroundColor: '#B23213'/);
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/storeFailed\(\);\s*barSigns\(\);/); // also where the data could not be read
    expect(main).toMatch(/opened\(\(\) => tab !== 'welcome' && barSigns\(\)\)/);
  });
});

describe('before the first screen', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('the page is the orange of the start picture: a pale one showed between it and the metal', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('<body data-tab="start">');
    expect(css).toContain('--start:#B23213;');
    expect(css).toContain('body[data-tab=start]::before{background:var(--start);-webkit-mask:none;mask:none}');
    expect(css).toContain('body[data-tab=start] .top,body[data-tab=start] .tabs{visibility:hidden}');
    expect(JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')).background_color).toBe('#B23213');
  });
  it('the pages that say why the app cannot start have no tab bar', () => {
    expect(css).toContain('body[data-tab=welcome] .tabs,body[data-tab=welcome] .gear,body[data-tab=settings] .gear{display:none}');
    expect(readFileSync('src/app.ts', 'utf8')).toMatch(/function storeFailed\(\) \{\s*document\.body\.dataset\.tab = 'welcome';/);
    expect(readFileSync('public/old.js', 'utf8')).toContain("setAttribute('data-tab', 'welcome')");
  });
});

describe('what must not come back by accident', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('the app has both its light and its dark look, and no room, in its own stylesheet', () => {
    expect(css).toContain('color-scheme:light dark');
    expect(css).not.toMatch(/data-room|\.room\b|welcome\//);
  });
  it('the files of the new look that are gone stay gone', () => {
    const src = readdirSync('src'),
      views = readdirSync('src/views');
    for (const f of ['rooms.css', 'room.ts', 'rooms', 'thali.ts']) expect(src).not.toContain(f);
    for (const f of ['thali.ts', 'setstage.ts', 'dishstage.ts', 'pills.ts']) expect(views).not.toContain(f);
  });
  it('only the welcome is drawn with what belongs to it', () => {
    for (const f of readdirSync('src/views').filter((x) => !/^welcome/.test(x))) expect(readFileSync(`src/views/${f}`, 'utf8'), f).not.toMatch(/welcomebits|\/welcome\/|'\.\/wheel'/);
  });
});
