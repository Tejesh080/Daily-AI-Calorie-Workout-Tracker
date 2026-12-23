import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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

// Until 23 December 2026 the screen's edges glowed in six colours and the pill had the same six flowing through its floor.
// Three reviewers in a row took it for another company's assistant. Now one line reads what is being read.
describe('while the AI reads a meal', () => {
  const rule = (sel: string) => new RegExp(`\\n${sel.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const src = readFileSync('src/views/ai.ts', 'utf8');
  it('has no glow round the screen and no flowing colours', () => {
    expect(readFileSync('index.html', 'utf8')).not.toContain('class="aura"');
    expect(css).not.toMatch(/conic-gradient|@property --aura|\.tpill::before|\.thinking/);
    expect(src).not.toContain('aura(');
  });
  it('passes one thin line in one colour over the photo, or over the words of a described meal', () => {
    // In the colour of progress. In the red of calories it looked as if something was wrong with the words under it.
    expect(rule('.aithumb i')).toMatch(/border-bottom:1\.5px solid var\(--lime\)/); // a photo is the same in both modes
    expect(rule('.aiquote i')).toMatch(/border-right:1\.5px solid var\(--pro\)/);
    for (const s of ['.aithumb i', '.aiquote i']) expect(rule(s)).not.toMatch(/eaten|255,90,31/);
    expect(rule('.aithumb i')).toMatch(/animation:scan [\d.]+s [^;]*infinite/);
    expect(rule('.aiquote i')).toMatch(/animation:scanx [\d.]+s [^;]*infinite/);
    // moved by the phone's graphics chip alone, and never in the way of a finger
    for (const k of ['scan', 'scanx']) expect(new RegExp(`@keyframes ${k}\\{(?:[^{}]*\\{[^{}]*\\})*\\}`).exec(css)![0]).not.toMatch(/top|left|height|width|background/);
    expect(css).toMatch(/\.aithumb i,\.aiquote i\{[^}]*pointer-events:none/);
    // standing still it would be a stray line on the picture
    expect(css).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\.aithumb i,\.aiquote i\{display:none\}\}/);
  });
  it('says what it is doing in a plain dark pill, the same in both modes', () => {
    expect(rule('.tpill')).toContain('color-scheme:dark');
    expect(rule('.tpill')).toContain('background:#0E0F0C');
    expect(rule('.tpill')).toContain('color:#F2F1EA');
    expect(css).not.toContain('.tpill::after');
    expect(src).toContain("pill('Reading the label', 'sm')");
  });
  it('has its three dots on the line of the words, right after the last one: they hung 8 px under it', () => {
    expect(src).toMatch(/<span class="tdots">\$\{words\.slice\(at\)\}<i aria-hidden="true"><\/i>/);
    const dot = rule('.tpill i');
    expect(dot).toContain('display:inline-block');
    expect(dot).not.toMatch(/align-self|margin-bottom/);
    expect(css).toContain('.tdots{white-space:nowrap}');
  });
});
