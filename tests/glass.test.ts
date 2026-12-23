import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canDisperse, canRefract, dropStretch, lensData, lensFilter, lensFor } from '../src/glass';

// Liquid glass, second pass (owner, 21 December 2026: "more liquid glass in a different way, like Apple premium",
// with Framer's GrainOverlay, Auraframe and ThinkingPill as references): the lens on the floating glass, the glow
// round the screen while the AI reads a meal, and the pill that says so.

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const no = () => ({ matches: false });
const yes = () => ({ matches: true });
const can = () => true;

describe('the lens on the floating glass', () => {
  it('bends the edges in the Android app, which runs on Chromium', () => {
    expect(canRefract({ userAgent: WEBVIEW, deviceMemory: 4 }, no, can)).toBe(true);
    // the test browser, which is Chromium too
    expect(canRefract({ userAgent: 'Mozilla/5.0 HeadlessChrome/131.0.0.0 Safari/537.36' }, no, can)).toBe(true);
  });
  it('keeps the plain blur where an SVG filter in backdrop-filter would drop it: Safari, Chrome on iPhone, Firefox', () => {
    expect(canRefract({ userAgent: SAFARI }, no, can)).toBe(false);
    expect(canRefract({ userAgent: SAFARI.replace('Version/18.1', 'CriOS/131.0.6778.73') + ' Chrome/131' }, no, can)).toBe(false);
    expect(canRefract({ userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0' }, no, can)).toBe(false);
    expect(canRefract({ userAgent: WEBVIEW }, no, () => false)).toBe(false);
  });
  it('keeps the plain blur on a phone with 2 GB of memory or less, and with Reduce transparency', () => {
    expect(canRefract({ userAgent: WEBVIEW, deviceMemory: 2 }, no, can)).toBe(false);
    expect(canRefract({ userAgent: WEBVIEW, deviceMemory: 8 }, yes, can)).toBe(false);
  });
});

describe('the lens, built for the size of each piece of glass (after Framer\'s LiquidGlassNavbar)', () => {
  // a capsule like the tab bar: 200 × 60, fully round ends, a 20 px rim
  const W = 200, H = 60;
  const d = lensData(W, H, 30, 20);
  const at = (x: number, y: number) => [d[(y * W + x) * 4], d[(y * W + x) * 4 + 1]];
  it('leaves the middle still, so the words on the glass sit over a calm patch', () => {
    expect(at(100, 30)).toEqual([128, 128]);
    expect(at(60, 30)).toEqual([128, 128]);
  });
  it('pulls what is further in out to the rim, harder the nearer the rim', () => {
    const [, top] = at(100, 0); // at the top edge, what is below is pulled up
    const [, near] = at(100, 10);
    expect(top).toBeGreaterThan(near);
    expect(near).toBeGreaterThan(128);
    expect(at(100, 59)[1]).toBeLessThan(128); // at the bottom edge, what is above is pulled down
  });
  it('bends the round ends round their curve, not straight across', () => {
    // at the far right of the capsule the pull is sideways only; up its curve it pulls sideways and down together
    const [rx, ry] = at(199, 30);
    expect(rx).toBeLessThan(128);
    expect(Math.abs(ry - 128)).toBeLessThanOrEqual(3); // half a pixel off the middle
    const [cx, cy] = at(185, 8);
    expect(cx).toBeLessThan(128);
    expect(cy).toBeGreaterThan(128);
  });
  it('bends a bar more than a small pill', () => {
    expect(lensFor(64).scale).toBeGreaterThan(lensFor(34).scale);
    expect(lensFor(200).scale).toBeLessThanOrEqual(100);
    expect(lensFor(34).bezel).toBeLessThan(34 / 2);
  });
  // 23 December 2026: the rim took 24 px above and 24 below of a bar 66 px high, so the words lay in the bend, and the
  // colours behind it were doubled until green and orange ran through the bar.
  it('keeps the bend to the rim, so the words of a bar lie on a calm patch', () => {
    expect(lensFor(66)).toEqual({ bezel: 15, scale: 53 });
    for (const h of [34, 44, 66, 120]) expect(lensFor(h).bezel, String(h)).toBeLessThanOrEqual(Math.min(16, h / 4));
  });
  it('lets the colours behind the glass through as they are, not louder', () => {
    const all = [...css.matchAll(/saturate\((\d+)%\)/g)].map((m) => +m[1]);
    expect(all.length).toBeGreaterThan(3);
    expect(Math.max(...all)).toBeLessThanOrEqual(130);
    expect(css).not.toMatch(/brightness\(/);
  });
  it('is thick enough under the tabs for their words, and faint behind the page', () => {
    // At .76 a dark photo under the light bar was a grey patch behind "Today", like a second chosen tab.
    const [light, dark] = [...css.matchAll(/\n(?:\.refract )?\.tabs\{[^}]*?background:light-dark\(rgba\(251,250,246,(\.\d+)\),rgba\(32,33,35,(\.\d+)\)\)/g)].map((m) => [+m[1], +m[2]])[0];
    expect(css.match(/\n(?:\.refract )?\.tabs\{[^}]*background/g)).toHaveLength(1); // one bar, with the lens or without
    expect(light).toBeGreaterThanOrEqual(0.94);
    expect(dark).toBeGreaterThanOrEqual(0.84);
    const wash = [...css.match(/\nbody::before\{([^}]*)\}/)![1].matchAll(/var\(--(?:eaten|fat|pro)\) (\d+)%/g)].map((m) => +m[1]);
    expect(wash).toHaveLength(3);
    expect(Math.max(...wash)).toBeLessThanOrEqual(7);
  });
  it('draws the lens in the size of the glass itself', () => {
    const f = lensFilter('lens1', 370, 64, 'data:image/png;base64,AA', 96);
    expect(f).toContain('<filter id="lens1" x="0" y="0" width="370" height="64" filterUnits="userSpaceOnUse"');
    expect(f).toContain('<feImage href="data:image/png;base64,AA" x="0" y="0" width="370" height="64" preserveAspectRatio="none" result="m"/>');
    expect(f.match(/feDisplacementMap/g)).toHaveLength(1);
  });
  it('splits the colours a little at the rim only where the phone has room for three passes', () => {
    const f = lensFilter('lens2', 370, 64, 'x', 96, 3);
    expect(f.match(/feDisplacementMap/g)).toHaveLength(3);
    expect(f).toContain('scale="99"');
    expect(f).toContain('scale="93"');
    expect(canDisperse({ userAgent: WEBVIEW, deviceMemory: 8 })).toBe(true);
    expect(canDisperse({ userAgent: WEBVIEW, deviceMemory: 4 })).toBe(false);
    expect(canDisperse({ userAgent: WEBVIEW })).toBe(false);
  });
  it('reads the engine from the brands where the browser gives them', () => {
    expect(canRefract({ userAgent: SAFARI, userAgentData: { brands: [{ brand: 'Chromium' }, { brand: 'Google Chrome' }] } }, no, can)).toBe(true);
    expect(canRefract({ userAgent: WEBVIEW, userAgentData: { brands: [{ brand: 'Not A Brand' }] } }, no, can)).toBe(false);
  });
});

describe('the drop over the chosen tab', () => {
  it('stretches more the further it goes, and never past a third', () => {
    expect(dropStretch(0.5)).toBeCloseTo(1.12);
    expect(dropStretch(-1)).toBeCloseTo(1.24);
    expect(dropStretch(1.5)).toBeCloseTo(1.34);
    expect(dropStretch(3)).toBeCloseTo(1.34);
  });
  it('springs a little past the tab and back, inside the time limit, and plays the stretch on each move', () => {
    expect(css).toMatch(/\.tabs \.ind\{transition:left 280ms linear\(0,[^)]*1\.04 42%[^)]*\),opacity 160ms var\(--out\)\}/);
    expect(css).toMatch(/\.tabs \.ind\.go\{animation:drop 280ms var\(--out\)\}/);
    expect(css).toMatch(/@keyframes drop\{35%\{scale:var\(--sx,1\.2\) \.86\}\}/);
    const app = readFileSync('src/app.ts', 'utf8');
    expect(app).toContain("if (was !== '' && i != null && !tabs.classList.contains('noind')) dropMove(tabs, x - +was);");
    expect(app).toMatch(/tabs\.classList\.toggle\('noind', i == null\);\n {2}\}\n {2}lensUp\(\);/);
  });
});

