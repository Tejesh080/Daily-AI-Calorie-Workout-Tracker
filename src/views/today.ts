import { tumbler } from '../tumbler';
import { emptyState, mealMark } from '../illustrations';
import { isBigText } from '../textscale';
import { act, adopted, go, leavers, openSheet, pulled, render, renderSheet, replaced, S, sheetView, tab, view } from '../app';
import { dayEst, dayGaps, dayKcal, dayTotals, firstDay, peekDay, totals } from '../logic';
import { hasGap, microTargets, shownAmount, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry, type Slot, type State } from '../state';
import { DAYS, addDays, backSvg, clamp, dayLabel, daysBetween, dowOf, esc, fmt, nice, onDay, plusSvg, today, withUnits } from '../util';
import { openLog } from './food';
import { entryName } from '../foods';
import { listNames } from '../names';
import { foodLine, mealRows } from './foodlog';
import { lined, mealFace } from './dishpic';
import { dishBox, dishCount } from './dish';
import './mealphoto';
import { byMeal, mealLines } from '../dish';
import { EDIT_DAYS_BACK } from '../entryedit';
import { macroFacts, nutrientFacts, nutrientSeries, pickedDay } from '../foodlog';
import { openEntry } from './edit';
import { microRows } from './micro';
import { atRest, rollDigits, scrollBehavior, stillDigits, tw, twAttr } from '../motion';
import { amountText, CAL_C, calArcs, clampDay, dayButtonLabel, headDate, latestWeight, macroCol, macroOver, numEms, nutrientRings, ringOff, ringState, stripEnd, tabTapPlan, weekStrip } from './todaybits';
import { stepGoal, stepsDone, stepsOf, stepsShown } from '../steps';
import { checkIn, todayCheckIn } from './checkin';
import { crossing, playCrossing } from './crossing';
import { pullDays, unroll } from '../effects';
import { openMealMove } from './mealmove';
import { openSteps } from './steps';
import { setWaterDay } from './water';
import { atGoal } from '../trend';
import { GLASS, mlText, waterDone, waterGoal, waterOf } from '../water';
import { openSaveMeal } from './savemeal';
import { openWeight } from './weight';
import { NO_BAR, rangeSeg, seg } from './statblock';
import { movedCard } from './moved';
import { homeCard } from './homecard';

// ---------- drawing ----------

