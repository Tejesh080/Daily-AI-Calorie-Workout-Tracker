import { describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// 28 December 2026, on an emulated Android 15 phone that draws the 3D man three times a second: it took him 20 s to give up, and until then the
// whole page hung with him. The next taps came too late.
standIn();
vi.stubGlobal('navigator', { onLine: true });
const { pace } = await import('../src/views/moveman');

/** A phone that takes `ms(px)` for each picture: how it ends, after how many seconds. */
function phone(ms: (px: number, n: number) => number, start = 2.5) {
  let px = start,
    seen: number[] = [],
    all = 0;
  for (let n = 0; n < 600 && all < 9000; n++) {
    const one = ms(px, n);
    all += one;
    seen.push(one);
    const next = pace(seen, px);
    if (next === null) continue;
    if (!next) return { px: 0, s: all / 1000 };
    if (next !== px) px = next;
    seen = [];
  }
  return { px, s: all / 1000 };
}

describe('how fast a phone has to draw the 3D man', () => {
  it('leaves a phone that keeps up alone', () => {
    expect(phone(() => 16.7).px).toBe(2.5);
    expect(phone(() => 8.3).px).toBe(2.5);
  });
  it('goes back to the pictures within 3 s on a phone that hangs', () => {
    const r = phone(() => 330);
    expect(r.px).toBe(0);
    expect(r.s).toBeLessThan(3);
    expect(phone(() => 1200).s).toBeLessThan(5);
    // Drawn in software the pictures come in bursts: some at once, then a long wait.
    const bursts = phone((_, n) => (n % 4 === 3 ? 1300 : 16));
    expect(bursts.px).toBe(0);
    expect(bursts.s).toBeLessThan(5);
  });
  it('tries fewer pixels first, and stays when that is enough', () => {
    expect(phone((px) => (px > 0.75 ? 120 : 20)).px).toBe(0.75);
    expect(phone((px) => (px > 1.7 ? 40 : 16)).px).toBeCloseTo(1.65);
  });
  it('does not mind one hiccup, or the first pictures, in which he is made ready', () => {
    expect(phone((_, n) => (n === 40 ? 150 : 16)).px).toBe(2.5);
    expect(phone((_, n) => (n < 2 ? 400 : 16)).px).toBe(2.5);
  });
});
