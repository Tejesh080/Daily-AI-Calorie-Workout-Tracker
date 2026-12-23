import { emptyState } from '../illustrations';
import { isBigText } from '../textscale';
import { S, act, go, openSheet, render, renderSheet, save, sheetView, tab, toast, view } from '../app';
import { copyEntries, dayEst, dayGaps, dayKcal, dayLog, dayTotals, firstDay, isGymSession, logPlanMeal, peekDay, planFactor, planIndexFor, planMeal, programme, sessionName, totals, weekLogged, trainedDates, trainedLine, wEntries } from '../logic';
import { hasGap, microTargets, shownAmount, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, moveOf, type Entry, type Slot } from '../state';
import { DAYS, LOCALE, addDays, backSvg, clamp, clock12, dayLabel, daysBetween, dowOf, esc, fmt, nice, onDay, plusSvg, today } from '../util';
import { openLog, openSwap } from './food';
import { entryName } from '../foods';
import { listNames } from '../names';
import { mealRows } from './foodlog';
import { dishBox, dishCount } from './dish';
import { byMeal, mealLines } from '../dish';
import { EDIT_DAYS_BACK } from '../entryedit';
import { macroFacts, nutrientFacts, nutrientSeries, pickedDay } from '../foodlog';
import { openEntry } from './edit';
import { microRows } from './micro';
import { logged, undoable } from '../feedback';
import { haptic } from '../native';
import { reduced, rollDigits, scrollBehavior, stillDigits, tw, twAttr } from '../motion';
import { CAL_C, tabTapPlan, amountText, calArcs, clampDay, dayButtonLabel, doneNote, headDate, latestWeight, macroOver, nudgeMeals, nutrientRings, mealIdeas, nextMealBudget, numEms, ringOff, ringState, stripEnd, trainToday, unhidePlan, weekStrip, weightSpark } from './todaybits';
import { aboutMinutes, exCount } from '../session';
import { stepGoal, stepsDone, stepsOf, stepsShown } from '../steps';
import { checkIn, checkinMini, todayCheckIn } from './checkin';
import { crossing, playCrossing } from './crossing';
import { openMealMove } from './mealmove';
import { openSteps } from './steps';
import { setWaterDay } from './water';
import { atGoal, goalDate } from '../trend';
import { GLASS, mlText, waterDone, waterGoal, waterOf } from '../water';
import { openSaveMeal } from './savemeal';
import { openWeight } from './weight';
import { NO_BAR, rangeSeg, seg } from './statblock';

// ---------- drawing ----------

const PLATES: Record<Slot, string> = {
  b: '<circle cx="25" cy="28" r="10" fill="#E9C46A"/><circle cx="22" cy="25" r="1.4" fill="#C99A3F"/><circle cx="34" cy="35" r="10" fill="#EDCB76" stroke="#FFFFFF" stroke-width="1.2"/><circle cx="36" cy="32" r="1.3" fill="#C99A3F"/><circle cx="44" cy="22" r="7" fill="#FBFAF6" stroke="#E2DDD2" stroke-width="1.2"/><path d="M14 40c3 6 9 9 15 8" fill="none" stroke="#F2D35B" stroke-width="4" stroke-linecap="round"/>',
  l: '<circle cx="22" cy="24" r="11" fill="#E7C79A"/><circle cx="26" cy="30" r="11" fill="#EBCDA3" stroke="#FFFFFF" stroke-width="1.2"/><circle cx="42" cy="25" r="9" fill="#9C5A2C"/><circle cx="40" cy="23" r="1.6" fill="#C98A52"/><circle cx="44" cy="27" r="1.6" fill="#C98A52"/><circle cx="41" cy="42" r="6.5" fill="#FBFAF6" stroke="#E2DDD2" stroke-width="1.2"/><circle cx="25" cy="44" r="3.2" fill="#8DBF5A"/><circle cx="30" cy="46" r="2.8" fill="#A6CE73"/>',
  s: '<circle cx="25" cy="27" r="11" fill="#F6F1E4" stroke="#E2DACB" stroke-width="1.4"/><circle cx="25" cy="27" r="7.5" fill="#FBF7EC"/><path d="M33 38c4-6 11-7 15-3-4 1-6 4-7 9-3-1-6-3-8-6Z" fill="#F28C38"/><path d="M28 44c4-3 10-3 13 1-4 0-6 2-8 5-2-1-4-3-5-6Z" fill="#F39A4E"/>',
  d: '<circle cx="23" cy="35" r="11" fill="#FBF8F1" stroke="#ECE6DA" stroke-width="1"/><circle cx="41" cy="24" r="9" fill="#E8A93A"/><circle cx="39" cy="22" r="2" fill="#F2C266"/><circle cx="40" cy="42" r="8" fill="#B8743A"/><circle cx="38" cy="40" r="1.8" fill="#79B04A"/><circle cx="42" cy="43" r="1.8" fill="#79B04A"/>',
};
export const plate = (s: Slot, on: boolean) =>
  `<svg class="plate${on ? '' : ' off'}" viewBox="0 0 64 64" aria-hidden="true"><circle class="pb" cx="32" cy="31" r="28"/><circle class="rim" cx="32" cy="31" r="22"/>${PLATES[s]}</svg>`;
