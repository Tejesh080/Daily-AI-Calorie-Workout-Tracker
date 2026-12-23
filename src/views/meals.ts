import { S, act, newDay, render, save, showMore, toast, view } from '../app';
import { findEntry, logPlanMeal, peekDay, planDayFor, planIndexFor, planWeekFor, planWeeks, removeEntry, scaledPlanDay } from '../logic';
import { AU_PLAN, planSubtitle } from '../data/plan';
import { DIETS, add, dietOf, nutrientGaps, val, zero } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry } from '../state';
import { DAYS, esc, fmt, today, withUnits } from '../util';
import { checkSvg } from './today';
import { microCard } from './micro';
import { logged, undoable } from '../feedback';
import { haptic } from '../native';
import { flashLater } from '../motion';
import { emptyState, mealMark } from '../illustrations';
import { forGrams } from '../foods';
import { lastGrams } from '../usage';
import { logFood } from '../logic';
import { slotNow } from './today';
import { whereLabel } from '../foodlog';
import { startLog } from './food';
import { openRecipe } from './recipe';
import { statBlock, statGrid } from './statblock';
import { shopLine } from './shop';
import { switchRow } from './remind';

let day = -1;
/** Weeks away from this one: 0 is this week, 1 next week, -1 last week. The plan's four weeks come round again and again. */
let wkOff = 0;
const OWN_PAGE = 10;
let ownAll = false;
// Leaving the Meals tab shows a page of saved meals and this week's plan again next time.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    if (location.hash.slice(1).split('?')[0] !== 'meals') {
      ownAll = false;
      resetMealsWeek();
    }
  });
newDay.push(() => resetMealsWeek());

/** Back to this week and today's day, as when the tab is opened afresh. */
export function resetMealsWeek() {
  day = -1;
  wkOff = 0;
}
/** Look at a later (1) or an earlier (-1) week. */
export function shiftMealsWeek(n: number) {
  wkOff += n;
}
/** The plan week on show: this calendar week's, moved by the two arrows, and round again after the plan's last week. */
const shownWeek = (d: string) => {
  const weeks = planWeeks();
  return (((planWeekFor(d) + wkOff) % weeks) + weeks) % weeks;
};
/** The week on show in the words people use for it. */
const weekName = () => (wkOff === 0 ? 'This week' : wkOff === 1 ? 'Next week' : wkOff === -1 ? 'Last week' : wkOff > 0 ? `In ${wkOff} weeks` : `${-wkOff} weeks ago`);
/** The plan day (0 to 27) on show, for the day chip chosen. */
const shownPlanDay = (d: string) => shownWeek(d) * 7 + Math.max(0, day);

/** The person's saved meals and home recipes (not single custom foods): the most used first, then the newest. */
export function ownMeals() {
  return S.myFoods
    .map((f, i) => [f, i] as const)
    .filter(([f]) => f.recipe)
    .sort((a, b) => (S.used[String(b[0].id)]?.[0] ?? 0) - (S.used[String(a[0].id)]?.[0] ?? 0) || a[1] - b[1])
    .map(([f]) => f);
}

function ownSection() {
  const all = ownMeals();
  if (!all.length) {
    return S.prefs.plan ? '' : `<div class="card"><h2>Your meals</h2>${emptyState('food', 'Meals you save from Today show here.')}</div>`;
  }
  const shown = ownAll ? all : all.slice(0, OWN_PAGE);
  const rows = shown
    .map((f) => {
      const v = forGrams(f, lastGrams(S.used, f));
      return `<li class="row sb ownm"><button class="ownn" data-act="ownopen" data-k="${esc(String(f.id))}"><b>${esc(f.name)}</b><small class="num">${fmt(val(v, 'kcal'))}&nbsp;kcal, ${Math.round(val(v, 'protein'))}&nbsp;g protein</small></button><button class="ghost sm" data-act="ownlog" data-k="${esc(String(f.id))}">Log<span class="sr">: ${esc(f.name)}</span></button></li>`;
    })
    .join('');
  const more = !ownAll && all.length > OWN_PAGE ? `<button class="ghost wide" data-act="ownall">Show all (${all.length - OWN_PAGE} more)</button>` : '';
  return `<div class="card"><h2>Your meals</h2><ul class="list">${rows}</ul>${more}</div>`;
}

