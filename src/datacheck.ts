// Numbers the app holds that cannot be right: not a number, endless, negative, or a day's total that is not the sum of the
// foods its meals show. Someone who said yes to error reports sends only which kind it is, never the number, the food or
// the day. Nothing is changed and nothing is shown. A false alarm is worse than a missed one, so whatever can be right
// is left alone: an unknown nutrient (null), a short row from an old save, the last hair of a sum.
import { crashWanted, noteFault } from './crash';
import type { What } from './crash-clean';
import { byMeal } from './dish';
import { totals } from './logic';
import { SLOTS, touched, type Entry, type State } from './state';
import { today } from './util';

/** A number that is there and could be right. A hair under 0 is what is left of a sum. */
const fine = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x > -0.01;
/** The same, where nothing at all is right too. */
const mayBe = (x: unknown) => x == null || fine(x);
const rowFine = (v: unknown[]) => v.every(mayBe);

/** Whether the day's total is not the sum of its foods, or holds a food that no meal on Today shows. */
function offTotal(es: Entry[]): boolean {
  const day = totals(es),
    shown = totals(byMeal(es).flatMap((m) => (SLOTS.includes(m.slot) ? m.es : [])));
  return day.some((_, i) => {
    // Calories come first, and count in whole ones, as each row shows them (totals()).
    const sum = es.reduce((a, e) => a + (i ? (e.v[i] ?? 0) : Math.round(e.v[0] ?? 0)), 0),
      room = Math.max(0.5, Math.abs(sum) * 1e-6);
    return !(Math.abs((day[i] ?? 0) - sum) <= room && Math.abs((shown[i] ?? 0) - sum) <= room);
  });
}

/**
 * The kinds of broken number in the data, each once. It only reads. Without `only` it reads everything. With it, of the
 * days and workouts only those written to, today's and an open one; targets and weights every time.
 */
export function brokenNumbers(s: State, only?: ReadonlySet<string>): What[] {
  const found = new Set<What>();
  const check = (ok: boolean, what: What) => void (ok || found.add(what));
  const days = only ? [...only].flatMap((d) => s.days[d] ?? []) : Object.values(s.days);
  for (const day of days) {
    const foods = day.e.every((e) => rowFine(e.v) && mayBe(e.g));
    check(foods, 'food-number');
    check(mayBe(day.st) && mayBe(day.w), 'day-number');
    // A broken number has been told already, and would only make the sum broken too.
    if (foods && day.e.length) check(!offTotal(day.e), 'total');
  }
  for (const f of only ? [] : [...s.myFoods, ...s.recent, ...(s.favs ?? []).flatMap((x) => x.es)]) check(rowFine(f.v), 'food-number');
  const t = s.targets;
  check([t.kcal, t.protein, t.carbs, t.fat, t.fibre].every(fine) && mayBe(s.prefs.stepGoal) && mayBe(s.prefs.waterGoal), 'target-number');
  const kg = [...Object.values(s.weights), ...(s.profile ? [s.profile.startKg, s.profile.goalKg] : [])];
  check(kg.every((x) => fine(x) && x > 0), 'weight-number');
  // A box of a set that is empty holds ''.
  const now = today();
  for (const w of Object.values(s.lifts).filter((w) => !only || !w.done || w.date === now || only.has(w.date)))
    for (const sets of Object.values(w.ex)) check(sets.every((x) => [x.kg, x.r].every((n) => typeof n !== 'number' || fine(n))), 'weight-number');
  return [...found];
}

let waiting = false,
  all = true;
/**
 * Looks in the next idle moment, once however often it is asked before that. Only for who said yes. The first look of a
 * run reads everything, a later one what was written to since.
 */
export function lookAtNumbers(state: () => State, idle: (f: () => void) => void) {
  try {
    if (waiting || !crashWanted(state())) return;
    waiting = true;
    idle(() => {
      waiting = false;
      try {
        const only = all ? undefined : new Set(touched);
        all = false;
        touched.clear();
        for (const what of brokenNumbers(state(), only)) noteFault(what, new RangeError('value out of bounds'));
      } catch {
        /* a look that fails must do no harm */
      }
    });
  } catch {
    waiting = false;
  }
}