/** A meal's picture: its plate on a small square, like a photo thumbnail. */
export const thumb = (s: Slot, on = true) => `<span class="mthumb">${plate(s, on)}</span>`;
const tick = (cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`.replace('<svg', `<svg class="${cls}"`);
const plus = plusSvg.replace('<svg', '<svg style="width:18px;height:18px;stroke:currentColor;stroke-width:2.4;fill:none;stroke-linecap:round"');

// ---------- which day is shown ----------
let picked: string | null = null;
/** The day Today is showing: today, unless another day was picked from the week strip or the food log. */
export const viewDay = () => clampDay(picked, today());
/** Show another day on Today (null or today's date goes back to today). */
export function showDay(d: string | null) {
  picked = d && d !== today() ? d : null;
}
/** The day newly logged food goes to: the day being looked at on Today, and today everywhere else. */
export const logDay = () => (tab === 'today' ? viewDay() : today());
// Leaving Today goes back to today, so food is never logged to an old day by accident later.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1).split('?')[0];
    if (h && h !== 'today') {
      picked = null;
      unfolded.clear();
    }
  });

// ---------- a quiet morning ----------
/** A day with no food logged: Today shows it quietly, with one open meal and the rest folded. */
export const quietDay = (d: string) => !(peekDay(d)?.e.length ?? 0);
/** Nothing logged on any day yet: the very first day. */
const nothingLogged = () => !Object.values(S.days).some((x) => x?.e?.length);
/** The meal that fits the clock on today, breakfast on any other day. */
const openSlot = (d: string): Slot => (d === today() ? slotNow() : 'b');
/** Folded meals the person has opened, kept only while Today is shown. */
const unfolded = new Set<string>();
/** Fold every meal again (used when Today is left, and by tests). */
export const foldAll = () => unfolded.clear();
/** Open a folded meal on the day being shown. */
export const unfoldMeal = (s: Slot, d = viewDay()) => void unfolded.add(d + s);
const isFolded = (d: string, s: Slot) => quietDay(d) && s !== openSlot(d) && !unfolded.has(d + s);

/** A tap on a tab link or the Settings gear. On the tab you are already on it scrolls to the top (and Today goes back to today). */
export function onTabTap(k: string) {
  const plan = tabTapPlan(k, tab, viewDay(), today());
  if (plan.resetDay) {
    showDay(null);
    render(true);
  }
  if (plan.scroll) window.scrollTo({ top: 0, behavior: scrollBehavior() });
}

export function weekHtml(d: string) {
  const t = today(),
    days = weekStrip(t, stripEnd(d, t)),
    T = S.targets.kcal;
  const btns = days
    .map((w, i) => {
      const missed = !w.before && !w.isToday && !w.logged;
      const label = dayButtonLabel(w);
      const id = `wk${i}`;
      const cls = `${w.date === d ? 'now' : ''}${w.isToday ? ' tdy' : ''}`;
      return `<button class="${cls}" data-act="wkday" data-k="${w.date}" aria-pressed="${w.date === d}" aria-label="${label}"><span class="wl" data-l="${w.letter}"></span><span class="r"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="tr${missed ? ' miss' : ''}" cx="18" cy="18" r="15"/><circle class="fg${w.kcal > T * 1.05 ? ' over' : ''}" cx="18" cy="18" r="15" ${twAttr(id)} style="${tw(id, 'stroke-dashoffset', ringOff(94.25, w.kcal, T), '94.25')}"/></svg>${w.day}</span></button>`;
    })
    .join('');
  // One tap opens the phone's own date picker (an invisible date input over the chip, as the log sheet's Another day does).
  const min = firstDay(t) > addDays(t, -EDIT_DAYS_BACK) ? firstDay(t) : addDays(t, -EDIT_DAYS_BACK);
  const cal = `<svg class="wkcal" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>`;
  return `<div class="wk" role="group" aria-label="Week">${btns}<label class="wkpick">${cal}<span class="sr">Pick a day</span><input type="date" name="wkpick" aria-label="Pick a day" min="${min}" max="${t}" value=""></label></div>`;
}

/** A date chosen with the picker: show that day on Today. A blank or out-of-range pick changes nothing. */
export function pickWeekDay(value: string): boolean {
  const k = pickedDay(value, today());
  if (!k) return false;
  showDay(k);
  return true;
}
if (typeof document !== 'undefined')
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | null;
    if (t?.name === 'wkpick' && pickWeekDay(t.value)) {
      render(true);
    }
  });

/** Protein, carbs and fat across the foot of the calorie card, each with its thin bar, from the first day on. They open the Macros sheet. */
function macroCols(d: string) {
  const T = S.targets,
    tot = dayTotals(d);
  const mac = (label: string, key: NKey, max: number, c: string) => {
    const x = val(tot, key),
      ov = macroOver(key, x, max),
      id = `t-${key}`,
      hit = key === 'protein' && max > 0 && Math.round(x) >= max;
    return `<span class="mc"><em>${label}${hit ? '<svg class="ptick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span class="sr"> target reached</span>' : ''}</em><span class="num"><b${ov ? ' class="ov"' : ''}>${Math.round(x)}</b> <span class="of">/ ${max}&nbsp;g</span></span><i class="track"><i ${twAttr(id)} style="--c:${ov ? 'var(--over)' : c};${tw(id, 'width', clamp((x / (max || 1)) * 100, 0, 100).toFixed(1) + '%', '0%')}"></i></i></span>`;
  };
  return `<button class="nmac" data-act="nutri" data-k="m">${mac('Protein', 'protein', T.protein, 'var(--pro)')}${mac('Carbs', 'carbs', T.carbs, 'var(--carb)')}${mac('Fat', 'fat', T.fat, 'var(--fat)')}<span class="sr">. Open the food behind these numbers</span></button>`;
}

/**
 * The calorie card: what is left, the ring of what was eaten, then protein, carbs and fat. It opens the food log. Over
 * the target it is red, and the moment today goes over it is shown once (src/views/crossing.ts): what the card said
 * before (`.hwas`) lies on top of what it says now.
 */
export function heroHtml(d: string, isToday: boolean) {
  const T = S.targets,
    k = dayKcal(d),
    left = T.kcal - k,
    over = left < 0,
    a = calArcs(k, T.kcal),
    n = fmt(Math.abs(left)),
    was = isToday ? crossing(d, over, { left: n, eaten: fmt(k), eatenArc: a.eaten, leftArc: a.left }) : null;
  // Today counts down what is left; another day shows what was eaten.
  const head = isToday
    ? `<span class="hnum num"><span class="big" style="--w:${numEms(n)}" aria-hidden="true">${rollDigits('kc', n)}</span><span class="sr">${n}</span><small> kcal ${over ? 'over' : 'left'}</small></span>${was ? `<span class="hnum num hwas" aria-hidden="true"><span class="big" style="--w:${numEms(was.left)}">${stillDigits(was.left)}</span><small> kcal left</small></span>` : ''}
   <small class="num">${fmt(T.kcal)}&nbsp;kcal target</small>`
    : `<span class="hnum num"><span class="big" style="--w:${numEms(fmt(k))}" aria-hidden="true">${rollDigits('kc', fmt(k))}</span><span class="sr">${fmt(k)}</span><small> kcal eaten</small></span>
   <small class="num">${quietDay(d) ? 'Nothing logged this day' : `${n} ${over ? 'over' : 'under'} your ${fmt(T.kcal)}&nbsp;kcal target`}</small>`;
  // The ring says what the number beside it does not: what was eaten today, or how much of the target that was.
  const inRing = isToday ? `<b class="num">${fmt(k)}</b><small>eaten</small>` : `<b class="num">${Math.round((k / (T.kcal || 1)) * 100)}%</b><small>of target</small>`;
  // The arcs begin half a tick before the top, where one tick stands in the middle, so each ends between two ticks. The
  // marker has the card's own colour around it, so it stands clear of the ticks beside it.
  const pip = a.mark ? `<g transform="rotate(-3.75 56 56)"><g class="pip" ${twAttr('rp')} style="${tw('rp', 'transform', `rotate(${a.turn}deg)`, 'rotate(0deg)')}"><path class="pg" d="M91 56h21"/><path d="M92 56h19"/></g></g>` : '';
  const ring = `<span class="cring" aria-hidden="true"><svg viewBox="0 0 112 112"><mask id="ticks" maskUnits="userSpaceOnUse" x="0" y="0" width="112" height="112"><circle class="tk" cx="56" cy="56" r="46"/><circle class="tq" cx="56" cy="56" r="46"/></mask><g mask="url(#ticks)"><g transform="rotate(-3.75 56 56)"><circle class="t" cx="56" cy="56" r="46"/><circle class="l" cx="56" cy="56" r="46" ${twAttr('rl')} style="${tw('rl', 'stroke-dashoffset', a.left, String(CAL_C))}"/><circle class="e${a.over ? ' over' : ''}" cx="56" cy="56" r="46" ${twAttr('rk')} style="${tw('rk', 'stroke-dashoffset', a.eaten, String(CAL_C))}"/>${over ? `<circle class="o" cx="56" cy="56" r="46" ${twAttr('ro')} style="${tw('ro', 'stroke-dashoffset', a.more, String(CAL_C))}"/>` : ''}${was ? '<circle class="s" cx="56" cy="56" r="46"/>' : ''}</g></g>${pip}</svg><span class="c">${inRing}</span>${was ? `<span class="c hwas"><b class="num">${was.eaten}</b><small>eaten</small></span>` : ''}</span>`;
  return `<section class="card hero${over ? ' over' : ''}${was?.cls ?? ''}"${was ? ` style="${was.style}"` : ''}><i class="hhot" aria-hidden="true" ${twAttr('hot')} style="${tw('hot', 'opacity', a.light, '0')}"></i><h2 class="sr">Calories</h2>
  <button class="htop" data-act="foodlog"><span class="sr">Open the food log. </span><span class="ct">Calories</span><span class="hl">${head}</span>${ring}<span class="hgo" aria-hidden="true">Food log${chev}</span></button>
  ${macroCols(d)}</section>`;
}

/**
 * The three macro rows with what is left or over, as shown in the Macros sheet. Left and over are worked out from
 * the whole grams beside them. Protein is a minimum, so past its target it keeps its colour and reads "past target".
 */
function macroRows(d: string) {
  const T = S.targets,
    tot = dayTotals(d),
    gaps = dayGaps(d);
  const row = (label: string, key: NKey, max: number, c: string) => {
    const x = val(tot, key),
      diff = max - Math.round(x);
    const id = `m-${key}`;
    const over = macroOver(key, x, max),
      past = diff < 0 && !over,
      n = Math.round(Math.abs(diff));
    return `<div class="mrow${over ? ' over' : past ? ' past' : ''}"><div class="mh"><span><b>${label}</b><small class="num">${n} g ${over ? 'over' : past ? 'past target' : 'left'}</small></span><span class="of num"><b>${Math.round(x)}</b> of ${max} g</span></div>
   <div class="track"><i ${twAttr(id)} style="--c:${c};${tw(id, 'width', clamp((x / (max || 1)) * 100, 0, 100).toFixed(1) + '%', '0%')}"></i></div></div>`;
  };
  // A food logged as calories only has none of the three. Said once, with the reason, not "at least" on every row.
  const open = (['protein', 'carbs', 'fat'] as NKey[]).filter((k) => hasGap(gaps, k));
  const note = open.length ? `<p class="note">There may be more: for some foods the ${listNames(open)} ${open.length > 1 ? 'aren’t' : 'isn’t'} known.</p>` : '';
  return `${row('Protein', 'protein', T.protein, 'var(--pro)')}${row('Carbs', 'carbs', T.carbs, 'var(--carb)')}${row('Fat', 'fat', T.fat, 'var(--fat)')}${note}`;
}

// Macros and Nutrients each open the numbers for the day with the food behind them underneath:
// one tap changes a food, or add one for that day.
let nutriMode: 'm' | 'n' = 'm';
// The chart at the top of each sheet: which nutrient, and over a week, a month or three months.
let nRange: 7 | 30 | 90 = 7;
const nKey: Record<'m' | 'n', NKey> = { m: 'protein', n: 'fibre' };
const NKEYSETS: Record<'m' | 'n', [NKey, string, string][]> = {
  m: [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']],
  n: [['fibre', 'Fibre', 'g'], ['sugar', 'Sugar', 'g'], ['satfat', 'Saturated fat', 'g'], ['sodium', 'Sodium', 'mg']],
};
// The chart's bars take the nutrient's colour, as on the rest of Today; the other nutrients are grey.
const TREND_COLOR: Partial<Record<NKey, string>> = { kcal: 'var(--eaten)', protein: 'var(--pro)', carbs: 'var(--carb)', fat: 'var(--fat)' };
/** What to aim for with a nutrient, and whether it is a target to reach or a limit to stay under. */
function aimFor(key: NKey): { v: number; limit: boolean } | null {
  const T = S.targets;
  if (key === 'kcal') return { v: T.kcal, limit: false };
  if (key === 'protein') return { v: T.protein, limit: false };
  if (key === 'carbs') return { v: T.carbs, limit: false };
  if (key === 'fat') return { v: T.fat, limit: false };
  const m = S.profile ? microTargets(S.profile, T).find((x) => x.key === key) : null;
  return m && m.kind !== 'info' ? { v: m.v, limit: m.kind === 'max' } : null;
}
/** The chart card: average, bars for each day (or week), a line at the target, and the two switches. */
function trendCard(mode: 'm' | 'n') {
  const t = today(),
    key = nKey[mode],
    [, label, unit] = NKEYSETS[mode].find((k) => k[0] === key)!,
    name = label.toLowerCase(),
    s = nutrientSeries(key, nRange, t),
    aim = aimFor(key);
  const top = Math.max(aim?.v ?? 0, ...s.pts.map((p) => p.v ?? 0)) * 1.08 || 1;
  const weekly = nRange === 90;
  const bars = s.pts
    .map((p) => {
      const h = p.v != null ? Math.max(3, (p.v / top) * 100) : 0;
      const over = aim?.limit && p.v != null && shownAmount(p.v, unit) > shownAmount(aim.v, unit);
      const text = `${weekly ? 'Week of ' : ''}${dayLabel(p.d, t)}, ${p.v != null ? `${fmt(Math.round(p.v))} ${unit}` : p.blank ? `${name} not known` : 'nothing logged'}`;
      const bar = `<span>${h ? `<i class="${over ? 'over' : ''}" style="height:${h.toFixed(1)}%"></i>` : NO_BAR}</span>`;
      // A day opens on Today when tapped. A week is only a summary.
      return weekly ? `<span class="ntb" role="img" aria-label="${esc(text)}">${bar}</span>` : `<button class="ntb" data-act="flday" data-k="${p.d}" aria-label="${esc(text)}. Open that day">${bar}</button>`;
    })
    .join('');
  // Under the bars: the letter of each day of a week, or where a longer stretch begins and ends.
  const ends = [s.pts[0].d, s.pts[s.pts.length - 1].d];
  const axis = nRange === 7 ? s.pts.map((p) => (p.d === t ? `<b>${DAYS[dowOf(p.d)][0]}</b>` : `<span>${DAYS[dowOf(p.d)][0]}</span>`)).join('') : `<span>${nice(ends[0])}</span><span>${weekly || ends[1] === t ? 'Today' : nice(ends[1])}</span>`;
  return `<section class="card ntrend" aria-label="${label} over time">
  ${seg('nkey', NKEYSETS[mode].map(([k, l]): [string, string] => [k, l]), key, 'Nutrient')}
  <div class="nth"><div class="trow"><small>Daily average, ${name}</small>${rangeSeg('nrange', nRange)}</div><b class="num">${s.avg != null ? `${fmt(s.avg)}<small> ${unit}</small>` : `<small class="nonum">${s.logged ? 'Not known' : 'None yet'}</small>`}</b><small class="num">${aim ? `${aim.limit ? 'Limit' : 'Target'} ${fmt(aim.v)}&nbsp;${unit}, logged` : 'Logged'} ${s.logged} of ${s.total} days${s.known && s.known < s.logged ? `, ${name} known for ${s.known}` : ''}</small>${peekDay(t)?.e.length ? '<small>Today is not counted yet.</small>' : ''}</div>
  <div class="ntbars${weekly ? ' wk13' : nRange === 30 ? ' d30' : ''}" style="--c:${TREND_COLOR[key] ?? 'var(--fib)'};--t:${aim ? ((aim.v / top) * 100).toFixed(1) : '0'}%${aim ? '' : ';--tl:none'}">${bars}</div>
  <div class="ntaxis${nRange === 7 ? '' : ' ends'}" aria-hidden="true">${axis}</div></section>`;
}
/**
 * The Macros or the Nutrients sheet for the day on screen. Nutrients leads with the vitamins and minerals in their
 * groups, then the chart and the day's food; Macros with its three rows.
 */
export function nutritionSheet(mode: 'm' | 'n') {
  const d = viewDay(),
    isToday = d === today(),
    n = mode === 'n',
    m = microRows(dayTotals(d), dayGaps(d), dayEst(d));
  const es = peekDay(d)?.e ?? [];
  // The Nutrients sheet opens on its lists: the four cells it was opened from are on Today right behind it.
  const top = n ? '' : `<section class="card macros nsum" aria-label="Protein, carbs and fat">${macroRows(d)}</section>`;
  const food = `<div class="sec"><h3>${isToday ? 'Food today' : 'Food that day'}</h3><button class="link seclink" data-act="nutriadd">Add food</button></div>${
    es.length
      ? `<div class="res flms">${mealRows(es, n ? nutrientFacts : macroFacts, true)}</div>`
      : emptyState('food', `Nothing logged ${isToday ? 'yet today' : 'on this day'}.`)
  }`;
  // Vitamins and minerals in three groups, each only when it has rows: what to keep low, what is below target (the
  // furthest first), and what is at target. The notes on the numbers fold away under them.
  const group = (title: string, count: string, rows: string) => (rows ? `<div class="sec"><h3>${title}</h3>${count ? `<small>${count}</small>` : ''}</div><div class="card mgrp"><div class="micros">${rows}</div></div>` : '');
  const micros =
    n && m
      ? `${group('Keep low', '', m.low)}${group('Not enough yet', `${m.belowCount} of ${m.counted}`, m.below)}${group('Reached', `${m.onTarget} of ${m.counted}`, m.met)}<details class="mnote"><summary>About these numbers</summary><p class="note">${m.note}</p></details>`
      : '';
  return { title: n ? 'Nutrients' : 'Protein, carbs and fat', sub: isToday ? '' : esc(dayLabel(d)), body: `${top}${micros}${trendCard(mode)}${food}` };
}
sheetView('nutrition', () => nutritionSheet(nutriMode));

// ---------- dashboard tiles ----------
const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
/**
 * The nutrients in one line that opens the Nutrients sheet: what is past a limit or close to one, or that nothing is too
 * high as far as the foods say, with fibre and how many are reached under it (vitamins, but minerals and fibre too, so
 * the line says nutrients). The sheet has the full lists.
 */
export function nutritionCard(d: string) {
  if (quietDay(d)) return '';
  const tot = dayTotals(d),
    rings = nutrientRings(tot, dayGaps(d));
  if (!rings.length) return '';
  const watch = rings.filter((r) => r.limit && ringState(r));
  const fib = rings.find((r) => r.key === 'fibre'),
    vit = rings.find((r) => r.key === 'vitamins');
  // Past a limit says too much; near one says so; the full names, never "Sat fat".
  const over = watch.filter((r) => r.over),
    near = watch.filter((r) => !r.over),
    names = (rs: typeof watch) => rs.map((r) => r.name.toLowerCase()).join(' and ');
  // Food logged as calories only, or from a label without them, says nothing about salt or fat.
  const limits = rings.filter((r) => r.limit),
    blank = (r: (typeof rings)[number]) => r.gap && r.key !== 'vitamins' && !val(tot, r.key),
    unknown = limits.every(blank);
  const head = over.length ? `Too much ${names(over)}` : near.length ? `Close to the limit: ${names(near)}` : unknown ? 'Not known for what you logged' : limits.some((r) => r.gap) ? 'Nothing too high, as far as known' : 'Nothing too high';
  const st = watch.some((r) => r.over) ? ' over' : watch.length ? ' near' : '';
  const sub = unknown && !vit?.on ? 'Foods from the search list have these numbers' : [fib && !blank(fib) ? `Fibre ${fib.text} of ${fmt(fib.target)}&nbsp;g` : '', vit ? `${vit.on} of ${vit.of} nutrients reached` : ''].filter(Boolean).join(', ');
  return `<section class="card nut"><h2 class="sr">Nutrients</h2><button class="nmic nline${st}" data-act="nutri" data-k="n"><span class="ct">Nutrients</span><span class="nlt"><b>${head}</b><small class="num">${sub}</small></span>${chev}<span class="sr">. Open the food behind these nutrients</span></button></section>`;
}

/** The meal plan's dish for a meal, while the plan is on and the dish is not hidden for that day. */
const planDish = (d: string, slot: Slot) => (S.prefs.plan && !peekDay(d)?.hide?.[slot] ? planMeal(d, SLOTS.indexOf(slot)) : null);

/**
 * The next meal on Today: what it has to work with (its share of what is left), and up to two meals the person
 * really ate in that slot before that fit, each logged in one tap. The card says they are the person's own, or they
 * would read as something the app made up. The meal plan's dish stands under them, so the meal is suggested in one
 * place: its row in the list only logs it (`bare` in `mealRow()`). Nothing when no past meal fits.
 */
export function nextMealCard(d: string, slot: Slot | null) {
  if (!slot) return '';
  const b = nextMealBudget(d, slot);
  // From the day before yesterday: yesterday's meal is already one tap away in the meal's own row ("Same as yesterday").
  const ideas = mealIdeas(d, slot, b, 28, 2, 2);
  if (!ideas.length) return '';
  const rows = ideas
    .map((m) => `<button class="nmi" data-act="idea" data-k="${m.date}|${m.slot}"><span class="nmt"><b>${esc(m.name)}</b><small class="num">${fmt(m.kcal)}&nbsp;kcal, ${m.protein}&nbsp;g&nbsp;protein</small></span><span class="nmadd">Log</span></button>`)
    .join('');
  const had = ideas.length > 1 ? 'You’ve had these before, and they fit.' : 'You’ve had this before, and it fits.';
  const low = SLOT_NAME[slot].toLowerCase(),
    m = planDish(d, slot);
  const plan = m
    ? `<p class="nmor">Or from your meal plan</p><button class="nmi" data-act="plate" data-k="${slot}"><span class="nmt"><b>${esc(m.name)}</b><small class="num">${fmt(val(m.v, 'kcal'))}&nbsp;kcal, ${Math.round(val(m.v, 'protein'))}&nbsp;g&nbsp;protein</small></span><span class="nmadd">Log</span></button>
  <div class="nmacts"><button class="link" data-act="plswap" data-k="${slot}">Swap<span class="sr"> the plan ${low}</span></button><button class="link" data-act="plhide" data-k="${slot}">Hide<span class="sr"> the plan ${low} for this day</span></button></div>`
    : '';
  return `<section class="card nextm"><h2>Next: ${low}</h2><p class="nmh num">About ${fmt(b.kcal)} calories${b.protein ? ` and ${b.protein}&nbsp;g protein` : ''} left for it. ${had}</p><div class="nmis">${rows}${plan}</div></section>`;
}

/**
 * Weight, steps and water for the day being looked at: one card, a row each. The whole row is the way in: its name, the
 * number, one line of context, and the weight line or a bar at the right. Water has its glass and bottle under its row.
 */
export function habitTiles(d: string, t: string) {
  const pr = S.profile!,
    L = peekDay(d);
  const row = (act: string, name: string, num: string, unit: string, ctx: string, art: string, under = '') =>
    `<div class="lrow"><h2 class="sr">${name}</h2><button class="lgo" data-act="${act}"><span class="ltx"><span class="lnm">${name}</span><b class="lnv num">${num}${unit ? `<small> ${unit}</small>` : ''}</b>${ctx}</span><span class="lart" aria-hidden="true">${art}</span>${chev}<span class="sr">. Log or change it</span></button>${under}</div>`;
  const rolled = (id: string, n: string) => `<span aria-hidden="true">${rollDigits(id, n)}</span><span class="sr">${n}</span>`;
  const bar = (id: string, frac: number) => `<span class="prog"><i ${twAttr(id)} style="${tw(id, 'width', (frac * 100).toFixed(1) + '%', '0%')}"></i></span>`;

  const es = wEntries(S.weights).filter((e) => e[0] <= d),
    last = latestWeight(d);
  const w = weightSpark(es.slice(-14).map((e) => e[1]), pr.goalKg);
  // What is left counts from the weight on the card, or it does not add up (82.3 kg, "6.4 kg to goal" and a goal of 76).
  // The average and the pace are on Progress.
  const toGo = last && !atGoal(last.kg, pr.goalKg) ? last.kg - pr.goalKg : null;
  const gd = goalDate(es, pr.goalKg, t);
  const weight = row(
    'wopen',
    'Weight',
    rolled('wgn', (last ? last.kg : pr.startKg).toFixed(1)),
    'kg',
    `<small class="tctx">${last ? `${dayLabel(last.date, t)}, ${toGo ? `${+toGo.toFixed(1)}&nbsp;kg to goal` : 'at your goal'}` : `Start weight, ${+Math.max(0, pr.startKg - pr.goalKg).toFixed(1)}&nbsp;kg to goal`}</small>${toGo && gd.kind === 'date' ? `<small class="tgoal">${+pr.goalKg.toFixed(1)}&nbsp;kg around ${nice(gd.date, gd.date.slice(0, 4) !== t.slice(0, 4))}</small>` : ''}`,
    w
      ? `<span class="wsp"><svg viewBox="0 0 100 36" preserveAspectRatio="none"><defs><linearGradient id="wspf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="tg0"/><stop offset="1" class="tg1"/></linearGradient></defs>${w.goal != null ? `<path class="wsg" d="M0 ${((w.goal * 36) / 100).toFixed(1)}H100"/>` : ''}<path class="wsa" d="${w.area}" fill="url(#wspf)"/><path class="wsl" d="${w.line}"/></svg><i style="left:${w.end[0]}%;top:${w.end[1]}%"></i></span>`
      : '',
  );

  const goal = stepGoal(S.prefs),
    count = stepsOf(L),
    done = stepsDone(L, goal);
  // A day ticked before counts existed has no number: it shows as the goal reached.
  const steps = row('stopen', 'Steps', rolled('stn', fmt(stepsShown(L, goal))), '', `<small class="tctx num${done ? ' stdone' : ''}">${done ? 'Goal reached' : `of ${fmt(goal)}`}</small>`, bar('stp', count != null ? clamp(count / goal, 0, 1) : done ? 1 : 0));

  // Water: a glass in one tap, without opening anything; the sheet has any amount, the week and the goal.
  setWaterDay(d);
  const wg = waterGoal(S.prefs),
    wml = waterOf(L),
    wdone = waterDone(wml, wg);
  const [wnum, wunit] = wml < 1000 ? [String(wml), 'ml'] : [String(Number((wml / 1000).toFixed(2))), 'L'];
  const water = row(
    'h2oopen',
    'Water',
    rolled('wtn', wnum),
    wunit,
    `<small class="tctx num${wdone ? ' stdone' : ''}">${wdone ? `${tick()}` : ''}of ${mlText(wg)}</small>`,
    bar('wtr', clamp(wml / wg, 0, 1)).replace('class="prog"', 'class="prog wt"'),
    `<div class="wbtns"><button class="ghost" data-act="h2osub"${wml ? '' : ' disabled'} aria-label="Take away a glass, ${GLASS} ml">−</button><button class="ghost" data-act="h2oadd" data-k="${GLASS}"><span>+ Glass</span> <small>${GLASS} ml</small></button><button class="ghost" data-act="h2oadd" data-k="500"><span>+ Bottle</span> <small>500 ml</small></button></div>`,
  );
  return `<section class="card led" aria-label="Weight, steps and water">${weight}${steps}${water}</section>`;
}

