import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aura, dropStretch } from '../src/glass';

// The glass that glides over to the tab that is chosen, and the glow round the screen while the AI reads a meal.

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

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
    expect(app).toContain("tabs.classList.toggle('noind', i == null);");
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
