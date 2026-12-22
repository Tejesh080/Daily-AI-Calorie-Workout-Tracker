import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => css.split('\n').find((l) => l.startsWith(sel + '{')) ?? '';
const root = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
const px = (name: string) => +(new RegExp(`--${name}:\\s*(\\d+)px`).exec(css)?.[1] ?? NaN);

describe('page end clears the fixed bars', () => {
  it('names the bar heights as variables', () => {
    for (const n of ['tab-h', 'rest-h', 'rest-h-big', 'bar-gap']) expect(px(n), n).toBeGreaterThan(0);
    expect(root).toContain('--tab-h');
  });
  it('the tab bar variable covers the tab bar (min-height 52 + padding 12 + border 1)', () => {
    expect(px('tab-h')).toBeGreaterThanOrEqual(65);
  });
  it('the page end padding is built from the variables, not magic numbers', () => {
    expect(rule('body')).toMatch(/padding-bottom:calc\(var\(--tab-h\)[^;]*var\(--safe-b\)\)/);
    expect(rule('body.resting')).toMatch(/var\(--rest-top\)/);
    expect(rule('.tight body.resting')).toMatch(/var\(--rest-top-big\)/);
  });
  it('the rest bar sits on the tab bar and the end of the page clears the rest bar at normal and big text', () => {
    expect(css).toMatch(/--rest-top:calc\(var\(--tab-h\) \+ var\(--rest-h\)[^;]*\)/);
    expect(css).toMatch(/--rest-top-big:calc\(var\(--tab-h\) \+ var\(--rest-h-big\)[^;]*\)/);
    expect(px('rest-h-big')).toBeGreaterThan(px('rest-h'));
    expect(rule('.rest')).toContain('bottom:calc(var(--tab-h) +');
  });
  it('sets, the reps question and Finish scroll clear of both bars', () => {
    expect(css).toMatch(/\.set,\.rirq,\.sfin\{scroll-margin-bottom:calc\(var\(--tab-h\)/);
    expect(css).toMatch(/body\.resting \.set,body\.resting \.rirq,body\.resting \.sfin\{scroll-margin-bottom:calc\(var\(--rest-top\)/);
    expect(css).toMatch(/\.tight body\.resting \.set,\.tight body\.resting \.rirq,\.tight body\.resting \.sfin\{scroll-margin-bottom:calc\(var\(--rest-top-big\)/);
  });
  it('a sheet\'s scroll area ends with room below its last control', () => {
    expect(rule('.sheet-b')).toMatch(/padding:6px 16px calc\(\d+px \+ var\(--safe-b\)\)/);
  });
});