/** The meal to log next, by the clock: the first empty one from the time of day on (today), else the first empty one. None when later meals are all logged. */
export function nextMealSlot(d: string, hour = new Date().getHours()): Slot | null {
  const empty = SLOTS.filter((s) => !(peekDay(d)?.e ?? []).some((e) => e.slot === s));
  if (d !== today()) return empty[0] ?? null;
  const from = SLOTS.indexOf(hour < 11 ? 'b' : hour < 15 ? 'l' : hour < 18 ? 's' : 'd');
  return empty.find((s) => SLOTS.indexOf(s) >= from) ?? null;
}

const dots = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

let more = { date: '', slot: 'b' as Slot };
/** The small sheet behind a meal's More button. */
export function openMealMore(date: string, slot: Slot) {
  more = { date, slot };
  openSheet('mealmore');
}
/** Which meal the More sheet is for (split out so it can be drawn without opening a sheet). */
export function pickMealMore(date: string, slot: Slot) {
  more = { date, slot };
}
export function mealMoreSheet() {
  const n = (peekDay(more.date)?.e ?? []).filter((e) => e.slot === more.slot).length;
  const k = more.slot;
  return {
    title: SLOT_NAME[k],
    sub: `${n} food${n === 1 ? '' : 's'} in this meal`,
    body: `<div class="card mmore"><button class="mmrow" data-act="mealmove" data-k="${k}"><b>Move or copy</b><small>To another meal, day or time</small></button>${n > 1 ? `<button class="mmrow" data-act="mealsave" data-k="${k}"><b>Save as meal</b><small>Log it again in one tap</small></button>` : ''}</div>`,
  };
}
sheetView('mealmore', mealMoreSheet);

