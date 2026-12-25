import { S, act, go, inMeals, leavers, newDay, partOf, render, replaced, save, view } from '../app';
import { SLOTS } from '../state';
import { dayKcal, dayTotals } from '../logic';
import { DIETS, dietOf, val } from '../nutrients';
import { fmt, today } from '../util';
import { exploreHtml, exploreMeal, refit, resetExplore, searching, setSearch } from './explore';
import { hadPlan, planHtml, planInside, resetPlanView } from './myplan';
import { resetSaved, savedHtml } from './saved';
import { seg } from './statblock';
import { slotNow } from './today';

// The Meals tab in three parts: Explore (find a dish), My plan (what they mean to eat, only once they start a plan) and
// Saved (their own meals). See docs/superpowers/specs/2026-12-25-meals-design.md.

const PARTS = ['explore', 'plan', 'saved'] as const;
type Part = (typeof PARTS)[number];
/** The part on show since Meals was first drawn, or since the day began. */
let part: Part | null = null;
/** Whether My plan holds something of theirs: a plan, or a grocery list. A look at the offer of a plan is not remembered. */
const theirs = () => !!S.mealplan || S.shop.items.length > 0;
/**
 * Meals opens on the part used last. Until one was: on My plan for who has a plan (it came from their other phone) or
 * logged from the one everyone had, else on Explore.
 */
function shown(): Part {
  const last = S.prefs.meals;
  return (part ??= last === 'plan' && !theirs() ? 'explore' : (last ?? (S.mealplan || hadPlan() ? 'plan' : 'explore')));
}
/** As when the app was just opened. */
export function resetMeals() {
  part = null;
  resetPlanView();
  resetExplore();
  resetSaved();
}
newDay.push(resetMeals);
replaced.push(resetMeals);
// Back on the tab, My plan is at today and each list is as long as it was at first. Groceries and a list of dishes belong
// to Meals: coming back from those, everything is where it was.
leavers.push((left, to) => {
  if (!inMeals(left) || inMeals(to)) return;
  resetPlanView();
  resetSaved();
  refit();
});
/** One step back inside Meals: from the week or another day to today, from a search to all dishes. False when there is none. */
export function mealsBack(): boolean {
  if (!mealsInside()) return false;
  if (shown() === 'plan') resetPlanView();
  else setSearch('');
  render(true);
  return true;
}
export const mealsInside = () => !!S?.profile && (shown() === 'plan' ? planInside() : shown() === 'explore' && searching());

export const vMeals = () =>
  `<section class="wrap meals">${seg('msec', [['explore', 'Explore'], ['plan', 'My plan'], ['saved', 'Saved']], shown(), 'Part of Meals')}${{ explore: exploreHtml, plan: planHtml, saved: savedHtml }[shown()]()}</section>`;

/** The line under the title: what is left of today, to choose a dish by, or whose plan it is. */
export function mealsSub(): string {
  const label = DIETS.find((x) => x.v === dietOf(S.profile ?? {}))?.label ?? 'Non-veg',
    a = `${fmt(S.targets.kcal)} kcal a day`;
  if (shown() === 'plan') return !S.mealplan ? 'Planning is up to you' : S.mealplan.off ? 'Paused' : `${S.mealplan.own ? 'Your own' : label} plan, ${a}`;
  if (shown() === 'saved') return 'Your own meals and dishes';
  const left = S.targets.kcal - dayKcal(today()),
    protein = Math.max(0, Math.round(S.targets.protein) - Math.round(val(dayTotals(today()), 'protein')));
  if (left < 0) return `${fmt(-left)}\u00a0kcal over today’s target`;
  return `${fmt(left)}\u00a0kcal${protein ? ` and ${fmt(protein)}\u00a0g\u00a0protein` : ''} left`;
}
view('meals', vMeals, undefined, () => ({ sub: mealsSub(), title: 'Meals' }));
partOf.meals = shown;

act({
  msec(k) {
    const to = PARTS.find((x) => x === k);
    if (!to) return;
    part = to;
    if (to === 'saved') resetSaved(); // their meals in the order of now
    if (S.prefs.meals !== to && (to !== 'plan' || theirs())) {
      S.prefs.meals = to;
      save();
    }
    render(true);
  },
  /** From the log sheet: Explore at the meal the sheet was on. */
  finddish(k) {
    part = 'explore';
    exploreMeal(SLOTS.find((s) => s === k) ?? slotNow());
    go('meals');
    render(true);
  },
  /** From Groceries, which can say that there is no plan to list for. */
  openplan() {
    part = 'plan';
    go('meals');
  },
});
