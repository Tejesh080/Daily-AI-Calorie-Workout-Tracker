import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyTextScale, followBars, textScaleFrom } from '../src/textscale';

describe('text scale from the phone setting', () => {
  it('is 1 at the normal size', () => {
    expect(textScaleFrom(16)).toBe(1);
  });
  it('reads larger system text from a size that is the same on every page', () => {
    expect(textScaleFrom(20.8)).toBe(1.3);
    expect(textScaleFrom(18.4)).toBe(1.15);
  });
  it('never goes below 1 or above 2', () => {
    expect(textScaleFrom(13.6)).toBe(1);
    expect(textScaleFrom(48)).toBe(2);
  });
  it('does not go by the text of the page, which is larger on a wider phone: every phone looked set to large text', () => {
    expect(readFileSync('src/styles.css', 'utf8')).toMatch(/\nhtml\{font-size:16px;/);
    const asked: unknown[] = [],
      root = { style: { setProperty() {} }, classList: { toggle() {} } };
    vi.stubGlobal('document', { body: {}, documentElement: root });
    vi.stubGlobal('getComputedStyle', (el: unknown) => (asked.push(el), { fontSize: '16px' }));
    applyTextScale();
    vi.unstubAllGlobals();
    expect(asked).toEqual([root]);
  });
  it('falls back to 1 when the size is unknown', () => {
    expect(textScaleFrom(NaN)).toBe(1);
    expect(textScaleFrom(0)).toBe(1);
  });
});

describe('the large text mark on the page', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Runs applyTextScale() on a stand-in page where 16 px come out as `px`, and returns the root's --ts and classes. */
  function apply(px: number, classes = new Set<string>()) {
    const props: Record<string, string> = {};
    const root = { style: { setProperty: (k: string, v: string) => (props[k] = v) }, classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) } };
    vi.stubGlobal('document', { body: {}, documentElement: root });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: `${px}px` }));
    applyTextScale();
    return { ts: props['--ts'], classes };
  }
  it('marks text at 1.3 times and more, so a fixed bar can give its label a row of its own', () => {
    expect(apply(24)).toEqual({ ts: '1.5', classes: new Set(['tight', 'bigtext']) });
    expect(apply(20.8).classes.has('bigtext')).toBe(true);
  });
  it('marks the two largest sizes of Android 14 (180% and 200%) once more, so numbers can go under a name', () => {
    expect(apply(28.8).classes).toEqual(new Set(['tight', 'bigtext', 'hugetext']));
    expect(apply(32).classes).toEqual(new Set(['tight', 'bigtext', 'hugetext']));
    expect(apply(24, new Set(['bigtext', 'hugetext'])).classes).toEqual(new Set(['tight', 'bigtext']));
    // Beside the numbers, "Plank" and "Breakfast" were split and a meal's name ran down the card a word a line.
    const css = readFileSync('src/styles.css', 'utf8');
    for (const r of ['.hugetext .nmac{flex-direction:column}', '.hugetext .exh .exw{flex:1 1 60%}', '.hugetext .prs li span{flex-basis:100%}', '.hugetext .lift{']) expect(css, r).toContain(r);
  });
  it('leaves normal and slightly larger text unmarked, and drops the mark when the phone goes back', () => {
    expect(apply(16).classes.has('bigtext')).toBe(false);
    expect(apply(18.4).classes.has('bigtext')).toBe(false);
    expect(apply(16, new Set(['bigtext'])).classes.has('bigtext')).toBe(false);
  });
});

describe('the unit beside a big number', () => {
  it('grows with the text setting too, up to one and a half times: "kcal left" stayed at 15 px for someone who asked for 30', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    // Big numbers may stay as they are, being large already. Small text may not be frozen.
    expect(css.match(/[^{}]*\{[^{}]*calc\(var\(--fs-(?:label|note|body)\) \/ var\(--ts,1\)\)[^{}]*\}/g)).toBeNull();
    for (const r of ['.hnum>small', '.sbu', '.nth b small'])
      expect(css, r).toMatch(new RegExp(`\\n${r.replace(/[.>:]/g, '\\$&')}\\{[^}]*\\* min\\(var\\(--ts,1\\), ?1\\.5\\) \\/ var\\(--ts,1\\)\\)`));
  });
});

// The review of 23 December 2026, at 150% on a 360 px phone.
describe('names and numbers at 1.3 times and more', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('puts a target on a line of its own under each of the three dials, and beside them from 1.65 times on', () => {
    expect(css).toMatch(/\n\.mc \.of\{[^}]*white-space:nowrap\}/);
    expect(css).toMatch(/\n\.hugetext \.mc\{display:grid;grid-template-columns:auto minmax\(0,1fr\)/);
    // the dial and the number in it grow by the same, so the number stays inside
    expect(css).toMatch(/\n\.dial\{[^}]*width:calc\(78px \* min\(var\(--ts,1\),1\.15\)\)/);
    expect(css).toMatch(/\n\.dial b\{[^}]*font-size:calc\(var\(--fs-num\) \* min\(var\(--ts,1\), 1\.15\)/);
  });
});