/** One meal of the list. `bare`: the next meal card above suggests what to have, so this row only logs. */
export function mealRow(d: string, slot: Slot, i: number, bare = false) {
  const L = peekDay(d);
  // The foods in the order they were eaten, and the time of the first: the same as in the food log.
  const { es, t } = byMeal(L?.e ?? []).find((m) => m.slot === slot) ?? { es: [], t: 0 };
  const name = SLOT_NAME[slot],
    low = name.toLowerCase();
  const y = peekDay(addDays(d, -1))?.e.filter((e) => e.slot === slot) ?? [];
  const copy = !es.length && y.length ? `<button class="link" data-act="sameyday" data-k="${slot}">Same as ${d === today() ? 'yesterday' : 'the day before'} (${fmt(val(totals(y), 'kcal'))}&nbsp;kcal)</button>` : '';
  if (es.length) {
    const tot = totals(es);
    // Every food is its own button, one tap from being changed, with the amount logged under its name and
    // its calories on the right. A meal read as one is one row that opens to its foods.
    const kcal = (x: number) => `<span class="num">${fmt(x)}<span class="sr"> calories</span></span>`;
    const food = (e: Entry) => {
      const g = amountText(e);
      return `<button class="mfood" data-act="entry" data-k="${esc(e.id)}"><span class="sr">Edit </span><span class="mn">${esc(entryName(e))}${g ? `<small class="num">${g}</small>` : ''}</span>${kcal(val(e.v, 'kcal'))}</button>`;
    };
    const foods = mealLines(es)
      .map((l) => (l.dish ? dishBox(l.dish, l.es, 'day', 'mfood', `<span class="mn">${esc(l.dish.n)}<small class="num">${dishCount(l.es)}</small></span>${kcal(val(totals(l.es), 'kcal'))}`, food) : food(l.es[0])))
      .join('');
    return `<li><div class="mhd">${thumb(slot)}<div class="mtt"><h3>${name}</h3><small class="num">${clock12(t)}</small></div><span class="mtot"><b class="num">${fmt(val(tot, 'kcal'))}<span class="sbu"> kcal</span></b><small class="mpro num">${Math.round(val(tot, 'protein'))} g protein</small></span></div>
    <div class="mfoods">${foods}</div>
    <div class="macts"><button class="ghost sm" data-act="logslot" data-k="${slot}">${plus}Add food<span class="sr"> to ${low}</span></button><button class="ghost sm more" data-act="mealmore" data-k="${slot}" aria-label="More for ${low}: move, copy or save as a meal">${dots}</button></div></li>`;
  }
  // Logging your own food leads. The plan meal is a suggestion that takes one tap to accept.
  const head = emptyHead(slot, nextMealSlot(d) === slot);
  if (!bare && S.prefs.plan && !L?.hide?.[slot]) {
    const m = planMeal(d, i);
    return `<li>${head}
    <div class="sug"><small class="sugtag">Suggested</small><span class="sugd"><span class="sugt"><b>${esc(m.name)}</b><small class="num">${fmt(val(m.v, 'kcal'))}&nbsp;kcal, ${Math.round(val(m.v, 'protein'))}&nbsp;g protein</small></span></span>
    <span class="suga"><button class="ghost sm" data-act="plate" data-k="${slot}" aria-label="Log it: the plan ${low}, ${esc(m.name)}">Log it</button><button class="ghost sm" data-act="plswap" data-k="${slot}">Swap</button><button class="link sm" data-act="plhide" data-k="${slot}" aria-label="Hide the plan ${low} for this day">Hide</button></span></div>${copy ? `<div class="macts">${copy}</div>` : ''}</li>`;
  }
  // A plan meal hidden for this day can come back.
  const back = S.prefs.plan && L?.hide?.[slot] ? `<button class="link q" data-act="plshow" data-k="${slot}" aria-label="Show plan meal for ${low}">Show plan meal</button>` : '';
  return `<li>${head}${copy || back ? `<div class="macts">${copy}${back}</div>` : ''}</li>`;
}
/** The tick beside "Logged" on a plan meal on the Meals tab. */
export const checkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/></svg>';

