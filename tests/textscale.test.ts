import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyTextScale, textScaleFrom } from '../src/textscale';
import { GROUPS } from '../src/muscles';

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
    for (const r of ['.mtt h3{margin-top:0;margin-bottom:0;overflow-wrap:normal}', '.hugetext .meal{grid-template-columns:minmax(0,1fr)}', '.hugetext .exh .exw{flex:1 1 60%}', '.bigtext .exl li>span:first-child,.hugetext .prs li span{flex-basis:100%}', '.hugetext .lift{']) expect(css, r).toContain(r);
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
    for (const r of ['.hnum>small', '.tbig small', '.flsum>div:first-child>b small', '.sbu', '.nth b small'])
      expect(css, r).toMatch(new RegExp(`\\n${r.replace(/[.>:]/g, '\\$&')}\\{[^}]*\\* min\\(var\\(--ts,1\\), ?1\\.5\\) \\/ var\\(--ts,1\\)\\)`));
  });
});

// The review of 23 December 2026, at 150% on a 360 px phone.
describe('names and numbers at 1.3 times and more', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('gives the muscles a column their longest name fits in: "Hamstring / s"', () => {
    const [, least, bar] = css.match(/\n\.musc li\{[^}]*grid-template-columns:clamp\(([\d.]+)em,[^)]*\) minmax\((\d+)px,1fr\) auto/)!;
    expect(Math.max(...GROUPS.map((g) => g.length))).toBe('Hamstrings'.length); // 5.0 em wide
    expect(+least).toBeGreaterThanOrEqual(5.1);
    // Name, bar, number and the two gaps beside each other on a card 250 px wide (a 320 px phone), up to where hugetext begins.
    const px = 15 * 1.46;
    expect(+least * px + +bar + 2.4 * px + 20).toBeLessThanOrEqual(250);
    expect(css).toMatch(/\.hugetext \.musc li\{grid-template-columns:minmax\(0,1fr\) auto\}/);
  });
  it('puts a target on a line of its own under each of the three numbers: "48 / ⏎ 140 g"', () => {
    expect(readFileSync('src/views/today.ts', 'utf8')).toContain('</b> <span class="of">/ ${max}&nbsp;g</span></span>');
    expect(css).toMatch(/\n\.mc \.of\{white-space:nowrap\}/);
    expect(css).toMatch(/\n\.bigtext \.mc \.of\{display:block\}/);
  });
});

describe('the vitamins and minerals at large text', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('has its count under its name, as every card that opens: beside it, "Vitamins" and "minerals" broke in two', () => {
    for (const f of ['src/views/micro.ts', 'src/views/train.ts']) {
      const cards = [...readFileSync(f, 'utf8').matchAll(/<details class="card[^>]*>.*?<\/summary>/g)].map((m) => m[0]);
      expect(cards.length, f).toBeGreaterThan(0);
      for (const c of cards) expect(c, f).toMatch(/^<details class="card sesd"[^>]*><summary><span><span class="ct">.*<\/span><small>.*<\/small><\/span><\/summary>$/);
    }
  });
  it('breaks a long amount only after its comma: on one line, "0.35 of 160 mg, maybe more" pushed the sheet sideways', () => {
    // At every size: with the two largest only, "1,072 mg, maybe more, limit 2,000 mg" ran 39 px out of its card at 150%.
    const own = [...css.matchAll(/^\.mi small\{([^}]*)\}/gm)].map((m) => m[1]).join(';');
    expect(own).toContain('text-align:right');
    expect(own).not.toContain('nowrap');
    const src = readFileSync('src/views/micro.ts', 'utf8');
    expect(src).toContain("const MORE = ', maybe&nbsp;more';");
    // a number never parts from its unit
    expect(src).not.toMatch(/fmtAmount\([^)]*\)\} \$\{meta\.unit\}/);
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

describe('a meal idea on Today', () => {
  it('shows its whole name at large text: one tap logs it, and "Greek yogurt and cooked…" does not say what', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.bigtext .nmt b{-webkit-line-clamp:5}');
    // at the largest sizes Log goes under the name: beside it, "Greek yogurt and cooked bean sprouts" was cut to "cooked bean…"
    expect(css).toContain('.hugetext .nmi{flex-wrap:wrap}');
    expect(css).toContain('.hugetext .nmt{flex-basis:100%}');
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
    for (const f of ['train', 'progress']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toContain('--w:${Math.max(...stats.map(([, v]) => numEms(v)))}');
    expect(css).toMatch(/\.dstats>div\{container-type:inline-size/);
    // and so does the word under it: "minute / s" at 320 px and the largest text
    expect(css).toMatch(/\.dstats small\{font-size:calc\(min\(var\(--fs-note\) \* var\(--ts,1\), 25cqi\) \/ var\(--ts,1\)\)\}\}/);
  });
});
