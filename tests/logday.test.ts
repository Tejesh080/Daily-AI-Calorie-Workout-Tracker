import { describe, expect, it } from 'vitest';
import { dayChoice, movedLabel, nutrientChips, pickedDay, whereLabel } from '../src/foodlog';
import { I, NKEYS, type NVec } from '../src/nutrients';

const T = '2026-11-26'; // a Thursday

describe('picking the day inside the log sheet', () => {
  it('knows which day chip is on', () => {
    expect(dayChoice('2026-11-26', T)).toBe('today');
    expect(dayChoice('2026-11-25', T)).toBe('yesterday');
    expect(dayChoice('2026-11-20', T)).toBe('other');
  });

  it('accepts a picked day from the last year and nothing else', () => {
    expect(pickedDay('2026-11-20', T)).toBe('2026-11-20');
    expect(pickedDay('2026-11-26', T)).toBe('2026-11-26');
    expect(pickedDay('2025-11-25', T)).toBe('2025-11-25'); // 366 days back, the same limit as editing
    expect(pickedDay('2025-11-24', T)).toBeNull(); // older than that
    expect(pickedDay('2026-11-27', T)).toBeNull(); // tomorrow
    expect(pickedDay('', T)).toBeNull(); // the picker was cleared
    expect(pickedDay('26/11/2026', T)).toBeNull();
  });
});

describe('saying where a food went', () => {
  it('names the meal alone for today', () => {
    expect(whereLabel('l', '2026-11-26', T)).toBe('lunch');
  });
  it("says yesterday's meal for yesterday", () => {
    expect(whereLabel('d', '2026-11-25', T)).toBe("yesterday's dinner");
  });
  it('names the day for anything older', () => {
    expect(whereLabel('b', '2026-11-23', T)).toBe('breakfast on Mon 23 Nov');
  });
  it("says today's meal for a food or meal moved to today from another day", () => {
    expect(movedLabel('b', T, '2026-11-25', T)).toBe("today's breakfast");
    expect(movedLabel('l', T, T, T)).toBe('lunch');
    expect(movedLabel('b', '2026-11-25', T, T)).toBe("yesterday's breakfast");
    expect(movedLabel('d', '2026-11-23', '2026-11-25', T)).toBe('dinner on Mon 23 Nov');
  });
});

describe('the nutrient chips on a logged food', () => {
  const v = (set: Partial<Record<(typeof NKEYS)[number], number | null>>): NVec => {
    const out: NVec = NKEYS.map(() => 0);
    for (const [k, x] of Object.entries(set)) out[I[k as (typeof NKEYS)[number]]] = x as number | null;
    return out;
  };

  it('shows fibre, sugar, saturated fat and sodium in plain words', () => {
    expect(nutrientChips(v({ fibre: 13.52, sugar: 7.2, satfat: 15.94, sodium: 2411.4 }))).toEqual([
      { k: 'fi', text: '14 g fibre' },
      { k: 'su', text: '7.2 g sugar' },
      { k: 'sf', text: '16 g sat fat' },
      { k: 'na', text: '2,411 mg sodium' },
    ]);
  });

  it('leaves out a nutrient the food has no data for, instead of showing a false zero', () => {
    const chips = nutrientChips(v({ fibre: null, sugar: 0, satfat: null, sodium: 9 }));
    expect(chips.map((c) => c.k)).toEqual(['su', 'na']);
    expect(chips[0].text).toBe('0 g sugar');
  });
});