/** The top of a meal with nothing in it: its picture and name, and the button that logs it. */
function emptyHead(slot: Slot, main: boolean) {
  return `<div class="mhd tolog">${thumb(slot)}<div class="mtt"><h3>${SLOT_NAME[slot]}</h3></div><button class="${main ? 'btn' : 'ghost'} sm" data-act="logslot" data-k="${slot}">Log ${SLOT_NAME[slot].toLowerCase()}</button></div>`;
}
/** A meal folded away on a quiet day: its name and Log button like any empty meal, and the plan's dish in grey; a tap on the dish opens it. */
export function foldedRow(d: string, slot: Slot, i: number) {
  const m = planDish(d, slot);
  if (!m) return mealRow(d, slot, i); // nothing to unfold: what it has fits in its row
  return `<li class="mfold">${emptyHead(slot, false)}<button class="mfrow" data-act="mealopen" data-k="${slot}"><span class="num">${esc(m.name)}, ${fmt(val(m.v, 'kcal'))}&nbsp;kcal<span class="sr">. Open ${SLOT_NAME[slot].toLowerCase()}</span></span>${chev}</button></li>`;
}

export function nudgeHtml(d: string, p: number) {
  const pend = nudgeMeals(d);
  if (!pend.length) return '';
  const add = pend.reduce((a, s) => a + val(planMeal(d, SLOTS.indexOf(s)).v, 'protein'), 0);
  const T = S.targets.protein;
  const reach = p < T && p + add >= T ? `, which reaches your ${T}&nbsp;g` : '';
  return `<div class="card nudge"><span>${SLOT_NAME[pend[0]]} and ${SLOT_NAME[pend[1]].toLowerCase()} from your plan add ${Math.round(add)}&nbsp;g of protein${reach}</span><button class="btn" data-act="logrest">Log both</button></div>`;
}

