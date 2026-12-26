import { S, act, arm, closeSheet, drawSheet, drawTab, isArmed, newDay, openSheet, render, renderSheet, save, sheet, sheetView, toast } from '../app';
import { dayKcal, dayTotals, peekDay } from '../logic';
import { fillPlan, following, loggedFor, pausePlan, planProtein, planStart, planTotals, plannedDay, plannedDish, resumePlan, startPlan, stopPlan } from '../mealplan';
import { OLD_MARK, plannedByDate, type MenuDish } from '../menu';
import { haptic } from '../native';
import { DIETS, add, dietOf, nutrientGaps, val, zero } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { DAYS, addDays, backSvg, dayLabel, daySpan, daysBetween, dowOf, esc, fmt, onDay, parseDate, today } from '../util';
import { mealMark } from '../illustrations';
import { faceOf, picOf } from './dishpic';
import { leaveOutHtml } from './explore';
import { alreadyThere, dayStrip, dishFacts, dishName, goSvg, logDishTo, openDish, openPick } from './menudish';
import { microCard } from './micro';
import { shopLine } from './shop';
import { seg } from './statblock';
import { checkSvg, slotNow } from './today';

// My plan, the second part of Meals: the plan the person started (src/mealplan.ts), day by day and as a week. The food comes
// first, its numbers after it. Nothing here counts as eaten before "Log" is tapped.

/** The day on show ('' is today), and whether the week is shown in its place. `off`: how many sets of seven days from today. */
const V = { date: '', off: 0, week: false };
export function resetPlanView() {
  Object.assign(V, { date: '', off: 0, week: false });
}
newDay.push(resetPlanView);
/** Whether another day or the week is on show, and not today. */
export const planInside = () => following() && (V.week || !!V.date);
const day = () => V.date || today();
/** How far ahead a plan can be looked at, in sets of seven days: the app's dishes come round again after four. */
const AHEAD = 3;
/** The seven days in the row. They begin with yesterday, once the plan ran then: its dinner may still have to be logged. */
function stripFrom(): string {
  const t = today(),
    y = addDays(t, -1);
  return V.off ? addDays(t, V.off * 7) : y >= planStart() && day() < addDays(y, 7) ? y : t;
}

const planned = (d: readonly (MenuDish | null)[]) => {
  const t = planTotals(d);
  return `${fmt(t.kcal)}&nbsp;kcal, ${t.protein}&nbsp;g protein`;
};
const groceries = () =>
  `<a class="card shopln" href="#shop"><span class="shopt"><span class="ct">Groceries</span><small class="num">${esc(shopLine())}</small></span>${goSvg}</a>`;
/** Under every page of dishes the app proposes. */
export const healthNote = '<p class="note endnote">General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.</p>';

/** One meal of the day: its dish, and what can be done with it. `next`: the meal of this time of day, with the one main button. */
function row(date: string, slot: Slot, d: MenuDish | null, next: boolean) {
  const name = SLOT_NAME[slot],
    low = name.toLowerCase(),
    can = date <= today(),
    e = can ? loggedFor(date, slot) : undefined,
    there = can && !e ? alreadyThere(date, slot) : '',
    also = there ? `<small class="there">${there}</small>` : '';
  if (!d) return `<li class="dsh none" data-slot="${slot}">${mealMark(slot)}<span class="dsht"><small>${name}</small><span class="with">Nothing planned</span>${also}</span><button class="ghost sm" data-act="padd" data-k="${slot}">Add<span class="sr"> a dish to ${low}</span></button></li>`;
  // What was eaten of it can be less, or more, than what was planned.
  const ate = e && Math.round(val(e.v, 'kcal')) !== d.kcal ? `<small class="num">${fmt(val(e.v, 'kcal'))}&nbsp;kcal</small>` : '';
  // One tap logs only into an empty meal. With food in it already, the opened dish says so and asks once more.
  const end = e
    ? `<span class="islog"><span>${checkSvg}Logged</span>${ate}</span>`
    : can && !there
      ? `<button class="${next ? 'btn' : 'ghost'} sm" data-act="plog" data-k="${slot}">Log<span class="sr">: ${low}, ${esc(d.name)}</span></button>`
      : '';
  return `<li class="dsh" data-slot="${slot}"><button class="dsho" data-act="pdish" data-k="${slot}">${faceOf(d, 'psm')}<span class="dsht"><small>${name}</small>${dishName(d)}<small class="num">${dishFacts(d)}</small>${also}</span>${end ? '' : goSvg}</button>${end}</li>`;
}

