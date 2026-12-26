import { S } from './app';
import { ateOn, dayGaps, dayTotals, peekDay, totals } from './logic';
import { META, hasGap, microTargets, shownAmount, val, type NKey } from './nutrients';
import { SLOTS, type Entry, type Slot } from './state';
import { stepGoal, stepsShown } from './steps';
import { addDays, dowOf, sum, today } from './util';

// What a person's own log says about how they eat: by day of the week, by meal, and the one thing worth changing next.
// Whole days only, so never today. Each says nothing until there is enough to say it from. No AI.

const mean = (xs: number[]) => (xs.length ? sum(xs, (x) => x) / xs.length : null);
/** The days before today with food in them, newest first. */
const eatenDays = (n: number, t = today()) => Array.from({ length: n }, (_, i) => addDays(t, -i - 1)).filter((d) => ateOn(peekDay(d)));

export interface ByWeekday {
  /** Average calories from Monday to Sunday; null for a day that was never logged. */
  avg: (number | null)[];
  /** How many calories more Saturday and Sunday have than the other days, to the nearest 10. */
  more: number;
}
/** How far back the days of the week are averaged: eight of each. */
export const WEEKS_BACK = 8;
export function byWeekday(t = today()): ByWeekday | null {
  const of: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of eatenDays(WEEKS_BACK * 7, t)) of[dowOf(d)].push(val(dayTotals(d), 'kcal'));
  const week = of.slice(0, 5).flat(),
    end = of.slice(5).flat();
  if (week.length < 7 || end.length < 3) return null;
  return { avg: of.map(mean), more: Math.round((mean(end)! - mean(week)!) / 10) * 10 };
}

export interface ByMeal {
  slot: Slot;
  /** On how many days that meal was logged, and what it came to on those. */
  days: number;
  kcal: number;
  protein: number;
}
const MEAL_DAYS = 28;
/** What each meal comes to on the days it was logged, over the last four weeks. Null before five days of food. */
export function byMeal(t = today(), back = MEAL_DAYS): ByMeal[] | null {
  const days = eatenDays(back, t);
  if (days.length < 5) return null;
  return SLOTS.flatMap((slot) => {
    const ms = days.map((d) => peekDay(d)!.e.filter((e) => e.slot === slot)).filter((es) => es.length).map(totals);
    return ms.length ? [{ slot, days: ms.length, kcal: Math.round(mean(ms.map((v) => val(v, 'kcal')))!), protein: Math.round(mean(ms.map((v) => val(v, 'protein')))!) }] : [];
  });
}

export type Focus =
  | { k: 'protein'; short: number; of: number; slot: Slot | null; g: number }
  | { k: 'satfat' | 'sodium'; over: number; of: number; food: Entry | null }
  | { k: 'fibre'; g: number; target: number }
  | { k: 'weekend'; more: number }
  | { k: 'steps'; avg: number; goal: number };
/** The food that gave the most of a nutrient on these days, when it gave a fifth or more. */
function mostFrom(days: string[], key: NKey): Entry | null {
  const by = new Map<string, { e: Entry; x: number }>();
  let all = 0;
  for (const e of days.flatMap((d) => peekDay(d)!.e)) {
    const x = val(e.v, key),
      was = by.get(e.name);
    all += x;
    by.set(e.name, { e, x: (was?.x ?? 0) + x });
  }
  const top = [...by.values()].sort((a, b) => b.x - a.x)[0];
  return top && top.x >= all / 5 ? top.e : null;
}
/**
 * The one thing worth changing after the last 7 full days, the most useful first: enough protein, then what is over a
 * limit, fibre, the weekend, steps. Null with fewer than four days of food, or when nothing stands out.
 */
export function weekFocus(t = today()): Focus | null {
  const days = eatenDays(7, t),
    T = S.targets;
  if (days.length < 4 || !S.profile) return null;
  const day = days.map((d) => ({ d, v: dayTotals(d), gaps: dayGaps(d) }));
  const half = Math.max(3, Math.ceil(days.length / 2));
  // As in the check-in: a day has enough from 90% of the target.
  const short = day.filter((x) => val(x.v, 'protein') < T.protein * 0.9 - 1e-9).length;
  if (short >= half) {
    const main = (byMeal(t, 7) ?? []).filter((m) => m.slot !== 's' && m.days >= 2).sort((a, b) => a.protein - b.protein),
      least = main.length > 1 ? main[0] : undefined; // with one meal a day there is none to compare it with
    return { k: 'protein', short, of: days.length, slot: least?.slot ?? null, g: least?.protein ?? 0 };
  }
  const limits = microTargets(S.profile, T);
  for (const k of ['satfat', 'sodium'] as const) {
    const max = limits.find((m) => m.key === k)!.v,
      unit = META[k].unit,
      over = day.filter((x) => shownAmount(val(x.v, k), unit) > shownAmount(max, unit)).map((x) => x.d); // by the numbers shown, as Today does
    if (over.length >= half) return { k, over: over.length, of: days.length, food: mostFrom(over, k) };
  }
  // Only from days whose foods all say how much fibre they have.
  const fibre = day.filter((x) => !hasGap(x.gaps, 'fibre')).map((x) => val(x.v, 'fibre'));
  if (fibre.length >= 4 && mean(fibre)! < T.fibre * 0.6) return { k: 'fibre', g: Math.round(mean(fibre)!), target: Math.round(T.fibre) };
  const w = byWeekday(t);
  if (w && w.more >= 300) return { k: 'weekend', more: w.more };
  const goal = stepGoal(S.prefs),
    steps = Array.from({ length: 7 }, (_, i) => stepsShown(peekDay(addDays(t, -i - 1)), goal)).filter((x): x is number => !!x);
  if (steps.length >= 4 && mean(steps)! < goal * 0.6) return { k: 'steps', avg: Math.round(mean(steps)! / 100) * 100, goal };
  return null;
}
