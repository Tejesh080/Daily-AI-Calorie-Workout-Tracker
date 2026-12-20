import { S, act, render, save, toast, view } from '../app';
import { findEntry, logPlanMeal, peekDay, planDayFor, planIndexFor, planWeekFor, planWeeks, removeEntry, scaledPlanDay } from '../logic';
import { AU_PLAN, planSubtitle } from '../data/plan';
import { DIETS, add, dietOf, nutrientGaps, val, zero } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry } from '../state';
import { DAYS, addDays, esc, fmt, today, weekStart } from '../util';
import { checkSvg, prepCard, thumb } from './today';
import { microCard } from './micro';
import { logged, undoable } from '../feedback';
import { haptic } from '../native';
import { flashLater } from '../motion';
import { emptyState } from '../illustrations';
import { forGrams } from '../foods';
import { lastGrams } from '../usage';
import { logFood } from '../logic';
import { slotNow } from './today';
import { whereLabel } from '../foodlog';
import { openRecipe } from './recipe';
import { statBlock, statGrid } from './statblock';
import { shopLine } from './shop';

let day = -1;
/** Plan weeks away from this calendar week's plan: 0 is this week, 1 next week, -1 last week (wrapping round the plan). */
let wkOff = 0;
const OWN_PAGE = 10;
let ownAll = false;
// Leaving the Meals tab shows a page of saved meals and this week's plan again next time.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    if (location.hash.slice(1).split('?')[0] !== 'meals') {
      ownAll = false;
      wkOff = 0;
    }
  });

/** Back to this week and today's day, as when the tab is opened afresh. */
export function resetMealsWeek() {
  day = -1;
  wkOff = 0;
}
/** Look at the next (1) or last (-1) week of the plan, wrapping round the four weeks. */
export function shiftMealsWeek(n: number) {
  const weeks = planWeeks();
  wkOff = (((wkOff + n) % weeks) + weeks) % weeks;
}
/** The plan week on show: this calendar week's, moved by the Next week and Last week buttons. */
const shownWeek = (d: string) => {
  const weeks = planWeeks();
  return (planWeekFor(d) + wkOff) % weeks;
};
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
    return S.prefs.plan ? '' : `<div class="sec"><h2>Your meals</h2></div><div class="card">${emptyState('food', 'Meals you save from Today show here.')}</div>`;
  }
  const shown = ownAll ? all : all.slice(0, OWN_PAGE);
  const rows = shown
    .map((f) => {
      const v = forGrams(f, lastGrams(S.used, f));
      return `<li class="row sb ownm"><button class="ownn" data-act="ownopen" data-k="${esc(String(f.id))}"><b>${esc(f.name)}</b><small class="num">${fmt(val(v, 'kcal'))} kcal · ${Math.round(val(v, 'protein'))} g protein</small></button><button class="ghost sm" data-act="ownlog" data-k="${esc(String(f.id))}">Log<span class="sr">: ${esc(f.name)}</span></button></li>`;
    })
    .join('');
  const more = !ownAll && all.length > OWN_PAGE ? `<button class="ghost wide" data-act="ownall">Show all (${all.length - OWN_PAGE} more)</button>` : '';
  return `<div class="sec"><h2>Your meals</h2></div><div class="card"><ul class="list">${rows}</ul>${more}</div>`;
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

/** The row above the day chips: the plan has four weeks, and these look at the last or the next. */
function weekNav(weeks: number, wk: number, thisWeek: boolean) {
  if (weeks < 2) return '';
  return `<div class="wknav"><button class="link" data-act="mweek" data-k="-1">Last<span class="wkw"> week</span></button><small class="num">${thisWeek ? 'This week' : `Plan week ${wk + 1} of ${weeks}`}</small><button class="link" data-act="mweek" data-k="1">Next<span class="wkw"> week</span></button></div>`;
}