describe('a nutrient over time, for the chart on the detail pages', () => {
  const day = (kcal: number, protein: number, fibre: number | null) => {
    const v: NVec = NKEYS.map(() => 0);
    v[I.kcal] = kcal;
    v[I.protein] = protein;
    v[I.fibre] = fibre;
    return { e: [{ id: 'x' + kcal, slot: 'l' as const, name: 'x', fid: null, g: null, v, t: 0 }] };
  };

  it('gives one point a day for a week, empty days as gaps, and the average of the days with food', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const days = { '2026-11-26': day(2000, 150, 20), '2026-11-24': day(1800, 110, 30), '2026-11-19': day(9999, 999, 99) };
    const s = nutrientSeries('protein', 7, T, days);
    expect(s.pts.map((p) => p.d)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    expect(s.pts.map((p) => p.v)).toEqual([null, null, null, null, 110, null, 150]);
    expect(s.avg).toBe(130);
    expect(s.logged).toBe(2);
  });

  it('leaves today out of the average while it is today, but still draws it', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const days = { '2026-11-26': day(2000, 150, 20), '2026-11-24': day(1800, 110, 30) };
    const s = nutrientSeries('protein', 7, T, days, T);
    expect(s.pts[6].v).toBe(150);
    expect(s.avg).toBe(110);
    expect(s.logged).toBe(1);
    expect(s.total).toBe(6);
    expect(nutrientSeries('protein', 7, T, days, '2026-11-27').avg).toBe(130);
  });

  it('gives thirty points for a month', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const s = nutrientSeries('kcal', 30, T, { '2026-11-26': day(2000, 150, 20) });
    expect(s.pts).toHaveLength(30);
    expect(s.pts[0].d).toBe('2026-10-28');
    expect(s.pts[29].v).toBe(2000);
  });

  it('groups three months into thirteen weeks, each the average of its days with food', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const days = { '2026-11-26': day(2000, 150, 20), '2026-11-22': day(1000, 50, 10), '2026-11-19': day(3000, 90, 5) };
    const s = nutrientSeries('kcal', 90, T, days);
    expect(s.pts).toHaveLength(13);
    expect(s.pts[12]).toEqual({ d: '2026-11-20', v: 1500 }); // the week ending today: 22 and 26 Nov
    expect(s.pts[11]).toEqual({ d: '2026-11-13', v: 3000 });
    expect(s.pts[0].v).toBeNull();
    expect(s.avg).toBe(2000); // across all three days with food, not across weeks
  });

  it('leaves out a day whose foods have no data for the nutrient, instead of counting it as zero', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const s = nutrientSeries('fibre', 7, T, { '2026-11-26': day(2000, 150, null), '2026-11-25': day(1800, 120, 24) });
    expect(s.pts.slice(-2).map((p) => p.v)).toEqual([24, null]);
    expect(s.avg).toBe(24);
  });

  it('has no average when nothing was logged', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    expect(nutrientSeries('protein', 7, T, {}).avg).toBeNull();
  });

  it('says how many days the period covers, so "logged" can never be more than it', async () => {
    const { nutrientSeries } = await import('../src/foodlog');
    const { addDays } = await import('../src/util');
    const every: Record<string, ReturnType<typeof day>> = {};
    for (let i = 0; i < 120; i++) every[addDays(T, -i)] = day(2000, 150, 20);
    for (const range of [7, 30, 90] as const) {
      const s = nutrientSeries('kcal', range, T, every);
      expect(s.logged).toBe(s.total);
    }
    expect(nutrientSeries('kcal', 7, T, every).total).toBe(7);
    expect(nutrientSeries('kcal', 30, T, every).total).toBe(30);
    expect(nutrientSeries('kcal', 90, T, every).total).toBe(91); // thirteen whole weeks
  });
});

describe('saying which day something is for', () => {
  it('says nothing for today, and names any other day', async () => {
    const { forDayLabel } = await import('../src/foodlog');
    expect(forDayLabel('2026-11-26', T)).toBe('');
    expect(forDayLabel('2026-11-25', T)).toBe('For yesterday');
    expect(forDayLabel('2026-11-23', T)).toBe('For Mon 23 Nov');
  });
});

describe('the amount typed for a food', () => {
  it('is nothing when the box is empty, zero or not a number, so the old amount is never logged by mistake', async () => {
    const { typedGrams } = await import('../src/foodlog');
    expect(typedGrams('250')).toBe(250);
    expect(typedGrams('12.5')).toBe(12.5);
    expect(typedGrams('12,5')).toBe(12.5);
    expect(typedGrams('')).toBe(0);
    expect(typedGrams('0')).toBe(0);
    expect(typedGrams('-40')).toBe(0);
    expect(typedGrams('abc')).toBe(0);
  });
});
