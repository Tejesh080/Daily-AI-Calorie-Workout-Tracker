import { addDays } from '../src/util';
import { describe, expect, it } from 'vitest';
import { trendSeries, trendSummary } from '../src/trend';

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

describe('the words over the chart', () => {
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
