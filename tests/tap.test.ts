import { readFileSync, readdirSync } from 'node:fs';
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
    for (const n of ['.ghost', '.btn', '.chip', '.link', '.seclink', '.pill', '.x', '.gear', '.chk', '.seg button', '.stepper button', '.estep button', '.radd', '.rbtn', '.about-link', '.rest button', '.toast-undo']) expect(names, n).toContain(n);
  });
  it('never takes the arrow of a list that opens for its tap area: that drew a box around "More ways to add"', () => {
    const names = list![1].split(',').map((x) => x.trim()).filter((x) => /^\.[\w-]+$/.test(x)).map((x) => x.slice(1));
    const both = readdirSync('src/views').flatMap((f) => [...readFileSync(`src/views/${f}`, 'utf8').matchAll(/<summary\b[^>]*class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter((c) => names.includes(c)).map((c) => `${f}: ${c}`)));
    // Either no such class on a <summary>, or the arrow's rule wins over the tap area's.
    expect(both.length === 0 || /details>summary[^{]*::after\{[^}]*width:8px/.test(css.slice(css.indexOf('/* tap48 */'))), both.join(', ')).toBe(true);
  });
  it('makes everything else, which has no room for a hidden area, 48 px tall', () => {
    // A box to type in cannot have an ::after, and the one of a list that opens is its arrow.
    for (const n of ['details summary', '.set input', '.rg input', '.rmat input', '.pexf input', '\ninput,select,textarea', '.aiq .estep input', '.fldh', '.mfood', '.habv', '.nfoot,.wkline', '.switch']) expect(minH(n), n).toBeGreaterThanOrEqual(48);
  });
  it('gives the privacy policy link in Settings the same', () => {
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<a class="about-link" href="privacy.html">Privacy policy<\/a>/);
  });
  it('says which meal each Add food on Today is for: several buttons of one name mean nothing read aloud', () => {
    // An empty meal is one button named by the meal and "add food"; the open one has its own under its foods.
    const today = readFileSync('src/views/today.ts', 'utf8');
    expect(today).toContain('Add food<span class="sr"> to ${low}</span>');
    expect(today).toContain('<span class="sr">, add food</span>');
  });
  it('gives a little less and a little more of a food 48 px each, which do not lie on each other’s sign', () => {
    expect(rule('.stp')).toContain('width:48px;height:48px');
    const over = Number(/margin-left:-(\d+)px/.exec(rule('.stp+.stp'))![1]);
    expect(over).toBeLessThan((48 - 26) / 2 + 2);
  });
});
