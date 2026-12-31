import { S, act, inMeals, leavers, newDay, partOf, render, replaced, save, view } from '../app';
import { dayKcal, dayTotals } from '../logic';
import { val } from '../nutrients';
import { isTight } from '../textscale';
import { backSvg, fmt, today } from '../util';
import { closeSearch, exploreHtml, finding, refit, resetExplore } from './explore';
import { heart } from './menudish';
import { resetSaved, savedHtml } from './saved';

// The Meals tab: finding a dish, and one tap further what the person has saved. My plan and Groceries stood here until 27 December 2026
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
/** One step back inside Meals: from a search to all dishes, from what is saved to the dishes. False when there is none. */
export function mealsBack(): boolean {
  if (!mealsInside()) return false;
  if (shown() === 'saved') show('explore');
  else closeSearch();
  render(true);
  return true;
}
export const mealsInside = () => !!S?.profile && (shown() === 'saved' || finding());

export const vMeals = () => `<section class="wrap meals">${{ explore: exploreHtml, saved: savedHtml }[shown()]()}</section>`;

/** Up to this width, and with larger text, the protein that is left has no room beside the two buttons of the header. */
const NARROW = 400;
/** The line under the title: what is left of today, to choose a dish by. */
export function mealsSub(): string {
  if (shown() === 'saved') return 'Your own meals and dishes';
  const left = S.targets.kcal - dayKcal(today()),
    room = typeof window === 'undefined' || !(window.innerWidth < NARROW || isTight()),
    protein = room ? Math.max(0, Math.round(S.targets.protein) - Math.round(val(dayTotals(today()), 'protein'))) : 0;
  if (left < 0) return `${fmt(-left)}\u00a0kcal over${room ? ' today’s' : ''} target`;
  return `${fmt(left)}\u00a0kcal${protein ? ` and ${fmt(protein)}\u00a0g\u00a0protein` : ''} left`;
}
const to = (k: Part, html: string) => `<button type="button" class="pill${k === 'explore' ? ' back' : ''}" data-act="msec" data-k="${k}">${html}</button>`;
view('meals', vMeals, undefined, () =>
  shown() === 'saved' ? { title: 'Saved', sub: mealsSub(), extra: to('explore', `${backSvg}<span class="sr">Back to </span>Meals`) } : { title: 'Meals', sub: mealsSub(), extra: to('saved', `${heart}Saved`) },
);
partOf.meals = shown;
/** Shows a part, and keeps it for the next time the app is opened on this phone. */
function show(k: Part) {
  part = k;
  closeSearch();
  if (k === 'saved') resetSaved(); // their meals in the order of now
  if (S.prefs.meals === k) return;
  S.prefs.meals = k;
  save();
}

act({
  msec(k, el) {
    const which = PARTS.find((x) => x === k);
    if (!which) return;
    const held = typeof document !== 'undefined' && !!el && document.activeElement === el;
    show(which);
    render(true);
    // The pill that was pressed is gone, and the one in its place goes the other way: a keyboard stays there.
    if (held) document.querySelector<HTMLElement>('.pill[data-act="msec"]')?.focus({ preventScroll: true });
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  },
});
