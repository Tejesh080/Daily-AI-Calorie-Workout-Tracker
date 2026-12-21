import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aura, canRefract } from '../src/glass';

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
    expect(src).toContain('<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i>');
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
    expect(rule).toMatch(/background:conic-gradient\(from var\(--aura\),/);
    expect(rule).toMatch(/animation:aura [^;]*infinite;animation-play-state:paused/);
    expect(css).toContain("@property --aura{syntax:'<angle>';inherits:false;initial-value:0deg}");
    expect(css).toMatch(/\.thinking \.aura\{[^}]*animation-play-state:running\}/);
    expect(css).not.toMatch(/\.aura::before/);
  });
  it('keeps the pill dark glass in both modes, so its words keep their contrast over the colours', () => {
    const rule = css.match(/\n\.tpill\{([^}]*)\}/)![1];
    expect(rule).toContain('color-scheme:dark');
    expect(rule).toContain('background:#0E0F0C');
    expect(rule).toContain('color:#F2F1EA');
    // the colours flow only through the lower part, under the words
    expect(css).toMatch(/\.tpill::before\{[^}]*mask:linear-gradient\(180deg,transparent 52%,#000 92%\)/);
  });
});
