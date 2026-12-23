import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRIM, level, standsAt } from '../src/views/pour';
import { POUR_MS } from '../src/motion';

// The glass of the day on the check screen of a meal (24 December 2026). The owner could not read the bar it replaces: two
// colours on a thin line, with nothing to say what they were. A glass that fills up to a line named "Target" needs no key.
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|[}\\n])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('how full the glass is', () => {
  it('goes from empty to the line of the target, in step with what was eaten', () => {
    expect([0, 500, 1000, 2000].map((x) => level(x, 2000))).toEqual([0, 0.25, 0.5, 1]);
    expect(standsAt(0)).toBe('translateY(100.0%)');
    expect(standsAt(1)).toBe('translateY(0.0%)');
  });
  it('stands clearly over the line as soon as the day is over, a little higher the further it is, and never reaches the number', () => {
    const over = [2010, 2200, 2400, 2500, 9000].map((x) => level(x, 2000));
    expect(over[0]).toBeGreaterThanOrEqual(1.06);
    expect(over).toEqual([...over].sort((a, b) => a - b));
    expect(over[4]).toBe(1 + BRIM);
    expect(BRIM).toBeLessThanOrEqual(0.16);
  });
  it('is empty with no target, and for a number that makes no sense', () => {
    expect([level(500, 0), level(-20, 2000), level(NaN, 2000)]).toEqual([0, 0, 0]);
  });
});

describe('a photo behind the glass', () => {
  it('lies under a shade dark enough for the words on it, whatever is in the photo', () => {
    // The shade stood under the photo at first, and "351" on a printed label could not be read.
    expect(rule('.ppic')).toContain('z-index:-1');
    expect(rule('.ppic')).toContain('filter:blur(7px)'); // the print of a label under the numbers made one more text of it
    const shade = /\.pour\.pic::before\{[^}]*linear-gradient\(180deg,rgba\(14,15,12,(\.\d+)\),rgba\(14,15,12,(\.\d+)\) 50%/.exec(css)!;
    const lum = (c: number[]) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const small = lum([0xe4, 0xe2, 0xd8]); // "left today" and the target
    for (const a of [+shade[1], +shade[2]]) {
      const white = lum([14, 15, 12].map((v) => v * a + 255 * (1 - a))); // a white plate behind it
      expect((small + 0.05) / (white + 0.05), String(a)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('how the liquid moves', () => {
  it('has no colour in the first pixels of a wave: Safari drew the edge of its box as a faint line over the liquid', () => {
    for (const w of ['.pwb', '.pwf', '.pln']) expect(rule(w), w).toMatch(/background:linear-gradient\([^;]*\) 0 100%\/100% calc\(100% - 2px\) no-repeat/);
  });
  it('rises and settles by moving whole layers, which costs a cheap phone nothing', () => {
    expect(rule('.plv')).toMatch(/transition:transform \d+ms/);
    for (const k of ['slosh', 'sloshback', 'drift']) {
      const frames = new RegExp(`@keyframes ${k}\\{(?:[^{}]*\\{[^{}]*\\})*\\}`).exec(css)?.[0] ?? '';
      expect(frames, k).toContain('transform');
      expect(frames, k).not.toMatch(/top|left|height|width|background|filter/);
    }
  });
  it('comes to rest where it stands, so nothing jumps when the swaying is over', () => {
    for (const k of ['slosh', 'sloshback']) expect(new RegExp(`@keyframes ${k}\\{(?:[^{}]*\\{[^{}]*\\})*\\}`).exec(css)![0], k).toMatch(/to\{transform:none\}\}$/);
    expect(css).not.toMatch(/animation:slosh[^;}]*reverse/); // played backwards it ended at its wildest
  });
  it('takes no tap and is not read out', () => {
    expect(rule('.plv')).toContain('pointer-events:none');
    expect(readFileSync('src/views/pour.ts', 'utf8')).toMatch(/<span class="plv" aria-hidden="true"/);
  });
  it('settles within the time a pour may take', () => {
    expect(POUR_MS).toBeLessThanOrEqual(1200);
  });
});