/** Where a day's plan is well off the target, in one plain sentence. Nothing for a small difference, or while a meal is open. */
function standing(d: readonly (MenuDish | null)[]) {
  if (d.some((x) => !x)) return '';
  const { kcal, protein } = planTotals(d),
    T = S.targets,
    off: string[] = [];
  if (Math.abs(kcal - T.kcal) > T.kcal * 0.05) off.push(`${fmt(Math.abs(kcal - T.kcal))} ${kcal > T.kcal ? 'more' : 'fewer'} calories`);
  if (Math.abs(protein - T.protein) > T.protein * 0.1) off.push(`${fmt(Math.abs(protein - T.protein))}&nbsp;g ${protein > T.protein ? 'more' : 'less'} protein`);
  return off.length ? `<p class="note mpoff">This day’s plan has ${off.join(' and ')} than your target.</p>` : '';
}

/** What was eaten, from the food log and not from the plan: the target less that is what is left, so the row adds up. */
function eatenHtml(date: string) {
  if (date > today()) return '';
  const T = S.targets,
    now = date === today(),
    kcal = dayKcal(date),
    protein = Math.round(val(dayTotals(date), 'protein')),
    g = (n: number) => `${fmt(n)}&nbsp;g`;
  const line = (name: string, target: string, eaten: string, left: string, cls = '') => `<tr><th scope="row">${name}</th><td class="num">${target}</td><td class="num">${eaten}</td>${now ? `<td class="num${cls}">${left}</td>` : ''}</tr>`;
  return `<section class="card mpnum"><h3>From your food log</h3><table><thead><tr><td></td><th scope="col">Target</th><th scope="col">Eaten</th>${now ? '<th scope="col">Left</th>' : ''}</tr></thead><tbody>
  ${line('Calories', fmt(T.kcal), fmt(kcal), kcal > T.kcal ? `${fmt(kcal - T.kcal)} over` : fmt(T.kcal - kcal), kcal > T.kcal ? ' over' : '')}
  ${line('Protein', g(T.protein), g(protein), protein >= T.protein ? 'Reached' : g(T.protein - protein))}</tbody></table></section>`;
}

const weekSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M9.3 10v9.5M14.7 10v9.5"/></svg>';
function dayHtml() {
  const date = day(),
    d = plannedDay(date),
    known = d.filter((x): x is MenuDish => !!x),
    now = date === today() ? slotNow() : null;
  return `<div class="wk plan8" role="group" aria-label="Day">${dayStrip(stripFrom(), date, 'mpday')}<button class="wkpick" data-act="mpweek" aria-label="The whole week">${weekSvg}</button></div>
  <div class="sec mphd"><h2>${dayLabel(date)}</h2>${known.length ? `<small class="num">Planned: ${planned(d)}</small>` : ''}</div>
  <ul class="dishes mpday">${d.map((x, i) => row(date, SLOTS[i], x, SLOTS[i] === now)).join('')}</ul>${standing(d)}
  ${eatenHtml(date)}
  ${groceries()}
  ${known.length === SLOTS.length ? microCard(known.reduce((a, x) => add(a, x.meal.v), zero()), false, 'Vitamins and minerals', nutrientGaps(known.map((x) => x.meal))) : ''}
  <button class="card planc" data-act="mpset"><span><span class="ct">Plan settings</span><small>How you eat, pause or stop</small></span>${goSvg}</button>
  ${healthNote}`;
}

