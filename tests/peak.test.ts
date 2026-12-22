import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { peakOf, smoothPath, type TrendPt } from '../src/trend';

// Trends on Progress after Framer's PeakChart (owner, 21 December 2026): a soft glow under a smooth weight line, one
// day worth a ring, and a chart that draws in once. "Peak" means the day that is a win, never just the biggest number.

const day = (i: number) => `2026-12-${String(i + 1).padStart(2, '0')}`;
const wpts = (avgs: (number | null)[]): TrendPt[] => avgs.map((a, i) => ({ d: day(i), v: a, a }));
const vpts = (vs: (number | null)[]): TrendPt[] => vs.map((v, i) => ({ d: day(i), v, a: null }));
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the day worth a ring', () => {
  it('rings the lowest weight average, once it is below where the range began', () => {
    expect(peakOf('w', wpts([88, 87.6, 87.1, 87.4, 86.9, 87.2]))).toBe(4);
    // a weight that only went up has nothing to ring: the start was never beaten
    expect(peakOf('w', wpts([85, 85.4, 85.9, 86.2]))).toBe(-1);
    // a flat month neither
    expect(peakOf('w', wpts([85, 85.02, 84.98, 85.01]))).toBe(-1);
    // too few averages to say
    expect(peakOf('w', wpts([88, 87]))).toBe(-1);
    // days without an average are passed over
    expect(peakOf('w', wpts([88, null, 87, null, 86.5, null]))).toBe(4);
  });
  it('rings the best day of protein, steps and water, the latest if two tie', () => {
    expect(peakOf('p', vpts([120, 160, null, 150]))).toBe(1);
    expect(peakOf('s', vpts([8000, 10500, 9000, 10500]))).toBe(3);
    expect(peakOf('h', vpts([1500, null, 2250]))).toBe(2);
    expect(peakOf('p', vpts([null, 140, null]))).toBe(-1);
  });
  it('never rings calories: the day with the most eaten is no win', () => {
    expect(peakOf('k', vpts([1800, 2600, 2100]))).toBe(-1);
  });
});

describe('the smooth weight line', () => {
  const pts = [
    [0, 50],
    [10, 40],
    [20, 40],
    [30, 10],
  ];
  const nums = (d: string) => [...d.matchAll(/-?\d+(\.\d+)?/g)].map((m) => +m[0]);
  it('runs through every day it is given', () => {
    const d = smoothPath(pts);
    expect(d.startsWith('M0.0,50.0C')).toBe(true);
    expect(d.endsWith(' 30.0,10.0')).toBe(true);
    expect(d.match(/C/g)).toHaveLength(3);
  });
  it('never bends past the days either side, so it shows no weight nobody weighed', () => {
    // every control point stays between the two days it joins: the flat stretch stays flat
    const n = nums(smoothPath(pts)).slice(2);
    const seg = (i: number) => n.slice(i * 6, i * 6 + 6);
    const [, c1y, , c2y] = seg(1);
    expect(c1y).toBeCloseTo(40);
    expect(c2y).toBeCloseTo(40);
    for (let i = 0; i < 3; i++) {
      const [, a, , b] = seg(i);
      const lo = Math.min(pts[i][1], pts[i + 1][1]),
        hi = Math.max(pts[i][1], pts[i + 1][1]);
      for (const v of [a, b]) {
        expect(v).toBeGreaterThanOrEqual(lo - 1e-6);
        expect(v).toBeLessThanOrEqual(hi + 1e-6);
      }
    }
  });
  it('joins two days with a straight line, and draws nothing for none', () => {
    expect(smoothPath([[0, 1], [5, 3]])).toBe('M0.0,1.0L5.0,3.0');
    expect(smoothPath([])).toBe('');
  });
});

describe('the chart on Progress', () => {
  const src = readFileSync('src/views/progress.ts', 'utf8');
  it('says in words which day is ringed, so it is not a mystery mark', () => {
    expect(src).toContain('The ring marks your lowest average:');
    expect(src).toContain('The ring marks your best day:');
    expect(src).toContain("p.d === today() ? ' today'");
  });
  it('draws in once for each new chart, and still on a drag or a resize', () => {
    expect(src).toContain("s.classList.toggle('draw', !s.dataset.k);");
    expect(src).toMatch(/if \(s\.dataset\.k === key\) return;/);
    expect(css).toMatch(/#tchart\.draw \.tline\{stroke-dasharray:1 1;animation:tdraw 280ms/);
    expect(css).toMatch(/#tchart\.draw \.tbar\{[^}]*animation:tgrow 280ms/);
    expect(css).toMatch(/#tchart\.draw \.tpkr\{animation:tripple 300ms/);
  });
  it('fills under the weight line with its own colour, fading to nothing', () => {
    expect(src).toContain('<linearGradient id="tglowfill" x1="0" y1="0" x2="0" y2="1">');
    expect(css).toContain('.tg0{stop-color:var(--pro);stop-opacity:.24}.tg1{stop-color:var(--pro);stop-opacity:0}');
  });
});
