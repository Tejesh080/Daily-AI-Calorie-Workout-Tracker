import { S, act, inMeals, leavers, newDay, partOf, render, replaced, save, view } from '../app';
import { dayKcal, dayTotals } from '../logic';
import { val } from '../nutrients';
import { fmt, today } from '../util';
import { exploreHtml, refit, resetExplore, searching, setSearch } from './explore';
import { resetSaved, savedHtml } from './saved';
import { seg } from './statblock';

// The Meals tab in two parts: Explore (find a dish) and Saved (their own meals). My plan and Groceries stood here until 27 December 2026
// (docs/superpowers/specs/2026-12-27-what-earns-its-place.md): the same 28 days for everyone, and a list guessed from it.

const PARTS = ['explore', 'saved'] as const;
type Part = (typeof PARTS)[number];
/** The part on show since Meals was first drawn, or since the day began. At first the one used last. */
let part: Part | null = null;
const shown = (): Part => (part ??= S.prefs.meals === 'saved' ? 'saved' : 'explore');
/** As when the app was just opened. */
export function resetMeals() {
  part = null;
  resetExplore();
  resetSaved();
}
newDay.push(resetMeals);
replaced.push(resetMeals);
// Back on the tab, each list is as long as it was at first. A list of dishes belongs to Meals: coming back from it, everything is where it was.
leavers.push((left, to) => {
  if (!inMeals(left) || inMeals(to)) return;
  resetSaved();
  refit();
});
/** One step back inside Meals, from a search to all dishes. False when there is none. */
export function mealsBack(): boolean {
  if (!mealsInside()) return false;
  setSearch('');
  render(true);
  return true;
}
export const mealsInside = () => !!S?.profile && shown() === 'explore' && searching();

export const vMeals = () =>
  `<section class="wrap meals">${seg('msec', [['explore', 'Explore'], ['saved', 'Saved']], shown(), 'Part of Meals')}${{ explore: exploreHtml, saved: savedHtml }[shown()]()}</section>`;

/** The line under the title: what is left of today, to choose a dish by. */
export function mealsSub(): string {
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
    if (S.prefs.meals !== to) {
      S.prefs.meals = to;
      save();
    }
    render(true);
  },
});