const tick = (cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`.replace('<svg', `<svg class="${cls}"`);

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
// Leaving Today goes back to today, so food is never logged to an old day by accident later. The browser's Back with a
// sheet open only closes the sheet (hashMoved()), and then Today was not left.
leavers.push((left) => {
  if (left !== 'today') return;
  picked = null;
  foldAll();
});

// ---------- the diary: which meals are open ----------
/** A day with no food logged. */
export const quietDay = (d: string) => !(peekDay(d)?.e.length ?? 0);
/** Nothing logged on any day yet: the very first day. */
const nothingLogged = () => !Object.values(S.days).some((x) => x?.e?.length);
/** The meals opened or closed, by day and meal, kept while Today is on screen. */
const shown = new Map<string, boolean>();
/** The days drawn since Today was last left. */
const drawn = new Set<string>();
/**
 * The meal each food was in, by day, when Today last looked: at start-up, and each time it drew that day. A meal that
 * holds a food it did not hold then opens, whatever added it (a log, a copy from another screen, a move, an Undo).
 */
let had = new Map<string, Map<string, Slot>>(),
  hadOf: State | null = null;
const slotsOf = (es: Entry[]) => new Map(es.map((e) => [e.id, e.slot]));
/** Looks at the whole log as it is now, so only what comes after counts as new: at start-up, and for other data. */
export function seeDiary() {
  hadOf = S;
  had = new Map(Object.entries(S.days).map(([d, x]) => [d, slotsOf(x?.e ?? [])]));
}
/** Forget which meals were open: Today was left (and in tests). */
export const foldAll = () => {
  shown.clear();
  drawn.clear();
};
// Other data (a restored backup), what came from the account and what another window of the website saved was not logged
// here: it opens nothing.
replaced.push(seeDiary);
pulled.push(seeDiary);
adopted.push((before) => {
  hadOf = S;
  for (const [d, x] of Object.entries(S.days)) {
    const here = slotsOf(before.days[d]?.e ?? []);
    for (const e of x.e) if (here.get(e.id) !== e.slot) had.set(d, (had.get(d) ?? new Map<string, Slot>()).set(e.id, e.slot));
  }
});
/** On a day's first drawing the meal eaten from last is open. A meal that got food opens too, and none closes by itself. */
function noticeFood(d: string) {
  if (hadOf !== S) seeDiary();
  const es = peekDay(d)?.e ?? [],
    was = had.get(d);
  es.forEach((e) => was?.get(e.id) === e.slot || shown.set(d + e.slot, true));
  if (!drawn.has(d)) {
    drawn.add(d);
    const last = es.reduce<Entry | null>((a, e) => (a && a.t > e.t ? a : e), null);
    if (last) shown.set(d + last.slot, true);
  }
  had.set(d, slotsOf(es));
}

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
  const mac = (label: string, key: NKey, max: number, c: string) => macroCol(label, key, val(tot, key), max, c, `t-${key}`);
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
  const ring = `<span class="cring" aria-hidden="true"><svg viewBox="0 0 112 112"><mask id="ticks" maskUnits="userSpaceOnUse" x="0" y="0" width="112" height="112"><circle class="tk" cx="56" cy="56" r="46"/></mask><g mask="url(#ticks)"><circle class="t" cx="56" cy="56" r="46"/><circle class="l" cx="56" cy="56" r="46" ${twAttr('rl')} style="${tw('rl', 'stroke-dashoffset', a.left, String(CAL_C))}"/><circle class="e${a.over ? ' over' : ''}" cx="56" cy="56" r="46" ${twAttr('rk')} style="${tw('rk', 'stroke-dashoffset', a.eaten, String(CAL_C))}"/>${over ? `<circle class="o" cx="56" cy="56" r="46" ${twAttr('ro')} style="${tw('ro', 'stroke-dashoffset', a.more, String(CAL_C))}"/>` : ''}${was ? '<circle class="s" cx="56" cy="56" r="46"/>' : ''}</g></svg><span class="c">${inRing}</span>${was ? `<span class="c hwas"><b class="num">${was.eaten}</b><small>eaten</small></span>` : ''}</span>`;
  return `<section class="card hero${over ? ' over' : ''}${was?.cls ?? ''}"${was ? ` style="${was.style}"` : ''} data-days><i class="hhot" aria-hidden="true" ${twAttr('hot')} style="${tw('hot', 'opacity', a.light, '0')}"></i><h2 class="sr">Calories</h2>
  <button class="htop" data-act="foodlog"><span class="sr">Open the food log. </span><span class="ct">Calories</span><span class="hl">${head}</span>${ring}<span class="hgo" aria-hidden="true">Food log${chev}</span></button>
  ${macroCols(d)}${nutrientLine(d)}</section>`;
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
  ${rangeSeg('nrange', nRange)}
  <div class="nth"><small>Daily average, ${name}</small><b class="num">${s.avg != null ? `${fmt(s.avg)}<small> ${unit}</small>` : `<small class="nonum">${s.logged ? 'Not known' : 'None yet'}</small>`}</b><small class="num">${aim ? `${aim.limit ? 'Limit' : 'Target'} ${fmt(aim.v)}&nbsp;${unit}, logged` : 'Logged'} ${s.logged} of ${s.total} days${s.known && s.known < s.logged ? `, ${name} known for ${s.known}` : ''}</small>${peekDay(t)?.e.length ? '<small>Today is not counted yet.</small>' : ''}</div>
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
 * The foot of the calorie card: one line on the nutrients, which opens them. It says what is past a limit or close to one,
 * or that nothing is too high as far as the foods say. The sheet has the lists. Nothing before anything was eaten.
 */
export function nutrientLine(d: string) {
  if (quietDay(d)) return '';
  const tot = dayTotals(d),
    rings = nutrientRings(tot, dayGaps(d));
  if (!rings.length) return '';
  const watch = rings.filter((r) => r.limit && ringState(r));
  const over = watch.filter((r) => r.over),
    near = watch.filter((r) => !r.over),
    names = (rs: typeof watch) => rs.map((r) => r.name.toLowerCase()).join(' and '),
    cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  // Food logged as calories only, or from a label without them, says nothing about salt or fat.
  const limits = rings.filter((r) => r.limit),
    unknown = limits.every((r) => r.gap && !val(tot, r.key as NKey));
  const text = over.length
    ? `Too much ${names(over)}`
    : near.length
      ? `${cap(names(near))} ${near.length > 1 ? 'are close to their limits' : 'is close to its limit'}`
      : unknown
        ? 'Nutrients not known for what you logged'
        : `Nutrients: nothing too high${limits.some((r) => r.gap) ? ', as far as known' : ''}`;
  const st = over.length ? ' over' : near.length ? ' near' : '';
  const dot = st ? '<i class="ndot" aria-hidden="true"></i>' : '';
  return `<button class="nfoot${st}" data-act="nutri" data-k="n"><span>${dot}${text}</span>${chev}<span class="sr">. Open the food behind these nutrients</span></button>`;
}

/** The shoe and the scale, rendered from models of our own like the glass (scripts/objects_3d.py). */
const THINGS: Record<string, string> = import.meta.glob('../objects/{shoe,scale}.webp', { eager: true, query: '?url', import: 'default' });
const shoe = `<img class="th-shoe" src="${THINGS['../objects/shoe.webp']}" alt="" width="240" height="155" draggable="false">`;
const scale = `<img class="th-scale" src="${THINGS['../objects/scale.webp']}" alt="" width="240" height="171" draggable="false">`;

/** Water, steps and weight for the day on screen in one small card: each opens its own sheet, and a glass of water takes one tap. */
export function habits(d: string) {
  const pr = S.profile!,
    L = peekDay(d);
  const last = latestWeight(d),
    kg = last ? last.kg : pr.startKg;
  const toGo = atGoal(kg, pr.goalKg) ? 0 : Math.abs(kg - pr.goalKg),
    way = pr.startKg === pr.goalKg ? +!toGo : clamp((pr.startKg - kg) / (pr.startKg - pr.goalKg), 0, 1);
  const goal = stepGoal(S.prefs),
    count = stepsOf(L),
    done = stepsDone(L, goal);
  // A day ticked before counts existed has no number: it shows as the goal reached.
  const steps = fmt(stepsShown(L, goal)),
    walked = count != null ? clamp(count / goal, 0, 1) : done ? 1 : 0;
  setWaterDay(d);
  const wg = waterGoal(S.prefs),
    wml = waterOf(L),
    wdone = waterDone(wml, wg);
  const [wnum, wunit] = wml < 1000 ? [String(wml), 'ml'] : [String(Number((wml / 1000).toFixed(2))), 'L'];
  // A step count of six figures is set smaller, or it runs out of its cell into the next.
  const num = (id: string, n: string, unit = '') => `<b class="num${n.length > 6 ? ' long' : ''}"><span aria-hidden="true">${rollDigits(id, n)}</span><span class="sr">${n}</span>${unit ? `<small> ${unit}</small>` : ''}</b>`;
  // The tick stays with the last word: alone on a line of its own it would belong to nothing.
  const ticked = (words: string) => words.replace(/[^ ]+$/, (last) => `<span class="nw">${last}${tick()}</span>`);
  const cell = (thing: string, act: string, name: string, hint: string, big: string, sub: string, met: boolean, id: string, frac: number) =>
    `<button class="habv" data-act="${act}"><span class="hob" aria-hidden="true">${thing}</span><span class="habn">${name}</span>${big}<small class="num${met ? ' stdone' : ''}">${met ? ticked(sub) : sub}</small><span class="prog" aria-hidden="true"><i ${twAttr(id)} style="${tw(id, 'width', (frac * 100).toFixed(1) + '%', '0%')}"></i></span><span class="sr">. ${hint}</span></button>`;
  return `<section class="card habits" data-flip="habits" aria-label="Water, steps and weight">
  <div class="hab water">${cell(tumbler('today', wml / (wg || 1)), 'h2oopen', 'Water', 'Open for another amount, the week and your goal', num('wtn', wnum, wunit), `of ${withUnits(mlText(wg))}`, wdone, 'wtr', clamp(wml / (wg || 1), 0, 1))}<button class="radd habp" data-act="h2oadd" data-k="${GLASS}" aria-label="Add a glass of water, ${GLASS} ml">${plusSvg}</button></div>
  <div class="hab">${cell(shoe, 'stopen', 'Steps', 'Log or change steps', num('stn', steps), done ? 'Goal reached' : `of ${fmt(goal)}`, done, 'stp', walked)}</div>
  <div class="hab">${cell(scale, 'wopen', 'Weight', 'Log or change weight', num('wgn', kg.toFixed(1), 'kg'), !last ? 'Start weight' : toGo ? withUnits(`${+toGo.toFixed(1)} kg to\u00a0goal`) : 'At your goal', false, 'wgt', way)}</div>
  </section>`;
}

/** Only in a week with a calorie suggestion: one quiet line to it on Progress, which puts it away for a week. */
function weekLine() {
  const c = checkIn();
  return c && todayCheckIn(c) ? `<button class="wkline" data-act="ckweek"><span>Your week has a suggestion</span>${chev}</button>` : '';
}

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

/** A food's calories at the right of its row. */
const kcalAt = (x: number) => `<span class="num">${fmt(x)}<span class="sr"> calories</span></span>`;
/**
 * One meal of the diary: its name, what it came to and a + to add to it. Opened, its foods, each one tap from being
 * changed, and one quiet button to move, copy or save them. An empty meal is only its name and the +.
 */
export function mealRow(d: string, slot: Slot) {
  const es = byMeal(peekDay(d)?.e ?? []).find((m) => m.slot === slot)?.es ?? [],
    name = SLOT_NAME[slot],
    low = name.toLowerCase();
  if (!es.length)
    return `<li class="dmeal" data-flip="${slot}"><h3><button class="dmt" data-act="logslot" data-k="${slot}">${mealMark(slot)}<span class="dmn">${name}</span><span class="sr">, add food</span><span class="radd" aria-hidden="true">${plusSvg}</span></button></h3></li>`;
  const open = !!shown.get(d + slot);
  const head = `<div class="dmh"><h3><button class="dmt" data-act="mealopen" data-k="${slot}" aria-expanded="${open}">${mealFace(es) || mealMark(slot)}<span class="dmn">${name}</span>${chev}<span class="dmk num">${fmt(val(totals(es), 'kcal'))}<span class="sbu"> kcal</span></span></button></h3><button class="radd" data-act="logslot" data-k="${slot}" aria-label="Add food to ${low}">${plusSvg}</button></div>`;
  if (!open) return `<li class="dmeal" data-flip="${slot}">${head}</li>`;
  const food = (e: Entry) => {
    const g = amountText(e);
    return `<button class="mfood" data-act="entry" data-k="${esc(e.id)}"><span class="sr">Edit </span><span class="mn">${esc(entryName(e))}${g ? `<span class="wsp"> </span><small class="num">${g}</small>` : ''}</span>${kcalAt(val(e.v, 'kcal'))}</button>`;
  };
  // A meal read as one is one row that opens to its foods.
  const foods = mealLines(es)
    .map((l) => (l.dish ? dishBox(l.dish, l.es, 'day', 'mfood', `<span class="mn">${esc(l.dish.n)}<span class="wsp"> </span><small class="num">${dishCount(l.es)}</small></span>${kcalAt(val(totals(l.es), 'kcal'))}`, food) : foodLine(l.es[0], food(l.es[0]))))
    .join('');
  const [more, words] = es.length > 1 ? ['mealmore', 'Move, copy or save'] : ['mealmove', 'Move or copy'];
  return `<li class="dmeal open" data-flip="${slot}">${head}<div class="mfoods${lined(foods)}">${foods}</div><div class="dacts"><button class="link" data-act="${more}" data-k="${slot}">${words}<span class="sr"> ${low}</span></button></div></li>`;
}
/** The tick beside "Logged" on a plan meal on the Meals tab. */
export const checkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/></svg>';

export function vToday() {
  const t = today(),
    d = viewDay(),
    isToday = d === t;
  noticeFood(d);
  const hello = quietDay(d) && nothingLogged() ? '<p class="mhello">Nothing logged yet. Tap + beside a meal to add food.</p>' : '';
  return `<section class="wrap">${movedCard()}${homeCard()}${weekHtml(d)}
  ${heroHtml(d, isToday)}
  ${isToday ? weekLine() : ''}
  <h2 class="sr">Meals</h2>${hello}
  <ul class="diary" aria-label="Meals ${esc(onDay(d, t))}">${SLOTS.map((s) => mealRow(d, s)).join('')}</ul>
  ${habits(d)}</section>`;
}

/** Slot to suggest when "Add food" is tapped without one: by time of day. */
export function slotNow(): Slot {
  const h = new Date().getHours();
  // Before four in the morning it is the end of an evening, not breakfast.
  return h < 4 ? 's' : h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd';
}

/** The header of Today: the day's name and its date, and on another day the way back. */
export function headToday() {
  const t = today(),
    d = viewDay(),
    sub = headDate(d, isBigText() ? 320 : window.innerWidth);
  if (d !== t) {
    const ago = daysBetween(d, t);
    const title = ago === 1 ? 'Yesterday' : ago <= 30 ? `${ago} days ago` : nice(d, true);
    return { sub, title, extra: `<button class="pill glass back" data-act="daytoday">${backSvg}<span class="sr">Back to </span>Today</button>` };
  }
  // The screen's name, as on every other tab; the date is the line under it. What is left of the day waits beside the settings until
  // the calorie card has been scrolled away (follow() in src/effects.ts). The card says it to a screen reader.
  return { sub, title: 'Today', extra: smallCard(d) };
}
/** The calorie card made small: its ring and what is left. A tap goes back up to the card. */
function smallCard(d: string) {
  const T = S.targets.kcal,
    k = dayKcal(d),
    left = T - k;
  return `<button class="pill glass mini${left < 0 ? ' over' : ''}" data-act="totop" tabindex="-1" aria-hidden="true" style="visibility:hidden"><svg viewBox="0 0 24 24"><circle class="t" cx="12" cy="12" r="9"/><circle class="e" cx="12" cy="12" r="9" style="stroke-dashoffset:${(56.55 * (1 - clamp(k / (T || 1), 0, 1))).toFixed(1)}"/></svg><span class="num">${fmt(Math.abs(left))}&nbsp;${left < 0 ? 'over' : 'left'}</span></button>`;
}
/** Whether the calorie card can be pulled to the day before or after this one, as far as the date picker goes. */
const canTurn = (by: -1 | 1) => {
  const to = addDays(viewDay(), by),
    t = today();
  return to <= t && to >= (firstDay(t) > addDays(t, -EDIT_DAYS_BACK) ? firstDay(t) : addDays(t, -EDIT_DAYS_BACK));
};
if (typeof document !== 'undefined')
  pullDays({
    has: canTurn,
    card(by) {
      const d = addDays(viewDay(), by);
      return atRest(() => heroHtml(d, d === today()));
    },
    go: (by) => canTurn(by) && pickWeekDay(addDays(viewDay(), by)) && render(true),
  });

view('today', vToday, playCrossing, headToday);

act({
  wkday(k) {
    showDay(k);
    render(true);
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
  logslot: (k) => openLog((k as Slot) || slotNow(), viewDay()),
  entry: (k) => openEntry(k),
  // Open or close a meal of the diary.
  mealopen(k) {
    const key = viewDay() + k,
      open = !shown.get(key);
    shown.set(key, open);
    render(true);
    if (open) unroll(document.querySelector(`.diary [data-act="mealopen"][data-k="${k}"]`)?.closest('li'));
  },
  mealmore: (k) => openMealMore(viewDay(), k as Slot),
  mealsave: (k) => openSaveMeal(viewDay(), k as Slot),
  mealmove: (k) => openMealMove(viewDay(), k as Slot),
  stopen: () => openSteps(viewDay()),
  goTrain: () => go('train'),
  totop: () => window.scrollTo({ top: 0, behavior: scrollBehavior() }),
});