export function vMeals() {
  const d = today(),
    dow = planDayFor(d);
  if (day < 0) day = dow;
  const diet = dietOf(S.profile ?? {});
  const isAud = AU_PLAN && S.prefs.currency === 'AUD';
  const weeks = planWeeks(),
    wk = shownWeek(d),
    thisWeek = wk === planWeekFor(d);
  const week = [0, 1, 2, 3, 4, 5, 6].map((di) => scaledPlanDay(wk * 7 + di));
  const pd = wk * 7 + day;
  const plan = week[day];
  const tot = plan.reduce((a, m) => add(a, m.v), zero());
  const kcals = week.map((p) => p.reduce((a, m) => a + val(m.v, 'kcal'), 0));
  const prots = week.map((p) => p.reduce((a, m) => a + val(m.v, 'protein'), 0));
  const dietLabel = DIETS.find((x) => x.v === diet)?.label ?? 'Non-veg';
  const intro = `${isAud ? 'A high-protein, budget week of meals.' : `${esc(dietLabel)} plan.`} Ideas, not rules.`;
  const about = isAud
    ? `Every meal is calculated from USDA FoodData Central using cooked or drained weights for meat, fish, rice and dal, and dry weights for oats and flour. Across the week that's ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, against your target of ${fmt(S.targets.kcal)} kcal.`
    : `${thisWeek ? 'This week' : 'That week'}: ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, sized for your ${fmt(S.targets.kcal)} kcal target.`;
  return `<section class="wrap"><div class="card row sb" style="padding:10px 16px">
  <span style="flex:1;min-width:0"><b>Show meal plan on Today</b></span><button class="switch" aria-label="Show meal plan on Today" data-act="plantoggle" aria-pressed="${S.prefs.plan}"><i></i></button></div>
  <p class="note" style="margin-top:6px">${intro}</p>
  <a class="card shopln" href="#shop"><span class="shopt"><b>Shopping list</b><small class="num">${esc(shopLine())}</small></span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>
  ${S.prefs.plan ? '' : ownSection()}
  <div class="sec"><h2>Meal ideas</h2></div>
  ${weekNav(weeks, wk, thisWeek)}
  <div class="chips wrapc" role="group" aria-label="Day">${DAYS.map((n, i) => `<button class="chip" data-act="mday" data-k="${i}" aria-pressed="${i === day}">${thisWeek && i === dow ? 'Today' : n}</button>`).join('')}</div>
  <div class="card">${statGrid([statBlock(fmt(val(tot, 'kcal')), 'kcal', 'calories'), statBlock(String(Math.round(val(tot, 'protein'))), 'g', 'protein'), statBlock(String(Math.round(val(tot, 'fibre'))), 'g', 'fibre'), statBlock(fmt(val(tot, 'sodium')), 'mg', 'sodium')])}</div>
  <div class="slots">${plan
    .map((m, i) => {
      const slot = SLOTS[i],
        low = SLOT_NAME[slot].toLowerCase(),
        st = mealLogState(d, pd, i);
      // Logged today already: say so, with the food one tap from being changed or taken off again.
      const foot = st.e
        ? `<div class="macts"><span class="mpro">${checkSvg}Logged</span><button class="link" data-act="entry" data-k="${esc(st.e.id)}">Change<span class="sr"> today's ${low}</span></button><button class="link" data-act="munlog" data-k="${esc(st.e.id)}">Remove<span class="sr"> it from today's ${low}</span></button></div>`
        : `<div><button class="ghost sm" data-act="mlog" data-k="${i}">${st.again ? 'Log again' : 'Log to today'}<span class="sr">: ${low}, ${esc(m.name)}</span></button></div>`;
      return `<div class="meal" data-slot="${slot}"><div class="mt">${thumb(SLOTS[i])}<div><small>${SLOT_NAME[slot]}</small><br><b>${esc(m.name)}</b></div></div>
    <div class="mn"><b>${fmt(val(m.v, 'kcal'))}<span class="sbu"> kcal</span></b><small class="mp">${Math.round(val(m.v, 'protein'))} g protein</small></div><p>${esc(m.text)}</p>
    ${foot}</div>`;
    })
    .join('')}</div>
  ${S.prefs.plan ? ownSection() : ''}
  ${microCard(tot, false, 'Vitamins and minerals', nutrientGaps(plan))}
  <div class="sec"><h2>Prep</h2></div>
  ${prepCard(thisWeek ? d : addDays(weekStart(d), 7 * wkOff))}
  <div class="sec"><h2>Good to know</h2></div>
  <details class="card"><summary>About these numbers</summary>
  <p>${about}</p>
  <p class="note">General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.</p></details></section>`;
}
view('meals', vMeals, undefined, () => ({ sub: planSubtitle(S.targets.kcal, S.prefs.currency), title: 'Meal plan' }));

act({
  ownall() {
    ownAll = true;
    render(true);
  },
  ownopen(k) {
    const f = S.myFoods.find((m) => String(m.id) === k);
    if (f) openRecipe(f.id);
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
    save();
    render(true);
    toast(S.prefs.plan ? 'Plan suggestions on' : 'Plan suggestions off. Just log what you eat.');
  },
  mlog(k) {
    const i = +k,
      slot = SLOTS[i],
      pd = shownPlanDay(today()),
      m = scaledPlanDay(pd)[i];
    if (!slot || !m) return;
    logged(today(), () => logPlanMeal(today(), slot, pd, i), `${m.name} logged to today's ${SLOT_NAME[slot].toLowerCase()}`, { undo: true });
    save();
    render(true);
    flashLater(() => [document.querySelector(`#view .meal[data-slot="${slot}"]`)]);
  },
  munlog(k) {
    const hit = findEntry(k);
    if (!hit) return;
    haptic('tap');
    // One tap, so the message offers Undo: the meal may have been changed since it was logged.
    undoable(hit.date, () => removeEntry(k), `Removed from today's ${SLOT_NAME[hit.e.slot].toLowerCase()}`);
    save();
    render(true);
  },
});