/**
 * The training card on Today: a workout in progress, the workout or activity done today (one tap from seeing it and
 * fixing it), or the next session on a gym day or a rest day, each with the days trained in the last seven once there
 * are any. A finished workout is never offered again the same day, which would read as if it had been lost.
 */
export function trainCard(t: string) {
  const tt = trainToday(t),
    week = trainedDates(t).size ? `<p class="note num">${trainedLine(t)}</p>` : '';
  let body: string;
  // Walkers get no workout plan they did not choose: what they did and a way to log more. Their steps are on the tile below.
  const move = moveOf(S.prefs);
  if (move === 'walk' && tt.kind !== 'active') {
    const note = tt.kind === 'done' ? doneNote(tt.s) : '';
    const did =
      tt.kind === 'done'
        ? `<h2>Done today: ${esc(sessionName(tt.s))}</h2>${note ? `<p class="note num">${note}</p>` : ''}${week}<div class="row"><button class="ghost" data-act="pastw" data-k="${esc(tt.s.id)}">See ${isGymSession(tt.s) ? 'workout' : 'activity'}</button>`
        : `<h2>Move today</h2>${week}<div class="row"><button class="ghost" data-act="qactivity">Log an activity</button>`;
    return `<div class="card">${did}<button class="ghost" data-act="stopen">Log steps</button></div></div>`;
  }
  if (tt.kind === 'active')
    body = `<h2>${esc(sessionName(tt.s))} in progress</h2><p class="note">Started ${tt.s.date === t ? '' : `${nice(tt.s.date)}, `}${new Date(tt.s.t0).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })}</p><a class="btn" href="#train">Continue workout</a>`;
  else {
    const nd = esc(tt.next),
      nds = programme().s[tt.next];
    if (tt.kind === 'done')
      body = `<h2>Done today: ${esc(sessionName(tt.s))}</h2><p class="note">${esc(doneNote(tt.s, nds.n))}</p>${week}<button class="ghost" data-act="pastw" data-k="${esc(tt.s.id)}">See ${isGymSession(tt.s) ? 'workout' : 'activity'}</button>`;
    else if (tt.kind === 'gym') {
      const est = aboutMinutes(nds.x);
      body = `<h2>${move === 'home' ? 'Workout' : 'Gym'} day: ${esc(nds.n)}</h2><p class="note">${esc(nds.t)}, ${exCount(nds.x.length)}${est ? `, ${est}` : ''}</p>${week}<button class="${nextMealSlot(t) ? 'ghost' : 'btn'}" data-act="start" data-k="${nd}">Start ${esc(nds.n)}</button>`;
    } else body = `<h2>Rest day</h2><p class="note">Next workout: ${esc(nds.n)}</p>${week}<button class="ghost" data-act="start" data-k="${nd}">Train anyway</button>`;
  }
  return `<div class="card">${body}</div>`;
}

