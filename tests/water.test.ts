import { describe, expect, it } from 'vitest';
import { WATER_GOAL, addWater, parseMl, parseWaterGoal, waterGoal, waterOf, waterWeek } from '../src/water';
import type { DayLog } from '../src/state';

describe('the water goal', () => {
  it('is 2,000 ml unless the person sets their own, kept between 500 and 6,000 ml', () => {
    expect(WATER_GOAL).toBe(2000);
    expect(waterGoal({})).toBe(2000);
    expect(waterGoal({ waterGoal: 3000 })).toBe(3000);
    expect(waterGoal({ waterGoal: 100 })).toBe(500);
    expect(waterGoal({ waterGoal: 90000 })).toBe(6000);
    expect(waterGoal({ waterGoal: Number.NaN })).toBe(2000);
  });
});

describe("a day's water", () => {
  it('is what was logged, or 0, and ignores anything a restored backup got wrong', () => {
    expect(waterOf(undefined)).toBe(0);
    expect(waterOf({ e: [], w: 750 })).toBe(750);
    expect(waterOf({ e: [], w: -5 } as DayLog)).toBe(0);
    expect(waterOf({ e: [], w: 'lots' } as unknown as DayLog)).toBe(0);
    expect(waterOf({ e: [], w: 99999 } as DayLog)).toBe(10000);
  });

  it('goes up a glass at a time, back down to 0 and no lower, and is removed at 0', () => {
    const L: DayLog = { e: [] };
    expect(addWater(L, 250)).toBe(250);
    expect(addWater(L, 500)).toBe(750);
    expect(addWater(L, -250)).toBe(500);
    expect(addWater(L, -900)).toBe(0);
    expect('w' in L).toBe(false); // an empty day stays empty, so it does not sync as a change
    expect(addWater(L, 20000)).toBe(10000);
  });
});

describe('a typed amount', () => {
  it('is whole millilitres, and litres are understood', () => {
    expect(parseMl('300')).toBe(300);
    expect(parseMl('1,500')).toBe(1500);
    expect(parseMl('1.5 l')).toBe(1500);
    expect(parseMl('0.5L')).toBe(500);
    expect(parseMl('330 ml')).toBe(330);
    expect(parseMl('')).toBeNull();
    expect(parseMl('a glass')).toBeNull();
    expect(parseMl('0')).toBeNull();
    expect(parseMl('20000')).toBeNull();
  });
  // Found on 22 December 2026: "0,5 l" logged 5 litres, and "1.5" from the number pad, which has no letters, 2 ml.
  it('takes a decimal comma, and a bare number under 10 as litres', () => {
    expect(parseMl('0,5 l')).toBe(500);
    expect(parseMl('1,5 l')).toBe(1500);
    expect(parseMl('1.5')).toBe(1500);
    expect(parseMl('0,75')).toBe(750);
    expect(parseMl('2')).toBe(2000);
    expect(parseMl('2 ml')).toBe(2);
    expect(parseMl('250')).toBe(250);
    expect(parseWaterGoal('2,5 l')).toBe(2500);
    expect(parseWaterGoal('2.5')).toBe(2500);
  });
});

describe('the last week', () => {
  it('lists the seven days ending on a day, oldest first, with whether the goal was reached', () => {
    const days: Record<string, DayLog> = { '2026-11-28': { e: [], w: 2000 }, '2026-11-27': { e: [], w: 500 } };
    const w = waterWeek('2026-11-28', days, 2000);
    expect(w).toHaveLength(7);
    expect(w[0].date).toBe('2026-11-22');
    expect(w[6]).toEqual({ date: '2026-11-28', ml: 2000, done: true });
    expect(w[5]).toEqual({ date: '2026-11-27', ml: 500, done: false });
  });
});