/**
 * What the card for meal `i` of plan day `pd` offers on day `d`. On that day's own plan day, the food logged from it
 * (to change or undo instead of logging it twice). On another plan day, whether the meal already sits in that slot,
 * so the button says "Log again".
 */
export function mealLogState(d: string, pd: number, i: number): { e?: Entry; again: boolean } {
  const es = (peekDay(d)?.e ?? []).filter((x) => x.plan === `${pd}-${i}`);
  if (pd === planIndexFor(d)) {
    const e = es[es.length - 1];
    return e ? { e, again: false } : { again: false };
  }
  return { again: es.some((x) => x.slot === SLOTS[i]) };
}

/** The row above the day chips: the week on show, with an arrow to the one before it and the one after. */
function weekNav() {
  if (planWeeks() < 2) return '';
  const name = weekName(),
    arrow = (n: number, label: string, path: string) =>
      `<button class="rbtn" data-act="mweek" data-k="${n}" aria-label="${label}, showing ${name.replace(/^./, (c) => c.toLowerCase())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
  return `<div class="wknav" role="group" aria-label="Week">${arrow(-1, 'Earlier week', 'm15 6-6 6 6 6')}<b>${name}</b>${arrow(1, 'Later week', 'm9 6 6 6-6 6')}</div>`;
}

export function vMeals() {
  const d = today(),
    dow = planDayFor(d);
  if (day < 0) day = dow;
  const wk = shownWeek(d),
    thisWeek = wkOff === 0;
  const week = [0, 1, 2, 3, 4, 5, 6].map((di) => scaledPlanDay(wk * 7 + di));
  const pd = wk * 7 + day;
  const plan = week[day];
  const tot = plan.reduce((a, m) => add(a, m.v), zero());
  // First what the tab is for, the groceries and the plan; its one setting comes after them (it is in Settings too).
  return `<section class="wrap"><h2 class="sr">Groceries</h2><a class="card shopln" href="#shop"><span class="shopt"><span class="ct">Groceries</span><small class="num">${esc(shopLine())}</small></span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>
  ${S.prefs.plan ? '' : ownSection()}
  <div class="sec"><h2>Meal plan</h2></div>
  ${weekNav()}
  <div class="chips wrapc wdays" role="group" aria-label="Day">${DAYS.map((n, i) => `<button class="chip${thisWeek && i === dow ? ' now' : ''}" data-act="mday" data-k="${i}" aria-pressed="${i === day}">${thisWeek && i === dow ? 'Today' : n}</button>`).join('')}</div>
  <div class="card"><h3>All 4 meals together</h3>${statGrid([statBlock(fmt(val(tot, 'kcal')), '', 'calories'), statBlock(String(Math.round(val(tot, 'protein'))), 'g', 'protein'), statBlock(String(Math.round(val(tot, 'fibre'))), 'g', 'fibre'), statBlock(fmt(val(tot, 'sodium')), 'mg', 'sodium')])}</div>
  <div class="slots">${plan
    .map((m, i) => {
      const slot = SLOTS[i],
        low = SLOT_NAME[slot].toLowerCase(),
        st = mealLogState(d, pd, i);
      // Logged today already: say so, with the food one tap from being changed or taken off again.
      const foot = st.e
        ? `<div class="macts"><span class="mpro">${checkSvg}Logged</span><button class="link" data-act="entry" data-k="${esc(st.e.id)}">Edit<span class="sr"> today’s ${low}</span></button><button class="link" data-act="munlog" data-k="${esc(st.e.id)}">Remove<span class="sr"> it from today’s ${low}</span></button></div>`
        : `<div><button class="ghost sm" data-act="mlog" data-k="${i}">${st.again ? 'Log again' : 'Log to today'}<span class="sr">: ${low}, ${esc(m.name)}</span></button></div>`;
      return `<div class="card meal" data-slot="${slot}"><div class="mt">${mealMark(SLOTS[i])}<h3>${SLOT_NAME[slot]}</h3></div>
    <div class="mn"><b>${fmt(val(m.v, 'kcal'))}<span class="sbu"> kcal</span></b><small class="mp">${Math.round(val(m.v, 'protein'))} g protein</small></div>
    <p class="mdish">${esc(m.name)}</p><p>${esc(withUnits(m.text))}</p>
    ${foot}</div>`;
    })
    .join('')}</div>
  ${microCard(tot, false, 'Vitamins and minerals', nutrientGaps(plan))}
  <div class="card srows">${switchRow('plantoggle', S.prefs.plan, 'Show meal plan on Today')}</div>
  ${S.prefs.plan ? ownSection() : ''}
  <p class="note endnote">General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.</p></section>`;
}
/** The header says whose plan it is: "Veg plan, 2,240 kcal a day". */
export function mealsSub() {
  const diet = DIETS.find((x) => x.v === dietOf(S.profile ?? {}))?.label ?? 'Non-veg';
  const sub = planSubtitle(S.targets.kcal, S.prefs.currency);
  return AU_PLAN && S.prefs.currency === 'AUD' ? sub : `${diet} plan, ${sub.replace(/^Scaled to /, '')}`;
}
view('meals', vMeals, undefined, () => ({ sub: mealsSub(), title: 'Meals' }));

act({
  ownall() {
    ownAll = true;
    showMore('[data-act="ownopen"]', () => render(true));
  },
  ownopen(k) {
    const f = S.myFoods.find((m) => String(m.id) === k);
    if (!f) return;
    startLog(slotNow()); // it is logged from the food sheet afterwards, to the meal it is now
    openRecipe(f.id);
  },
  ownlog(k) {
    const f = S.myFoods.find((m) => String(m.id) === k);
    if (!f) return;
    const date = today(),
      slot = slotNow();
    logged(date, () => logFood(date, slot, f, lastGrams(S.used, f)), `${f.name} logged to ${whereLabel(slot, date, date)}`, { undo: true });
    save();
    render(true);
    // The row is drawn again, so focus goes back to its Log button rather than falling to the page.
    document.querySelector<HTMLElement>(`[data-act="ownlog"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  },
  mday(k) {
    day = +k;
    render(true);
  },
  mweek(k) {
    shiftMealsWeek(+k);
    render(true);
  },
  plantoggle() {
    S.prefs.plan = !S.prefs.plan;
    haptic('tap');
    save();
    render(true);
    toast(S.prefs.plan ? 'Meal plan shown on Today' : 'Meal plan taken off Today');
  },
  mlog(k) {
    const i = +k,
      slot = SLOTS[i],
      pd = shownPlanDay(today()),
      m = scaledPlanDay(pd)[i];
    if (!slot || !m) return;
    logged(today(), () => logPlanMeal(today(), slot, pd, i), `${m.name} logged to today’s ${SLOT_NAME[slot].toLowerCase()}`, { undo: true });
    save();
    render(true);
    flashLater(() => [document.querySelector(`#view .meal[data-slot="${slot}"]`)]);
  },
  munlog(k) {
    const hit = findEntry(k);
    if (!hit) return;
    haptic('tap');
    // One tap, so the message offers Undo: the meal may have been changed since it was logged.
    undoable(hit.date, () => removeEntry(k), `Removed from today’s ${SLOT_NAME[hit.e.slot].toLowerCase()}`);
    save();
    render(true);
  },
});
