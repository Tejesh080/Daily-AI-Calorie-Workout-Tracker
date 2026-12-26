import { S } from './app';
import { dayKcal, dayTotals, peekDay } from './logic';
import { menu, serve, sortDishes, type MenuDish } from './menu';
import { META, microTargets, shownAmount, val, type NKey } from './nutrients';
import { SLOTS, type Slot } from './state';
import { sum, today } from './util';

// What fits today: the dishes for a meal that stay inside what is left of the day's calories. It reads the log and the
// targets and changes neither.

/** What the dishes of a meal come to on average: how much of a day that meal is, for this person. */
const usual = (s: Slot) => {
  const ds = menu().filter((d) => d.slots.includes(s));
  return ds.length ? sum(ds, (d) => d.kcal) / ds.length : 0;
};
/**
 * The calories left of a day, and how many of them one dish for this meal can have: all of them when it is the last meal,
 * else its usual share among this one and the meals after it that have no food yet, and a tenth more, because no dish is
 * exactly the average. To the ten below, so that every dish shown is inside the number on the screen.
 */
export function room(slot: Slot, date = today()): { left: number; upTo: number } {
  const left = Math.max(0, S.targets.kcal - dayKcal(date)),
    has = new Set((peekDay(date)?.e ?? []).map((e) => e.slot)),
    ahead = SLOTS.slice(SLOTS.indexOf(slot)).filter((s) => s === slot || !has.has(s)),
    all = sum(ahead, usual),
    share = ahead.length > 1 && all ? Math.min(1, (usual(slot) / all) * 1.1) : 1;
  return { left, upTo: Math.floor((left * share) / 10) * 10 };
}

/** Fewer than this is no choice. */
const ENOUGH = 5;
export interface Fits { left: number; upTo: number; list: MenuDish[]; /** Whether they also keep saturated fat and sodium within the day's limits. */ kept: boolean }
/**
 * The dishes for a meal that fit, the most protein first. Whole servings only, as long as there are enough of them; else
 * three quarters or half of one too, said in grams, but not on top of a meal that has food already: that would be a second dinner. Those that would take saturated fat or sodium past the day's limit are left out
 * while enough others fit. Never more than one serving: the app does not tell anyone to eat more.
 */
export function fitting(slot: Slot, date = today()): Fits {
  const { left, upTo } = room(slot, date),
    ds = menu().filter((d) => d.slots.includes(slot)),
    whole = ds.filter((d) => d.kcal <= upTo);
  const has = (peekDay(date)?.e ?? []).some((e) => e.slot === slot);
  const some = has || whole.length >= ENOUGH ? whole : ds.flatMap((d) => [1, 0.75, 0.5].map((n) => serve(d, n)).find((x) => x.kcal <= upTo) ?? []);
  const eaten = dayTotals(date),
    limits = S.profile ? microTargets(S.profile, S.targets).filter((m) => m.kind === 'max') : [];
  // By the numbers as Today shows them: 22.3 g of a limit of 22 g is 22 g there, and not past it.
  const past = (m: (typeof limits)[number], more: number) => shownAmount(val(eaten, m.key as NKey) + more, META[m.key as NKey].unit) > shownAmount(m.v, META[m.key as NKey].unit);
  const inside = some.filter((d) => limits.every((m) => past(m, 0) || !past(m, val(d.meal.v, m.key as NKey)))),
    kept = inside.length >= ENOUGH;
  return { left, upTo, kept, list: sortDishes(kept ? inside : some, 'protein') };
}
