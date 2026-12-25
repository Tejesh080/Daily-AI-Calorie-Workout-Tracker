import { S } from './app';
import { loggedDishes, menuDish, plannedByDate, type MenuDish } from './menu';
import { SLOTS, type Entry, type Slot } from './state';
import { addDays, sum, today } from './util';

// The meal plan someone chose to follow (`S.mealplan` in src/state.ts), and only that: until they start one there is none.
// It says what they mean to eat. What they ate is the food log, and nothing here ever writes to it or to the targets
// (tests/mealplan.test.ts).

/** Whether there is a plan and it is not paused. */
export const following = () => !!S.mealplan && !S.mealplan.off;

/** Starts a plan: the app's dish for every meal of every day, or one that is empty (`own`) and gets its dishes one by one. */
export function startPlan(own: boolean, from = today()) {
  S.mealplan = own ? { from, own: true } : { from };
}
/** Pauses the plan. It stays as it is, and plans nothing meanwhile. */
export function pausePlan(day = today()) {
  if (S.mealplan) S.mealplan.off = day;
}
/** Goes on with a paused plan from today: nothing was planned for the days of the pause. */
export function resumePlan(day = today()) {
  const p = S.mealplan;
  if (!p?.off) return;
  if (p.off < day) p.from = day;
  delete p.off;
}
/** Whether the app's dishes fill the meals the person leaves open. What they chose themselves stays either way. */
export function fillPlan(on: boolean) {
  if (!S.mealplan) return;
  if (on) delete S.mealplan.own;
  else S.mealplan.own = true;
}
/** Ends the plan for good, with every change made to it. */
export function stopPlan() {
  delete S.mealplan;
}

/** The plan's first day. Never one still to come: after a flight west, or with a clock that was wrong, today would be empty. */
export const planStart = () => (S.mealplan && S.mealplan.from < today() ? S.mealplan.from : today());

/**
 * What is planned for a meal of a date, or null for nothing. Every screen asks here, so none shows another dish than the
 * next one does. A choice the person does not eat (any more), or that the app does not have, is passed over.
 */
export function plannedDish(date: string, slot: Slot): MenuDish | null {
  const p = S.mealplan;
  if (!p || p.off || date < planStart()) return null;
  const own = p.days?.[date]?.[slot];
  if (own === '') return null;
  return (own && menuDish(own)) || (p.own ? null : plannedByDate(date, slot));
}
/** The four meals of a date, in the order of the day. */
export const plannedDay = (date: string) => SLOTS.map((s) => plannedDish(date, s));
/** What dishes come to together: the sum of the numbers on their rows, so it adds up on the screen. */
export const planTotals = (day: readonly (MenuDish | null)[]) => ({ kcal: sum(day, (d) => d?.kcal ?? 0), protein: sum(day, (d) => d?.protein ?? 0) });

/** The protein the app's plan gives on an average day, to the nearest 5 g. Its calories are the person's own target. */
export const planProtein = () => Math.round(sum(Array.from({ length: 28 }, (_, i) => addDays(today(), i)), (d) => planTotals(SLOTS.map((s) => plannedByDate(d, s))).protein) / 140) * 5;

/**
 * The food in the log that is the planned dish of a meal: in that meal, or eaten at another one, unless that one is
 * planned with the same dish itself (cooked once, eaten twice).
 */
export function loggedFor(date: string, slot: Slot): Entry | undefined {
  const d = plannedDish(date, slot);
  if (!d) return undefined;
  const es = loggedDishes(date, d.name);
  return es.find((e) => e.slot === slot) ?? es.find((e) => plannedDish(date, e.slot)?.name !== d.name);
}

/** How long a choice for a day that has gone is kept. */
const KEEP_DAYS = 28;
/** Writes what the person chose for a meal: a dish, '' for nothing, or undefined for no choice of their own. */
function choose(date: string, slot: Slot, choice: string | undefined, now: string) {
  const p = S.mealplan!,
    days = { ...p.days },
    day = { ...days[date] };
  if (choice === undefined) delete day[slot];
  else day[slot] = choice;
  days[date] = day;
  for (const d of Object.keys(days)) if (d < addDays(now, -KEEP_DAYS) || !Object.keys(days[d]).length) delete days[d];
  if (Object.keys(days).length) p.days = days;
  else delete p.days;
}
/**
 * Plans a dish for one meal of one day, or nothing (null). Only what differs from the plan as it began is kept. Returns
 * how to take this change back: that one meal, and only while it is still as this left it, because another day may have
 * been changed on their other phone meanwhile, or the plan stopped.
 */
export function setPlanned(date: string, slot: Slot, name: string | null, now = today()): () => void {
  if (!S.mealplan) return () => {};
  const has = () => S.mealplan?.days?.[date]?.[slot],
    was = has();
  choose(date, slot, name === (S.mealplan.own ? null : (plannedByDate(date, slot)?.name ?? null)) ? undefined : (name ?? ''), now);
  const did = has();
  return () => {
    if (S.mealplan && has() === did) choose(date, slot, was, now);
  };
}