describe('the vitamins and minerals at large text', () => {
  it('breaks a long amount only after its comma: on one line, "0.35 of 160 mg, maybe more" pushed the sheet sideways', () => {
    // At every size: with the two largest only, "1,072 mg, maybe more, limit 2,000 mg" ran 39 px out of its card at 150%.
    const src = readFileSync('src/views/micro.ts', 'utf8');
    expect(src).toContain("const MORE = ', maybe&nbsp;more';");
    // a number never parts from its unit
    expect(src).toContain('${amount}&nbsp;${unit}${more}');
  });
});

describe('a message with a button at the largest text', () => {
  it('has its button under the words: beside them it stood 409 px tall on a 320 px phone, and "added" broke in two', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.toast.hasundo>span:first-child{flex:1;overflow-wrap:break-word}');
    // It stands on the left. Over an open sheet the right is where the sheet's Close button is, and at 320 px Undo lay
    // exactly on it: closing the sheet took the food back out.
    expect(css).toMatch(/\.hugetext \.toast\.hasundo\{[^}]*flex-wrap:wrap;(?!justify-content)/);
    expect(css).toMatch(/\.hugetext \.toast-undo\{margin-left:-12px\}/); // its words begin where the message does
    expect(css).toContain('.hugetext .toast.hasundo>span:first-child{flex-basis:100%}');
    expect(css).toMatch(/\.toast-undo\{[^}]*white-space:nowrap/);
  });
});

describe('two boxes side by side in a form', () => {
  it('go under each other once a date no longer fits its half', () => {
    // At 1.3 times on a 360 px phone a date read "22/12/20": half the sheet is narrower than the date and its icon.
    expect(readFileSync('src/styles.css', 'utf8')).toContain('.form{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(130px * var(--ts,1))),1fr))}');
  });
});

describe('big numbers in a row of three', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  it('grow only a little with the phone text size, so "14,403" fits a third of the sheet', () => {
    // The workout summary (finish sheet and a past workout) puts three numbers side by side and keeps each on one line.
    const rule = css.match(/\.dstats b\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/font-size:calc\(min\(var\(--fs-big\) \* min\(var\(--ts,1\), ?1\.15\), \(100vw - 68px\) \/ var\(--n,3\) \/ var\(--w,3\.37\)\) \/ var\(--ts,1\)\)/);
    // The three share one size, as large as the longest of them can be in its column (--w, from numEms()). Set for the longest
    // number there could be, "19", "42" and "11,875" were all a third smaller than they had to be.
    expect(css).toMatch(/@supports \(width:1cqi\)\{\.dstats b\{font-size:calc\(min\(var\(--fs-big\)[^;}]*, 97cqi \/ var\(--w,3\.37\)\) \/ var\(--ts,1\)\)\}\}/);
    for (const f of ['train', 'pastworkout']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toContain('--w:${Math.max(...stats.map(([, v]) => numEms(v)))}');
    expect(css).toMatch(/\.dstats>div\{container-type:inline-size/);
    // and so does the word under it: "minute / s" at 320 px and the largest text
    expect(css).toMatch(/\.dstats small\{font-size:calc\(min\(var\(--fs-note\) \* var\(--ts,1\), 25cqi\) \/ var\(--ts,1\)\)\}\}/);
  });
});

// The page reaches under the phone's clock and its row of buttons. What measures the room has to hear when Android says how high they are (31 December 2026).
describe('the bars of the phone', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('count as another size of the window when they come or change, and nothing else on the root does', () => {
    const props: Record<string, string> = {},
      sent: string[] = [];
    let changed = () => {};
    vi.stubGlobal('document', { documentElement: { style: { getPropertyValue: (k: string) => props[k] ?? '' } } });
    vi.stubGlobal('dispatchEvent', (e: Event) => sent.push(e.type));
    vi.stubGlobal('MutationObserver', class {
      constructor(f: () => void) { changed = f; }
      observe() {}
    }); // prettier-ignore
    followBars();
    const write = (k: string, v: string) => ((props[k] = v), changed());
    write('--ts', '1.3');
    write('--kb', '280px');
    expect(sent).toEqual([]);
    write('--safe-area-inset-top', '24px');
    write('--safe-area-inset-bottom', '48px');
    expect(sent).toEqual(['resize', 'resize']);
    write('--safe-area-inset-bottom', '48px');
    expect(sent).toHaveLength(2);
    expect(readFileSync('src/main.ts', 'utf8')).toContain('\nfollowBars();');
  });
});