function weekHtml() {
  const from = addDays(today(), V.off * 7);
  const arrow = (n: number, label: string, off: boolean, path: string) => `<button class="rbtn" data-act="mpshift" data-k="${n}" aria-label="${label}"${off ? ' disabled' : ''}>${path}</button>`;
  const rows = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => {
    const d = plannedDay(date),
      names = d.flatMap((x) => (x ? [esc(x.title)] : []));
    return `<li><button class="mpw" data-act="mpday" data-k="${date}"><span class="mpwd${date === today() ? ' tdy' : ''}"><small>${DAYS[dowOf(date)]}</small><b class="num">${parseDate(date).getDate()}</b></span><span class="dsht">${names.length ? `<span class="mpwp" aria-hidden="true">${d.map((x) => (x ? picOf(x, 'pxs') : '')).join('')}</span>` : ''}<span class="mpwn">${names.length ? names.join(', ') : 'Nothing planned'}</span>${names.length ? `<small class="num">${planned(d)}</small>` : ''}</span>${goSvg}</button></li>`;
  });
  return `<div class="wknav" role="group" aria-label="Week">${arrow(-1, 'Earlier days', !V.off, backSvg)}<h2>${V.off ? daySpan(from, addDays(from, 6)) : 'The next 7 days'}</h2>${arrow(1, 'Later days', V.off >= AHEAD, goSvg)}</div>
  <ul class="dishes">${rows.join('')}</ul>
  <button class="ghost wide mpback" data-act="mpday" data-k="${today()}">Back to today</button>
  ${groceries()}`;
}

/** Whether they logged from the app's plan in the last two weeks, when everyone had it: Entry.plan is "9-0" from then. */
export const hadPlan = () => !S.mealplan && Array.from({ length: 15 }, (_, i) => peekDay(addDays(today(), -i))).some((l) => l?.e.some((e) => OLD_MARK.test(e.plan ?? '')));

const dietWord = () => {
  const label = DIETS.find((x) => x.v === dietOf(S.profile ?? {}))!.label;
  return label === 'Jain' ? label : label.toLowerCase();
};
/** Nobody has a plan until they start one. This says what one is, and shows its first day. */
function startHtml() {
  const T = S.targets,
    p = planProtein(),
    had = hadPlan(),
    d = SLOTS.map((s) => plannedByDate(today(), s)),
    // Someone who keeps a list of their own came for it, not for a plan.
    listed = S.shop.items.length > 0;
  return `${listed ? groceries() : ''}<section class="card mpstart"><h2>${had ? 'Your meal plan' : 'A meal plan, if you want one'}</h2>
  ${had ? '<p>The plan you logged from is here now. Start it to go on.</p>' : ''}<p class="note">Four dishes a day, sized for your ${fmt(T.kcal)} calories, with about ${p}&nbsp;g protein.${p < T.protein * 0.95 ? ` Your target is ${fmt(T.protein)}&nbsp;g.` : ''} You can change any dish, pause the plan or stop it. Nothing counts as eaten until you log it.</p>
  <h3>Today would be</h3><ul class="dishes">${d.map((x, i) => x && `<li class="dsh"><button class="dsho" data-act="mdish" data-k="${esc(x.name)}">${faceOf(x, 'psm')}<span class="dsht"><small>${SLOT_NAME[SLOTS[i]]}</small>${dishName(x)}<small class="num">${dishFacts(x)}</small></span>${goSvg}</button></li>`).filter(Boolean).join('')}</ul>
  <button class="btn wide" data-act="mpstart" data-k="app">Start the ${dietWord()} plan</button>
  <button class="ghost wide" data-act="mpstart" data-k="own">Start with an empty plan</button></section>
  ${listed ? '' : groceries()}${healthNote}`;
}
const stopButton = () => `<div class="row del"><button class="ghost danger" data-act="mpstop">${isArmed('mpstop') ? 'Tap again to stop the plan' : 'Stop the plan'}</button></div>`;
const pausedHtml = () => `<section class="card mpstart"><h2>Your plan is paused</h2>
  <p class="note">Paused ${onDay(S.mealplan!.off!)}. It is kept as it was, with every change you made.</p>
  <button class="btn wide" data-act="mpresume">Resume the plan</button>${stopButton()}</section>
  ${groceries()}`;

