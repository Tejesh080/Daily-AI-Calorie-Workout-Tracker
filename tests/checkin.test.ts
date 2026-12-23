import { describe, expect, it } from 'vitest';
import { retarget, setTargets, weekCheckIn, type CheckInInput } from '../src/checkin';
import type { State } from '../src/state';
import type { WEntry } from '../src/trend';
import { addDays } from '../src/util';

const END = '2026-11-30'; // a Monday: the week checked is 23 to 29 November
const T = { kcal: 2200, protein: 180, carbs: 200, fat: 61, fibre: 30 };

/** Weigh-ins every day for `n` days up to the day before END, moving `perWeek` kg a week. */
const weights = (n: number, start: number, perWeek: number): WEntry[] =>
  Array.from({ length: n }, (_, i) => [addDays(END, -n + i), +(start + (perWeek / 7) * i).toFixed(2)] as WEntry);

const input = (o: Partial<CheckInInput> = {}): CheckInInput => ({
  end: END,
  T,
  sex: 'm',
  eaten: () => ({ kcal: 2150, protein: 175, n: 3 }),
  es: weights(35, 100, -0.5),
  workouts: ['2026-11-23', '2026-11-25', '2026-11-27'],
  planned: 4,
  ...o,
});

describe('weekly check-in numbers', () => {
  it('covers the 7 days to yesterday and averages calories over logged days only', () => {
    const c = weekCheckIn(input({ eaten: (d) => (d === '2026-11-24' || d === '2026-11-30' ? { kcal: 0, protein: 0, n: 0 } : { kcal: d === '2026-11-23' ? 2800 : 2000, protein: 150, n: 2 }) }));
    expect(c.from).toBe('2026-11-23');
    expect(c.to).toBe('2026-11-29');
    expect(c.logged).toBe(6);
    expect(c.avgKcal).toBe(Math.round((2800 + 2000 * 5) / 6));
  });
  it('counts protein days at 90 percent of target or more', () => {
    const c = weekCheckIn(input({ eaten: (d) => ({ kcal: 2000, protein: d < '2026-11-27' ? 162 : 161, n: 1 }) }));
    expect(c.proteinDays).toBe(4);
  });
  it('counts workouts inside the week against planned gym days', () => {
    const c = weekCheckIn(input({ workouts: ['2026-11-22', '2026-11-23', '2026-11-29', '2026-11-30'] }));
    expect([c.workouts, c.planned]).toEqual([2, 4]);
  });
  it('compares the 7-day weight average with the week before', () => {
    const c = weekCheckIn(input());
    expect(c.wNow).not.toBeNull();
    expect(c.wChange!).toBeCloseTo(-0.5, 1);
  });
  it('has no weight change without weigh-ins in both weeks', () => {
    const c = weekCheckIn(input({ es: weights(5, 100, -0.5) }));
    expect(c.wChange).toBeNull();
  });
});

describe('weekly check-in advice', () => {
  it('asks for more logging first when fewer than 4 days were logged', () => {
    const c = weekCheckIn(input({ eaten: (d) => (d < '2026-11-26' ? { kcal: 2000, protein: 170, n: 1 } : { kcal: 0, protein: 0, n: 0 }) }));
    expect(c.advice).toEqual({ k: 'log' });
  });
  it('points out eating well over target before suggesting any change', () => {
    const c = weekCheckIn(input({ eaten: () => ({ kcal: 2500, protein: 170, n: 2 }), es: weights(35, 100, 0) }));
    expect(c.advice).toEqual({ k: 'over', by: 300 });
  });
  it('suggests 150 kcal less when the average has stalled for 3 weeks', () => {
    const c = weekCheckIn(input({ es: weights(35, 100, 0) }));
    expect(c.advice).toEqual({ k: 'lower', to: 2050 });
  });
  it('never suggests going under the calorie floor', () => {
    const at = (kcal: number) => () => ({ kcal, protein: 170, n: 2 });
    expect(weekCheckIn(input({ es: weights(35, 100, 0), T: { ...T, kcal: 1600 }, eaten: at(1600) })).advice).toEqual({ k: 'lower', to: 1500 });
    expect(weekCheckIn(input({ es: weights(35, 100, 0), T: { ...T, kcal: 1500 }, eaten: at(1500) })).advice).toEqual({ k: 'floor' });
    expect(weekCheckIn(input({ es: weights(35, 100, 0), T: { ...T, kcal: 1250 }, sex: 'f', eaten: at(1250) })).advice).toEqual({ k: 'lower', to: 1200 });
  });
  it('suggests 150 kcal more when losing faster than 1.2 kg a week', () => {
    const c = weekCheckIn(input({ es: weights(35, 100, -1.5) }));
    expect(c.advice).toEqual({ k: 'raise', to: 2350 });
  });
  it('waits two weeks after a change before suggesting another', () => {
    expect(weekCheckIn(input({ es: weights(35, 100, 0), adjusted: '2026-11-20' })).advice).toEqual({ k: 'wait', until: '2026-12-04' });
    expect(weekCheckIn(input({ es: weights(35, 100, 0), adjusted: '2026-11-16' })).advice).toEqual({ k: 'lower', to: 2050 });
  });
  it('says on track otherwise', () => {
    expect(weekCheckIn(input()).advice).toEqual({ k: 'ok' });
  });
});