/** The weekly check-in, short, only when it has advice to act on and was not put away for this week. */
function checkinToday(d: string) {
  const c = checkIn();
  return c && todayCheckIn(c) ? checkinMini(c, nextMealSlot(d) === null) : '';
}

export function vToday() {
  const t = today(),
    d = viewDay(),
    isToday = d === t,
    tot = dayTotals(d);
  const p = val(tot, 'protein');
  const hello = quietDay(d) && nothingLogged() ? `<li class="mhello">Nothing logged yet. Start with ${SLOT_NAME[openSlot(d)].toLowerCase()}.</li>` : '';
  const next = isToday ? nextMealSlot(d) : null,
    nextCard = nextMealCard(d, next);
  return `<section class="wrap">${weekHtml(d)}
  ${heroHtml(d, isToday)}
  ${nutritionCard(d)}
  ${nextCard}
  <h2 class="sr">Meals</h2>
  <ul class="card mlist" aria-label="Meals ${esc(onDay(d, t))}">${hello}${SLOTS.map((s, i) => (isFolded(d, s) ? foldedRow(d, s, i) : mealRow(d, s, i, !!nextCard && s === next))).join('')}</ul>
  ${isToday ? nudgeHtml(d, p) : ''}
  ${isToday ? checkinToday(d) : ''}
  ${isToday ? trainCard(t) : ''}
  ${habitTiles(d, t)}</section>`;
}

