import { addDays } from '../src/util';
import { describe, expect, it } from 'vitest';
import { axisLeft, axisNum, axisRoom, niceStep, trendSeries, trendSummary } from '../src/trend';

const W = { '2026-11-20': 100, '2026-11-22': 99.6, '2026-11-26': 99.0 };
const eaten = (d: string) => (d === '2026-11-25' ? { kcal: 2100, protein: 150 } : d === '2026-11-26' ? { kcal: 1900, protein: 130 } : { kcal: 0, protein: 0 });

describe('Trends series', () => {
  it('lists the last n days ending today, oldest first', () => {
    const s = trendSeries('k', 7, '2026-11-26', W, eaten);
    expect(s.map((p) => p.d)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
  });
  it('leaves days with nothing eaten empty instead of zero', () => {
    const s = trendSeries('k', 3, '2026-11-26', W, eaten);
    expect(s.map((p) => p.v)).toEqual([null, 2100, 1900]);
    expect(trendSeries('p', 3, '2026-11-26', W, eaten).map((p) => p.v)).toEqual([null, 150, 130]);
  });
  it('gives weigh-ins and the 7-day average for weight', () => {
    const s = trendSeries('w', 7, '2026-11-26', W, eaten);
    expect(s[0]).toEqual({ d: '2026-11-20', v: 100, a: 100 });
    expect(s[1]).toEqual({ d: '2026-11-21', v: null, a: 100 });
    expect(s[6].v).toBe(99);
    expect(s[6].a).toBeCloseTo((100 + 99.6 + 99) / 3, 5);
    // after the last weigh-in there is nothing new to average: the line stops there instead of drifting on
    expect(trendSeries('w', 7, '2026-11-28', W, eaten).map((p) => p.a != null)).toEqual([true, true, true, true, true, false, false]);
  });
  it('summarises weight as the latest average and the change, and food as the logged-day average', () => {
    const w = trendSummary('w', trendSeries('w', 7, '2026-11-26', W, eaten));
    expect(w.now).toBeCloseTo(99.533, 2);
    expect(w.change).toBeCloseTo(-0.467, 2);
    expect(w.days).toBe(3);
    expect(trendSummary('k', trendSeries('k', 7, '2026-11-26', W, eaten), '2026-11-27')).toEqual({ now: 2000, change: null, days: 2 });
    // today's day is still in progress: a range ending today leaves it out of the average
    expect(trendSummary('k', trendSeries('k', 7, '2026-11-26', W, eaten), '2026-11-26')).toEqual({ now: 2100, change: null, days: 1 });
    expect(trendSummary('w', trendSeries('w', 7, '2026-11-26', W, eaten), '2026-11-26').days).toBe(3);
    expect(trendSummary('k', trendSeries('k', 7, '2026-11-26', {}, () => ({ kcal: 0, protein: 0 })))).toEqual({ now: null, change: null, days: 0 });
  });
});

describe('chart axis', () => {
  it('uses round steps', async () => {
    expect([0.3, 0.6, 1.2, 4, 700, 1063, 3000].map(niceStep)).toEqual([0.5, 1, 2, 5, 1000, 2000, 5000]);
  });
  it('never uses a step under 1 that needs two decimals', () => {
    expect(niceStep(0.2333)).toBe(0.5);
    expect(niceStep(0.15)).toBe(0.2);
  });
  it('makes the left margin wide enough for the labels at any text size', () => {
    expect(axisLeft(['0', '1,000', '2,000', '3,000'], 1.5)).toBeGreaterThanOrEqual(46);
    expect(axisLeft(['84', '86'], 1)).toBeLessThanOrEqual(36);
    expect(axisLeft([], 1)).toBe(30);
    // The chart stands 8 px outside the text of its card and a label 6 px from it, and "3,000" is 35 px wide: it hung out at the left.
    expect(axisLeft(['0', '1,000', '2,000', '3,000'], 1)).toBeGreaterThanOrEqual(8 + 35 + 6);
    expect(axisLeft(['5,000', '10,000'], 1)).toBeGreaterThanOrEqual(8 + 41 + 6);
  });
  it('leaves the highest number whole and the dates clear of the lowest one at any text size', () => {
    // At twice the text size the top of "3,000" was cut off, and "0" stood in one line with "24 Nov".
    for (const ts of [1, 1.3, 1.5, 2]) {
      const { top, bottom, drop } = axisRoom(ts),
        digit = 8.8 * ts; // how high a figure is
      expect(top + drop - digit, `top at ${ts}`).toBeGreaterThanOrEqual(0);
      expect(drop, `middle at ${ts}`).toBeCloseTo(digit / 2, 0); // the number stands on both sides of its line alike
      expect(bottom - 5 - digit, `dates at ${ts}`).toBeGreaterThanOrEqual(7);
    }
    expect(axisRoom(1)).toEqual({ top: 12, bottom: 22, drop: 4.4 });
  });
  it('says where the weight change starts', () => {
    const W2: Record<string, number> = {};
    for (let i = 55; i < 90; i++) W2[addDays('2026-09-01', i)] = 100 - i * 0.05;
    const pts = trendSeries('w', 90, addDays('2026-09-01', 89), W2, eaten);
    expect(trendSummary('w', pts).from).toBe(pts[55].d);
  });
});

describe('steps and water on the Trends chart', () => {
  const day = (d: string) => ({ kcal: 0, protein: 0, steps: d === '2026-11-25' ? 8000 : d === '2026-11-26' ? 0 : null, water: d === '2026-11-24' ? 1500 : 0 });
  it('shows each day\'s step count, and days without a count as empty', () => {
    expect(trendSeries('s', 3, '2026-11-26', {}, day).map((p) => p.v)).toEqual([null, 8000, null]);
  });
  it('shows water in ml, and days with none as empty', () => {
    expect(trendSeries('h', 3, '2026-11-26', {}, day).map((p) => p.v)).toEqual([1500, null, null]);
  });
  it('averages steps and water over the days that have them', () => {
    expect(trendSummary('s', trendSeries('s', 3, '2026-11-26', {}, day))).toEqual({ now: 8000, change: null, days: 1 });
    expect(trendSummary('h', trendSeries('h', 3, '2026-11-26', {}, day))).toEqual({ now: 1500, change: null, days: 1 });
  });
});

describe('chart axis labels', () => {
  it('keeps a decimal for small steps, commas below 10,000 and k above', () => {
    expect(axisNum(99.5, 0.5, 101)).toBe('99.5');
    expect(axisNum(2000, 1000, 3000)).toBe('2,000');
    expect(axisNum(15000, 5000, 15000)).toBe('15k');
    expect(axisNum(0, 5000, 15000)).toBe('0');
    expect(axisNum(7500, 2500, 12500)).toBe('7.5k');
    // 80, 83, 85, 88 and 90 stood beside lines at 80, 82.5, 85, 87.5 and 90
    expect([80, 82.5, 85, 87.5, 90].map((v) => axisNum(v, 2.5, 90))).toEqual(['80.0', '82.5', '85.0', '87.5', '90.0']);
  });
});