// Advice that was wrong, found on 22 December 2026.
describe('weekly check-in advice that has to be right', () => {
  it('never tells someone at their goal weight to eat less', () => {
    const c = weekCheckIn(input({ es: weights(35, 75, 0), goalKg: 75 }));
    expect(c.advice).toEqual({ k: 'ok', goal: true });
    expect(weekCheckIn(input({ es: weights(35, 75.04, 0), goalKg: 75 })).advice).toEqual({ k: 'ok', goal: true }); // 75.0 on screen
    expect(weekCheckIn(input({ es: weights(35, 76, 0), goalKg: 75 })).advice).toEqual({ k: 'lower', to: 2050 });
    expect(weekCheckIn(input({ es: weights(35, 80, -1.5), goalKg: 75 })).advice).toEqual({ k: 'raise', to: 2350 });
  });
  it('gives no advice about the target from weigh-ins that ended before the week checked', () => {
    // Flat for five weeks, and no weigh-in since: every two weeks the target was cut again, down to the floor.
    const old = (perWeek: number) => weights(35, 100, perWeek).map(([d, kg]) => [addDays(d, -30), kg] as WEntry);
    expect(weekCheckIn(input({ es: old(0) })).advice).toEqual({ k: 'ok' });
    expect(weekCheckIn(input({ es: old(-1.5) })).advice).toEqual({ k: 'ok' });
  });
  it('knows a gain from no change', () => {
    expect(weekCheckIn(input({ es: weights(35, 80, 1) })).advice).toEqual({ k: 'lower', to: 2050, up: true });
    expect(weekCheckIn(input({ es: weights(35, 80, 1), T: { ...T, kcal: 1500 }, eaten: () => ({ kcal: 1500, protein: 170, n: 2 }) })).advice).toEqual({ k: 'floor', up: true });
    expect(weekCheckIn(input({ es: weights(35, 80, 0.05) })).advice).toEqual({ k: 'lower', to: 2050 });
  });
  // Two weigh-ins three weeks apart were enough to be told to eat less, while eating more took four.
  it('does not ask anyone to eat less from two or three weigh-ins', () => {
    const on = (...days: number[]) => weekCheckIn(input({ es: days.map((d) => [addDays(END, -d), 100] as WEntry) })).advice;
    expect(on(22, 1)).toEqual({ k: 'few' });
    expect(on(22, 8, 1)).toEqual({ k: 'few' });
    expect(on(22, 15, 8, 1)).toEqual({ k: 'lower', to: 2050 }); // once a week is enough
  });
  it('does not judge last week by a target set since', () => {
    const c = (adjusted: string) => weekCheckIn(input({ T: { ...T, kcal: 1850 }, eaten: () => ({ kcal: 2100, protein: 170, n: 2 }), es: weights(35, 100, 0), adjusted })).advice;
    expect(c(END)).toEqual({ k: 'wait', until: addDays(END, 14) });
    expect(c(addDays(END, -6))).toEqual({ k: 'wait', until: addDays(END, 8) });
    expect(c(addDays(END, -7))).toEqual({ k: 'over', by: 250 }); // all 7 days were eaten to the new one
  });
  it('does not call very little food on track, nor ask for less of it', () => {
    const c = (kcal: number, o: Partial<CheckInInput> = {}) => weekCheckIn(input({ eaten: () => ({ kcal, protein: 90, n: 2 }), T: { ...T, kcal: 2000 }, ...o })).advice;
    expect(c(900)).toEqual({ k: 'under' });
    expect(c(900, { es: weights(35, 100, 0) })).toEqual({ k: 'under' });
    expect(c(900, { es: weights(35, 100, -1.5) })).toEqual({ k: 'under' });
    expect(c(1500)).toEqual({ k: 'ok' });
    expect(c(1450, { T: { ...T, kcal: 1500 } })).toEqual({ k: 'ok' }); // near a low target is fine
    expect(c(1190, { T: { ...T, kcal: 1500 } })).toEqual({ k: 'under' });
    expect(c(1100, { sex: 'f', T: { ...T, kcal: 1300 } })).toEqual({ k: 'ok' });
    expect(c(1000, { sex: 'f', T: { ...T, kcal: 1300 } })).toEqual({ k: 'under' });
  });
});

describe('changing the target', () => {
  const state = () => ({ targets: { ...T }, prefs: {} as Record<string, unknown> }) as never as State;
  it('is dated by whoever changes it, so the check-in waits and the week before is not judged by it', () => {
    const s = state();
    setTargets(s, { ...T, kcal: 1900 }, END);
    expect([s.targets.kcal, s.prefs.adjusted]).toEqual([1900, END]);
  });
  it('is not a change when only the grams move, or the calories by a few', () => {
    const s = state();
    setTargets(s, { ...T, protein: 150 }, END);
    setTargets(s, { ...T, kcal: 2170 }, END);
    expect([s.targets.kcal, s.prefs.adjusted]).toEqual([2170, undefined]);
  });
});

describe('retarget', () => {
  it('keeps protein and fibre, sets fat to a quarter of energy and fills the rest with carbs', () => {
    expect(retarget(T, 2050)).toEqual({ kcal: 2050, protein: 180, fat: 57, carbs: 204, fibre: 30, custom: true });
  });
  it('never returns negative carbs', () => {
    expect(retarget({ ...T, protein: 400 }, 1500).carbs).toBe(0);
  });
});

describe('saved state', () => {
  it('loads old saves without a check-in date and keeps one when present', async () => {
    const { migrate } = await import('../src/state');
    const base = { days: {}, weights: {}, targets: {} };
    expect(migrate({ ...base, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' } }).prefs.adjusted).toBeUndefined();
    expect(migrate({ ...base, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR', adjusted: '2026-11-20' } }).prefs.adjusted).toBe('2026-11-20');
  });
});