/** Slot to suggest when "Add food" is tapped without one: by time of day. */
export function slotNow(): Slot {
  const h = new Date().getHours();
  return h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd';
}

/** From this width there is room beside the date for "7 of 7 days logged"; below it the pill leaves out the days. */
const WIDE_HEAD = 400;
/** The header of Today: the day's name, its date and, on today, how many of the last 7 days have food logged. */
export function headToday() {
  const t = today(),
    d = viewDay(),
    sub = headDate(d, isBigText() ? 320 : window.innerWidth);
  if (d !== t) {
    const ago = daysBetween(d, t);
    const title = ago === 1 ? 'Yesterday' : ago <= 30 ? `${ago} days ago` : nice(d, true);
    return { sub, title, extra: `<button class="pill glass back" data-act="daytoday">${backSvg}<span class="sr">Back to </span>Today</button>` };
  }
  // Days logged in the last 7, not a streak: one missed day costs one day, so nobody starts again from zero. It says of
  // what: "7 of 7 days" alone could be anything.
  // Spoken, it begins with the words that stand on it, for people who steer the phone by voice.
  const n = S.profile ? weekLogged(d) : 0;
  const wide = window.innerWidth >= WIDE_HEAD && !isBigText();
  const pill =
    n >= 2
      ? `<button class="pill glass wkpill" data-act="wkinfo" data-k="${n}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span class="num">${n} of 7 ${wide ? 'days logged' : 'logged'}</span><span class="sr">${wide ? ' in the last week' : ', days with food in the last week'}</span></button>`
      : '';
  // The screen's name, as on every other tab; the date is the line under it.
  return { sub, title: 'Today', extra: pill };
}

view('today', vToday, playCrossing, headToday);

function logPlan(slot: Slot) {
  const d = viewDay(),
    day = planIndexFor(d);
  logPlanMeal(d, slot, day, SLOTS.indexOf(slot), planFactor(day));
}

act({
  plate(k) {
    const slot = k as Slot,
      d = viewDay();
    logged(d, () => logPlan(slot), `${SLOT_NAME[slot]} logged`, { undo: true });
    save();
    render(true);
  },
  logrest() {
    const d = viewDay(),
      pend = nudgeMeals(d);
    if (!pend.length) return;
    logged(d, () => pend.forEach(logPlan), 'Both logged', { undo: true });
    save();
    render(true);
  },
  wkday(k) {
    showDay(k);
    render(true);
  },
  wkinfo(k) {
    toast(+k === 7 ? 'You logged all of the last 7 days' : `You logged ${k} of the last 7 days. Missing a day doesn’t reset it.`);
  },
  daytoday() {
    showDay(null);
    render(true);
    window.scrollTo(0, 0);
  },
  foodlog() {
    openSheet('foodlog');
  },
  nutri(k) {
    nutriMode = k === 'n' ? 'n' : 'm';
    openSheet('nutrition');
  },
  nutriadd: () => openLog(slotNow(), viewDay()),
  nrange(k) {
    nRange = k === '30' ? 30 : k === '90' ? 90 : 7;
    renderSheet();
  },
  nkey(k) {
    if (NKEYSETS[nutriMode].some((x) => x[0] === k)) nKey[nutriMode] = k as NKey;
    renderSheet();
  },
  wopen: () => openWeight(viewDay()),
  plswap: (k) => openSwap(k as Slot, viewDay()),
  plhide(k) {
    if (!SLOTS.includes(k as Slot)) return;
    (dayLog(viewDay()).hide ??= {})[k as Slot] = 1;
    haptic('tap');
    save();
    render(true);
    toast(`${SLOT_NAME[k as Slot]} plan hidden for this day`);
  },
  plshow(k) {
    unhidePlan(viewDay(), k as Slot);
    haptic('tap');
    save();
    render(true);
  },
  logslot: (k) => openLog((k as Slot) || slotNow(), viewDay()),
  entry: (k) => openEntry(k),
  mealopen(k) {
    unfoldMeal(k as Slot);
    render(true);
    // The row tapped is gone, so focus goes to the opened meal's Log button rather than falling to the page.
    const log = document.querySelector<HTMLElement>(`.mlist [data-act="logslot"][data-k="${k}"]`);
    log?.focus({ preventScroll: true });
    if (!reduced()) log?.closest('li')?.classList.add('opened');
  },
  mealmore: (k) => openMealMore(viewDay(), k as Slot),
  mealsave: (k) => openSaveMeal(viewDay(), k as Slot),
  mealmove: (k) => openMealMove(viewDay(), k as Slot),
  // A meal from the next meal card: the foods of that past meal, logged to the same meal on the day on screen.
  idea(k) {
    const [from, slot] = k.split('|');
    if (!SLOTS.includes(slot as Slot) || !/^\d{4}-\d{2}-\d{2}$/.test(from ?? '')) return;
    const d = viewDay();
    let n = 0;
    undoable(
      d,
      () => (n = copyEntries(from, d, slot as Slot)),
      () => (n ? `Logged ${n} food${n === 1 ? '' : 's'} for ${SLOT_NAME[slot as Slot].toLowerCase()}` : ''),
    );
    if (!n) return;
    haptic('success');
    save();
    render(true);
  },
  sameyday(k) {
    const d = viewDay();
    let n = 0;
    undoable(
      d,
      () => (n = copyEntries(addDays(d, -1), d, k as Slot)),
      () => (n ? `Copied ${n} food${n === 1 ? '' : 's'} from ${d === today() ? 'yesterday' : 'the day before'}` : ''),
    );
    if (!n) return;
    haptic('success');
    save();
    render(true);
  },
  stopen: () => openSteps(viewDay()),
  goTrain: () => go('train'),
});
