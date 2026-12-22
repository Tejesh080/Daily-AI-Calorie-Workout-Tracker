import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every control is at least 48 x 48 CSS px to tap, which is Android's own minimum (it was 44 until 22 December 2026).
// A control that looks smaller keeps its look: a transparent ::after makes only its tap area bigger.
const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(sel + '{');
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};
const minH = (sel: string) => Number(/min-height:(\d+)px/.exec(rule(sel))?.[1] ?? 0);

describe('tap targets', () => {
  const list = /\/\* tap48 \*\/\s*([^{]+)\{position:relative\}\s*([^{]+)\{([^}]*)\}/.exec(css);
  it('gives every control that looks smaller a tap area of 48 px', () => {
    expect(list, 'the rule for the tap area').not.toBeNull();
    const [, on, after, how] = list!;
    expect(how).toContain('content:""');
    expect(how).toMatch(/width:max\(100%,48px\)/);
    expect(how).toMatch(/height:max\(100%,48px\)/);
    const names = on.split(',').map((x) => x.trim());
    expect(after.split(',').map((x) => x.trim())).toEqual(names.map((n) => `${n}::after`));
    for (const n of ['.ghost', '.btn', '.chip', '.link', '.seclink', '.pill', '.tplus', '.twb', '.x', '.gear', '.chk', '.seg button', '.stepper button', '.estep button', '.radd', '.rbtn', '.about-link', '.rest button', '.toast-undo']) expect(names, n).toContain(n);
  });
  it('makes everything else, which has no room for a hidden area, 48 px tall', () => {
    // A box to type in cannot have an ::after, and the one of a list that opens is its arrow.
    for (const n of ['details summary', '.set input', '.rg input', '.rmat input', '.pexf input', '.akg input', '.aiq .estep input', '.fldh', '.pr', '.nmac.qtgt', '.tsee', '.switch']) expect(minH(n), n).toBeGreaterThanOrEqual(48);
  });
  it('gives the privacy policy link in Settings the same', () => {
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<a class="about-link" href="privacy.html">Privacy policy<\/a>/);
  });
  it('says which meal each Add food on Today is for: several buttons of one name mean nothing read aloud', () => {
    expect(readFileSync('src/views/today.ts', 'utf8')).toMatch(/Add food<span class="sr"> to \$\{[^}]+\}<\/span>/);
  });
});