export const planHtml = () => (!S.mealplan ? startHtml() : !following() ? pausedHtml() : V.week ? weekHtml() : dayHtml());

// ---------- its settings ----------
sheetView('mpset', () => {
  const p = S.mealplan;
  if (!p || p.off) return { title: 'Plan settings', body: '<p class="empty">You have no meal plan at the moment.</p>' };
  return {
    title: 'Plan settings',
    sub: `Every dish is sized for your ${fmt(S.targets.kcal)} calories a day`,
    body: `<h3 class="eh">How you eat</h3>${seg('mpdiet', DIETS.map((d) => [d.v, d.label]), dietOf(S.profile ?? {}), 'How you eat').replace('class="seg"', 'class="seg eats"')}
  ${leaveOutHtml()}
  <h3 class="eh">Meals you leave open</h3>${seg('mpfill', [['app', 'The app’s dish'], ['own', 'Nothing']], p.own ? 'own' : 'app', 'Meals you leave open')}
  <p class="note">Dishes you chose yourself stay as they are.</p>
  <button class="ghost wide mppause" data-act="mppause">Pause the plan</button>
  <p class="note">A paused plan keeps your changes until you resume it. Stopping ends it for good. Your food log stays as it is either way.</p>${stopButton()}`,
  };
});

/** After a change to the plan as a whole. `part`: where Meals opens from now on. */
function changed(part?: 'plan' | 'explore') {
  if (part) S.prefs.meals = part;
  save();
  render(true);
}
act({
  mpstart(k) {
    if (S.mealplan) return;
    startPlan(k === 'own');
    resetPlanView();
    haptic('success');
    changed('plan');
    if (typeof window !== 'undefined') window.scrollTo?.(0, 0);
    toast(k === 'own' ? 'Your plan is empty. Add dishes to it one by one.' : 'Your plan starts today');
  },
  mppause() {
    if (!following()) return;
    pausePlan();
    closeSheet();
    haptic('tap');
    changed('explore');
    toast('Plan paused');
  },
  mpresume() {
    if (!S.mealplan?.off) return;
    resumePlan();
    resetPlanView();
    haptic('tap');
    changed('plan');
    toast('Your plan is on again');
  },
  mpstop() {
    const again = () => (sheet === 'mpset' ? drawSheet('mpset', '[data-act="mpstop"]') : drawTab('meals', '[data-act="mpstop"]'))();
    if (!S.mealplan || !arm('mpstop', again)) return;
    stopPlan();
    closeSheet();
    resetPlanView();
    changed('explore');
    toast('Plan stopped. Your food log is as it was.');
  },
  mpset: () => openSheet('mpset'),
  mpdiet(k) {
    const d = DIETS.find((x) => x.v === k);
    if (!d || !S.profile) return;
    S.profile.diet = d.v;
    haptic('tap');
    changed();
    renderSheet();
  },
  mpfill(k) {
    fillPlan(k === 'app');
    haptic('tap');
    changed();
    renderSheet();
  },
  mpday(k) {
    V.date = k === today() ? '' : k;
    V.off = Math.max(0, Math.floor(daysBetween(today(), k) / 7));
    V.week = false;
    render(true);
  },
  mpweek() {
    V.week = true;
    render(true);
  },
  mpshift(k) {
    V.off = Math.min(AHEAD, Math.max(0, V.off + +k));
    render(true);
  },
  pdish(k) {
    const d = plannedDish(day(), k as Slot);
    if (d) openDish(d.name, k as Slot, day());
  },
  plog(k) {
    const slot = k as Slot,
      d = plannedDish(day(), slot);
    // Never for a day to come, never a second time, and not on top of other food: the opened dish asks about that.
    if (!d || day() > today() || loggedFor(day(), slot)) return;
    if (alreadyThere(day(), slot)) return openDish(d.name, slot, day());
    logDishTo(day(), slot, d);
  },
  padd: (k) => openPick(day(), k as Slot),
});
