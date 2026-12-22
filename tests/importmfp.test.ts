import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { applyImport, dropImport, keepable, newIn, readImport, type ImportResult } from '../src/importcsv';
import { dayTotals, prune } from '../src/logic';
import { defaultState } from '../src/state';
import { addDays } from '../src/util';

// Importing meals from MyFitnessPal. Found on 22 December 2026: of two years of meals the app said it had imported all
// 730, and dropped 330 at the next start; three meals named in Hindi came in as one; and a meal moved to another day
// was added again by the same file.
const HEAD = 'Date,Meal,Calories,Fat (g),Protein (g)';
const row = (d: string, meal: string, kcal = 700) => `${d},${meal},${kcal},10,30`;
const file = (...rows: string[]) => readImport([HEAD, ...rows].join('\n'))!;
const T = '2026-12-22';
/** What Settings does with a file (importFile()). */
const bring = (all: ImportResult) => {
  const { r, old } = keepable(S, all, T);
  const fresh = newIn(S, r);
  return { ...applyImport(S, r), old, fresh };
};
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] });
  setState(defaultState());
});
afterEach(() => vi.useRealTimers());

describe('a MyFitnessPal file', () => {
  it('keeps every meal of a day whatever alphabet its name is in', () => {
    const names = ['नाश्ता', 'दोपहर का खाना', 'रात का खाना', 'Обед 1', 'Ужин 1', '1'];
    expect(bring(file(...names.map((n) => row('2026-12-20', n))))).toMatchObject({ added: 6, skipped: 0, old: 0 });
    expect(dayTotals('2026-12-20')[0]).toBe(4200);
  });
  it('gives a meal the same id every time, and the one it had before for a name in Latin letters', () => {
    const ids = (r: ReturnType<typeof file>) => r.entries.map(({ e }) => e.id);
    const f = () => file(row('2026-12-20', 'नाश्ता'), row('2026-12-20', 'Morning Snack'), row('2026-12-20', 'Frühstück'), row('2026-12-20', '1'));
    expect(ids(f())).toEqual(ids(f()));
    expect(ids(f()).slice(1)).toEqual(['mfp-2026-12-20-morning-snack', 'mfp-2026-12-20-fr-hst-ck', 'mfp-2026-12-20-1']);
  });
  it('leaves out what the app would drop at its next start, and counts it', () => {
    const days = Array.from({ length: 730 }, (_, i) => addDays(T, -i));
    expect(bring(file(...days.map((d) => row(d, 'Dinner'))))).toMatchObject({ added: 401, skipped: 0, old: 329 });
    prune(T);
    expect(Object.keys(S.days)).toHaveLength(401);
  });
  it('keeps an old log when it is all there is', () => {
    expect(bring(file(...Array.from({ length: 30 }, (_, i) => row(addDays('2024-06-30', -i), 'Dinner'))))).toMatchObject({ added: 30, skipped: 0, old: 0 });
    prune(T);
    expect(Object.keys(S.days)).toHaveLength(30);
  });
  it('does not add a meal again that was moved to another day', () => {
    const f = () => file(row('2026-12-20', 'Dinner'));
    bring(f());
    const e = S.days['2026-12-20'].e.pop()!;
    (S.days['2026-12-19'] ??= { e: [] }).e.push(e);
    const again = bring(f());
    expect(again).toMatchObject({ added: 0, skipped: 1, old: 0 });
    expect(again.fresh.entries).toEqual([]);
  });
  it('Undo takes back exactly what was added, and leaves meals from an earlier import', () => {
    bring(file(row('2026-12-20', 'Dinner')));
    const was = structuredClone(S.days);
    dropImport(S, bring(file(row('2026-12-20', 'Dinner'), row('2026-12-20', 'Lunch'), row('2026-12-18', 'Lunch'))).fresh);
    expect(S.days).toEqual(was);
  });
});
