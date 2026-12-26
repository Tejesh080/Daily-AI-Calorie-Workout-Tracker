import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aura, canDisperse, canRefract, dropStretch, lensData, lensFilter, lensFor } from '../src/glass';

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
  it('keeps the plain blur in a Chromium from before corner-shape (Chrome 139): versions 104 and 124 drew the edge of the lens as a blue line across the tab bar', () => {
    const old = (p: string) => p !== 'corner-shape';
    expect(canRefract({ userAgent: WEBVIEW, deviceMemory: 8 }, no, old)).toBe(false);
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

describe('while the AI reads a meal', () => {
  afterEach(() => vi.unstubAllGlobals());
  function fakeRoot() {
    const cls = new Set<string>();
    vi.stubGlobal('document', { documentElement: { classList: { toggle: (c: string, on: boolean) => (on ? cls.add(c) : cls.delete(c)) } }, addEventListener: () => {} });
    return cls;
  }
  it('lights the edges of the screen, and puts them out again', () => {
    const cls = fakeRoot();
    aura(true);
    expect(cls.has('thinking')).toBe(true);
    aura(false);
    expect(cls.has('thinking')).toBe(false);
  });
  it('puts the glow out as soon as the answer is on screen', async () => {
    const cls = fakeRoot();
    cls.add('thinking');
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    setState(defaultState());
    const v = await import('../src/views/ai');
    const { aiRow } = await import('../src/ai');
    v.showReview([aiRow({ name: 'Roti', search: 'roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high' }, [])]);
    v.aiSheet();
    expect(cls.has('thinking')).toBe(false);
  });
  it('glows while a meal or a label is being read, and goes out when the sheet closes', () => {
    const src = readFileSync('src/views/ai.ts', 'utf8');
    expect(src).toContain("aura(A.mode === 'thinking' || A.reading >= 0);");
    expect(src).toMatch(/sheetClosers\.push\(\(\) => \{\s*run\+\+;\s*aura\(false\);/);
    // the words are in the pill, the moving dots are not read out
    expect(src).toContain("${pill('Reading your meal')}");
    expect(src).toContain("pill('Reading the label', 'sm')");
    expect(readFileSync('src/feedback.ts', 'utf8')).toContain('<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i>');
  });
  it('draws the glow over everything but messages, never takes a tap, and turns only while it shows', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('<div class="aura" aria-hidden="true"></div>');
    const rule = css.match(/\n\.aura\{([^}]*)\}/)![1];
    expect(rule).toContain('pointer-events:none');
    expect(rule).toContain('z-index:70'); // over the sheet (60), under messages (80)
    expect(rule).toContain('visibility:hidden');
    // one layer the size of the screen whose colours turn in place, not a large square spinning behind a mask, so a
    // cheap phone does not hold a huge texture while it waits
    // With an angle to fall back on: a browser without @property (before Chrome 85) has none half of the time, and the light blinked.
    expect(rule).toMatch(/background:conic-gradient\(from var\(--aura,0deg\),/);
    expect(rule).toMatch(/animation:aura [^;]*infinite;animation-play-state:paused/);
    expect(css).toContain("@property --aura{syntax:'<angle>';inherits:false;initial-value:0deg}");
    expect(css).toMatch(/\.thinking \.aura\{[^}]*animation-play-state:running\}/);
    expect(css).not.toMatch(/\.aura::before/);
  });
  it('has its three dots on the line of the words, right after the last one: they hung 8 px under it', () => {
    expect(readFileSync('src/feedback.ts', 'utf8')).toMatch(/<span class="tdots">\$\{words\.slice\(at\)\}<i aria-hidden="true"><\/i>/);
    const dot = css.match(/\n\.tpill i\{([^}]*)\}/)![1];
    expect(dot).toContain('display:inline-block');
    expect(dot).not.toMatch(/align-self|margin-bottom/);
    expect(css).toContain('.tdots{white-space:nowrap}');
  });
  it('keeps the pill dark glass in both modes, so its words keep their contrast over the colours', () => {
    const rule = css.match(/\n\.tpill\{([^}]*)\}/)![1];
    expect(rule).toContain('color-scheme:dark');
    expect(rule).toContain('background:#0B0C0D');
    expect(rule).toContain('color:#F4F4F1');
    // the colours flow only through the lower part, under the words
    expect(css).toMatch(/\.tpill::before\{[^}]*mask:linear-gradient\(180deg,transparent 52%,#000 92%\)/);
  });
});