// The owner, 24 December 2026, with a picture of the glow in six colours that the first version had: "stylish and subtle
// lights instead of ours it feels bit exaggerating and don't just copy ios siri lights just inspire and create one for our
// app uniquely but in this aesthetics for our app colours". Two thin threads of light run round the rim of the phone.
describe('while the AI reads a meal', () => {
  const rule = (sel: string) => new RegExp(`\\n${sel.replace(/[.+]/g, '\\$&')}\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const src = readFileSync('src/views/ai.ts', 'utf8');
  it('the light has the colours of the app: lime ahead, cream in its middle, the orange of calories behind', () => {
    const r = rule('.rim');
    expect(r).toContain('--l0:light-dark(rgba(255,112,32,.95),#FFF7E4)');
    expect(r).toContain('--l1:light-dark(rgba(150,196,0,.85),rgba(208,250,70,.85))');
    expect(r).toContain('--l2:light-dark(rgba(240,86,28,.85),rgba(255,138,66,.9))');
    // no ring of many colours, which three reviewers took for another company's assistant
    expect(css).not.toMatch(/conic-gradient|@property --aura/);
    for (const s of ['.rv', '.rh']) expect(new Set([...rule(s).matchAll(/var\(--(l\d)/g)].map((m) => m[1])).size, s).toBe(3);
  });
  it('is thin: bright for 3 px at the edge, and nothing is left of it 40 px in', () => {
    expect(rule('.rv')).toContain('width:40px');
    expect(rule('.rh')).toContain('height:40px');
    expect(rule('.rv')).toContain('radial-gradient(2.4px 36% at 0 48%,var(--l0)');
  });
  it('lies over everything, takes no tap, and is moved by the graphics chip alone', () => {
    for (const x of ['position:fixed', 'inset:0', 'pointer-events:none', 'z-index:90']) expect(rule('.rim')).toContain(x);
    for (const k of ['rimup', 'rimalong']) expect(new RegExp(`@keyframes ${k}\\{(?:[^{}]*\\{[^{}]*\\})*\\}`).exec(css)![0]).not.toMatch(/top|left|height|width|background|filter/);
    expect(readFileSync('src/rim.ts', 'utf8')).toContain("el.setAttribute('aria-hidden', 'true')");
  });
  it('comes on when a meal is sent, and goes with the answer or with the sheet', () => {
    expect(src).toMatch(/renderSheet\(\);\n {2}rim\(true\);/);
    expect(src).toMatch(/clearTimeout\(slow\);\n {4}if \(mine === run\) rim\(false\);/);
    expect(src).toMatch(/sheetClosers\.push\(\(\) => \{\n {4}run\+\+;\n {4}rim\(false\);/);
  });
  it('says what it is doing in the glass the calories will stand in, and in a small dark pill where a label is read', () => {
    expect(src).toContain('<p class="pwait" id="aiwait" role="status" aria-live="polite">${dots(waitWords(A.from, false))}</p>');
    expect(rule('.tpill')).toContain('color-scheme:dark');
    expect(rule('.tpill')).toContain('background:#0E0F0C');
    expect(src).toContain("pill('Reading the label')");
  });
  it('has its three dots on the line of the words, right after the last one, and as large as the words', () => {
    expect(src).toMatch(/<span class="tdots">\$\{words\.slice\(at\)\}<i aria-hidden="true"><\/i>/);
    const dot = rule('.tdots i');
    expect(dot).toContain('display:inline-block');
    expect(dot).toMatch(/width:\.\d+em;height:\.\d+em/);
    expect(css).toContain('.tdots{white-space:nowrap}');
  });
});

describe('the light, on and off', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));
  /** A page that keeps what is put at its end. */
  function page(calm: boolean) {
    const at: { className: string; on: boolean }[] = [];
    vi.stubGlobal('matchMedia', () => ({ matches: calm }));
    vi.stubGlobal('document', {
      createElement: () => {
        const e = { className: '', innerHTML: '', on: false, offsetWidth: 1, setAttribute() {}, remove: () => void at.splice(at.indexOf(e), 1), classList: { add: () => (e.on = true), remove: () => (e.on = false) } };
        return e;
      },
      body: { append: (e: (typeof at)[0]) => at.push(e) },
    });
    return at;
  }
  it('fades and is then taken out of the page; sent again before that, the same light stays', async () => {
    vi.useFakeTimers();
    vi.resetModules();
    const at = page(false),
      { rim } = await import('../src/rim');
    rim(true);
    expect(at.map((e) => [e.className, e.on])).toEqual([['rim', true]]);
    rim(false);
    expect(at[0].on).toBe(false);
    rim(true);
    vi.advanceTimersByTime(1000);
    expect(at.map((e) => e.on)).toEqual([true]);
    rim(false);
    vi.advanceTimersByTime(400);
    expect(at).toEqual([]);
    rim(false); // nothing to put out
  });
  it('is not shown at all with Reduce motion: standing still it would be a stray line', async () => {
    vi.resetModules();
    const at = page(true),
      { rim } = await import('../src/rim');
    rim(true);
    expect(at).toEqual([]);
  });
});
