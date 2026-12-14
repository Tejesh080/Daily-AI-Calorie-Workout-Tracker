import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Part D of docs/PLAN.md: every control is at least 44 x 44 CSS px to tap. Small controls keep their look and
// grow only their hit area through a transparent ::after; chips and segment buttons are simply 44 px tall.
const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(sel + '{');
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};
const minH = (sel: string) => Number(/min-height:(\d+)px/.exec(rule(sel))?.[1] ?? 0);

describe('tap targets', () => {
  it('gives small buttons and links a hit area that reaches 44 px', () => {
    const hit = css.match(/\/\* tap44 \*\/\s*([^{]+)\{position:relative\}/);
    expect(hit, 'selector list for the hit-area rule').not.toBeNull();
    const after = css.match(/\/\* tap44 \*\/[^\n]*\n[^\n]*\n([^{]+)::after\{([^}]*)\}/);
    expect(after, 'the ::after rule').not.toBeNull();
    expect(after![2]).toContain('content:""');
    expect(after![2]).toMatch(/width:max\(100%,44px\)/);
    expect(after![2]).toMatch(/height:max\(100%,44px\)/);
    for (const s of ['.ghost.sm', '.btn.sm', '.link', '.seclink', '.wkpill', '.tplus', '.pill.back', '.twb']) expect(hit![1], s).toContain(s);
  });
  it('gives the privacy policy link in Settings a 44 px tap area', () => {
    const hit = css.match(/\/\* tap44 \*\/\s*([^{]+)\{position:relative\}/)!;
    expect(hit[1]).toContain('.about-link');
    expect(css).toContain('.about-link::after');
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<a class="about-link" href="privacy.html">Privacy policy<\/a>/);
  });
  it('makes chips, segment buttons and the water buttons 44 px tall', () => {
    expect(minH('.chip')).toBeGreaterThanOrEqual(44);
    expect(minH('.seg button')).toBeGreaterThanOrEqual(44);
    expect(minH('.wtile .wbtns>button')).toBeGreaterThanOrEqual(44);
    expect(minH('.aiex .chip')).toBeGreaterThanOrEqual(44);
  });
});
