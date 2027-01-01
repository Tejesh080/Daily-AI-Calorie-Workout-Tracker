import { tumbler } from '../tumbler';
import { trainTapped } from './traindays';
import { emptyPlate, mealMark, scaleOf, shoe, tube } from './things';
import { isBigText } from '../textscale';
import { ACT, act, adopted, leavers, openSheet, pulled, render, replaced, S, save, tab, view } from '../app';
import { dayGaps, dayKcal, dayTotals, findEntry, firstDay, peekDay, totals } from '../logic';
import { hasGap, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry, type Slot, type State } from '../state';
import { addDays, backSvg, clamp, daysBetween, esc, fmt, minusSvg, nice, onDay, plusSvg, today, withUnits } from '../util';
import { openLog } from './food';
import { amountShort, entryName, stepAmount } from '../foods';
import { listNames } from '../names';
import { foodLine } from './foodlog';
import { swipeTip } from './swipe';
import { healthOffer } from './healthconnect';
import { lined, mealFaces } from './dishpic';
import { dishBox, dishCount } from './dish';
import './mealphoto';
import { byMeal, mealLines } from '../dish';
import { EDIT_DAYS_BACK, applyDraft, draftOf, setGrams } from '../entryedit';
import { pickedDay } from '../foodlog';
import { openEntry, portionsOf } from './edit';
import { microDial, microList, reachedOf } from './micro';
import { atRest, rollDigits, scrollBehavior, stillDigits, tw, twAttr } from '../motion';
import { clampDay, dayButtonLabel, headDate, latestWeight, macroOver, macroTube, numEms, ringOff, stripEnd, tabTapPlan, weekStrip } from './todaybits';
import { stepGoal, stepsDone, stepsShown } from '../steps';
import { checkIn, todayCheckIn } from './checkin';
import { crossing, playCrossing } from './crossing';
import { pullDays, unroll } from '../effects';
import { openSteps } from './steps';
import { setWaterDay } from './water';
import { atGoal } from '../trend';
import { GLASS, mlText, waterDone, waterGoal, waterOf } from '../water';
import { haptic } from '../native';
import { openWeight } from './weight';
import { fullCard, homeCard } from './homecard';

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

// ---------- the four plates: which meal is open ----------
/** A day with no food logged. */
export const quietDay = (d: string) => !(peekDay(d)?.e.length ?? 0);
/** The meal whose foods are on the screen, by day, kept while Today is on screen. One at a time. */
const shown = new Map<string, Slot | null>();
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
/** Forget which meal was open: Today was left (and in tests). */
export const foldAll = () => shown.clear();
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
/** A meal that got food is open, whatever put it there. Else none is, until its plate is tapped, so water, steps and weight are in sight. */
function noticeFood(d: string) {
  if (hadOf !== S) seeDiary();
  const es = peekDay(d)?.e ?? [],
    was = had.get(d);
  es.forEach((e) => was?.get(e.id) === e.slot || shown.set(d, e.slot));
  if (!es.some((e) => e.slot === shown.get(d))) shown.delete(d);
  had.set(d, slotsOf(es));
}

/** A tap on a tab link or the Settings gear. On the tab you are already on it scrolls to the top (and Today goes back to today). */
export function onTabTap(k: string) {
  const plan = tabTapPlan(k, tab, viewDay(), today());
  if (plan.resetDay) {
    showDay(null);
    render(true);
  }
  if (plan.scroll && k === 'train') trainTapped();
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
      const cls = w.isToday ? 'tdy' : '';
      return `<button${cls && ` class="${cls}"`} data-act="wkday" data-k="${w.date}" aria-pressed="${w.date === d}" aria-label="${label}"><span class="wl" data-l="${w.letter}"></span><span class="r"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="tr${missed ? ' miss' : ''}" cx="18" cy="18" r="15"/><circle class="fg${w.kcal > T * 1.05 ? ' over' : ''}" cx="18" cy="18" r="15" ${twAttr(id)} style="${tw(id, 'stroke-dashoffset', ringOff(94.25, w.kcal, T), '94.25')}"/></svg>${w.day}</span></button>`;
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

/** Protein, carbs and fat as three tubes under the calories, from the first day on. They open the Macros sheet. */
function macroTubes(d: string) {
  const T = S.targets,
    tot = dayTotals(d);
  const mac = (label: string, key: NKey, max: number) => macroTube(label, key, val(tot, key), max, `t-${key}`);
  return `<button class="nmac" data-act="nutri" data-k="m">${mac('Protein', 'protein', T.protein)}${mac('Carbs', 'carbs', T.carbs)}${mac('Fat', 'fat', T.fat)}<span class="sr">. Open the food behind these numbers</span></button>`;
}

/**
 * The calories of the day: what is left as the largest thing on the screen, a tube that fills with what was eaten, then protein, carbs and fat.
 * It opens the food log. Past the target the liquid is red, with a line where the target was, and the moment today goes over is shown once
 * (src/views/crossing.ts): what stood there before (`.hwas`) lies on top of what stands there now.
 */
export function heroHtml(d: string, isToday: boolean) {
  const T = S.targets.kcal,
    k = dayKcal(d),
    left = T - k,
    over = left < 0,
    part = T > 0 ? k / T : 0,
    ate = `${fmt(k)} eaten`,
    // Today counts down what is left; another day shows what was eaten.
    n = fmt(isToday ? Math.abs(left) : k),
    was = isToday ? crossing(d, over, { left: n, eaten: ate, part: `${(clamp(part, 0, 1) * 100).toFixed(1)}%` }) : null;
  const words = (w: string) => `<small> calories <br>${w}</small>`;
  const number = `<span class="hnum num"><span class="big" style="--w:${numEms(n)}" aria-hidden="true">${rollDigits('kc', n)}</span><span class="sr">${n}</span>${words(!isToday ? 'eaten' : over ? 'over' : 'left')}</span>${was ? `<span class="hnum num hwas" aria-hidden="true"><span class="big" style="--w:${numEms(was.left)}">${stillDigits(was.left)}</span>${words('left')}</span>` : ''}`;
  // The line under the tube says what the number over it does not.
  const said = isToday ? ate : quietDay(d) ? 'Nothing logged' : `${fmt(Math.abs(left))} ${over ? 'over' : 'under'}`;
  return `<section class="hero${over ? ' over' : ''}${was?.cls ?? ''}"${was ? ` style="${was.style}"` : ''} data-days><h2 class="sr">Calories</h2>
  <button class="htop" data-act="foodlog"><span class="sr">Open the food log. </span><span class="hgo" aria-hidden="true">Food log${chev}</span><span class="hl">${number}</span>${tube('kct', part, 'eat', { thick: true, over, mark: over ? T / k : 0, more: was ? '<i class="eat s"></i>' : '' })}<span class="hends num"><span class="say"><span>${said}</span>${was ? `<span class="hwas" aria-hidden="true">${was.eaten}</span>` : ''}</span> <span>of ${fmt(T)}</span></span></button>
  ${macroTubes(d)}${nutrientLine(d)}</section>`;
}

/**
 * The three macro rows with what is left or over, as shown in the Macros sheet. Left and over are worked out from
 * the whole grams beside them. Protein is a minimum, so past its target it keeps its colour and reads "past target".
 */
export function macroRows(d: string) {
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
   ${tube(id, x / (max || 1), c, { over, mark: over ? max / x : 0 })}</div>`;
  };
  // A food logged as calories only has none of the three. Said once, with the reason, not "at least" on every row.
  const open = (['protein', 'carbs', 'fat'] as NKey[]).filter((k) => hasGap(gaps, k));
  const note = open.length ? `<p class="note">There may be more: for some foods the ${listNames(open)} ${open.length > 1 ? 'aren’t' : 'isn’t'} known.</p>` : '';
  return `${row('Protein', 'protein', T.protein, 'pro')}${row('Carbs', 'carbs', T.carbs, 'carb')}${row('Fat', 'fat', T.fat, 'fat')}${note}`;
}

// ---------- dashboard tiles ----------
const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
/**
 * The vitamins and minerals in one line: a small dial, and how many the day has reached, or what is past a limit or close to one. It opens
 * them. Nothing before anything was eaten.
 */
export function nutrientLine(d: string) {
  if (quietDay(d)) return '';
  const list = microList(dayTotals(d), dayGaps(d));
  if (!list.length) return '';
  const limits = list.filter((m) => m.kind === 'max'),
    // A limit is a warning also where some foods have no number: what is known is past it already.
    over = limits.filter((m) => m.state === 'over'),
    near = limits.filter((m) => m.part >= 0.9 && m.part <= 1),
    names = (ms: typeof list) => ms.map((m) => m.name.toLowerCase()).join(' and '),
    cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1),
    { on, of } = reachedOf(list);
  // Food logged as calories only, or from a label without them, says nothing about vitamins, salt or fat.
  const text = over.length
    ? `Too much ${names(over)}`
    : near.length
      ? `${cap(names(near))} ${near.length > 1 ? 'are close to their limits' : 'is close to its limit'}`
      : list.every((m) => m.state === 'unk')
        ? 'Not known for what you logged'
        : `${on} of ${of} reached<span class="sr">, nothing too high${limits.some((m) => m.gap) ? ' as far as known' : ''}</span>`;
  const st = over.length ? ' over' : near.length ? ' near' : '';
  return `<button class="nfoot${st}" data-act="nutri" data-k="n">${microDial(list, 'dt')}<span><b>Micronutrients</b><span class="sr">. </span><small>${st ? '<i class="ndot" aria-hidden="true"></i>' : ''}${text}</small></span>${chev}<span class="sr">. Open the vitamins and minerals</span></button>`;
}

/**
 * Water, steps and weight for the day on screen, each as the thing itself: a glass that a tap pours another 250 ml into, a shoe and a scale that
 * open their sheets. Under each stands what it came to and what it is out of.
 */
export function habits(d: string) {
  const pr = S.profile!,
    L = peekDay(d);
  const last = latestWeight(d),
    kg = last ? last.kg : pr.startKg,
    toGo = atGoal(kg, pr.goalKg) ? 0 : Math.abs(kg - pr.goalKg);
  const goal = stepGoal(S.prefs),
    // A day ticked before counts existed has no number: it shows as the goal reached.
    steps = fmt(stepsShown(L, goal));
  setWaterDay(d);
  const wg = waterGoal(S.prefs),
    wml = waterOf(L);
  const [wnum, wunit] = wml < 1000 ? [String(wml), 'ml'] : [String(Number((wml / 1000).toFixed(2))), 'L'];
  const num = (id: string, n: string, unit: string) => `<b class="num"><span aria-hidden="true">${rollDigits(id, n)}</span><span class="sr">${n}</span> ${unit}</b>`;
  // The tick stays with the last word: alone on a line of its own it would belong to nothing.
  const ticked = (words: string) => words.replace(/[^ ]+$/, (w) => `<span class="nw">${w}${tick()}</span>`);
  const words = (name: string, hint: string, big: string, sub: string, met = false) =>
    `<span class="sr">${name}: </span>${big}<small class="num${met ? ' stdone' : ''}">${met ? ticked(sub) : sub}</small><span class="sr">. ${hint}</span>`;
  return `<section class="things" data-flip="habits" aria-label="Water, steps and weight">
  <div class="thing water"><button class="hob pourb" data-act="h2oadd" data-k="${GLASS}" aria-label="Add a glass of water, ${GLASS} ml">${tumbler('today', wml / (wg || 1))}<span class="addc" aria-hidden="true">${plusSvg}</span></button><button class="habv" data-act="h2oopen">${words('Water', 'Open for another amount, the week and your goal', num('wtn', wnum, wunit), `of ${withUnits(mlText(wg))}`, waterDone(wml, wg))}</button></div>
  <button class="thing" data-act="stopen"><span class="hob">${shoe}</span><span class="habv">${words('Steps', 'Log or change steps', num('stn', steps, 'steps'), stepsDone(L, goal) ? 'Goal reached' : `of ${fmt(goal)}`, stepsDone(L, goal))}</span></button>
  <button class="thing" data-act="wopen"><span class="hob">${scaleOf(kg)}</span><span class="habv">${words('Weight', 'Log or change weight', num('wgn', kg.toFixed(1), 'kg'), !last ? 'Start weight' : toGo ? withUnits(`${+toGo.toFixed(1)} kg to\u00a0go`) : 'At your goal')}</span></button>
  </section>`;
}

/** Only in a week with a calorie suggestion: one quiet line to it on Progress, which puts it away for a week. */
function weekLine() {
  const c = checkIn();
  return c && todayCheckIn(c) ? `<button class="wkline" data-act="ckweek"><span>Your week has a suggestion</span>${chev}</button>` : '';
}

/**
 * What stands under an empty plate (owner, 27 December 2026: "there is no option of saying that you still haven't logged or a sentence saying log
 * your dinner for today"): the meal of this hour asks for it, one before it says that nothing is there, one after it that its time comes.
 */
export function emptyWords(d: string, slot: Slot): string {
  if (d !== today()) return 'Not logged';
  const now = slotNow();
  if (slot === now) return 'Tap to log';
  // After midnight the day has only begun, though it is snack time.
  return new Date().getHours() >= 4 && SLOTS.indexOf(slot) < SLOTS.indexOf(now) ? 'Not logged' : 'Later';
}
const mealOf = (d: string, slot: Slot) => byMeal(peekDay(d)?.e ?? []).find((m) => m.slot === slot)?.es ?? [];
/** One of the four meals: what was eaten on its plate, its name and what it came to. A tap shows its foods. An empty plate has a + and logs to it. */
export function mealPlate(d: string, slot: Slot) {
  const es = mealOf(d, slot),
    name = `<span class="pln">${SLOT_NAME[slot]}</span>`;
  if (!es.length)
    return `<li><button data-act="logslot" data-k="${slot}"><span class="pdish" aria-hidden="true">${emptyPlate}</span>${name}<span class="sr">, </span><small>${emptyWords(d, slot)}</small><span class="sr">, add food</span></button></li>`;
  return `<li><button data-act="mealopen" data-k="${slot}" aria-expanded="${shown.get(d) === slot}"><span class="pdish" aria-hidden="true">${mealFaces(es) || mealMark(slot)}</span>${name}<span class="sr">, </span><b class="num">${fmt(val(totals(es), 'kcal'))}<span class="sr"> calories</span></b></button></li>`;
}
/** What was eaten in the meal that is open: each food one tap from being changed, with a little less and a little more of it beside it. */
export function mealFoods(d: string): string {
  const slot = shown.get(d),
    es = slot ? mealOf(d, slot) : [];
  if (!slot || !es.length) return '';
  const cals = (e: readonly Entry[]) => `${fmt(val(totals([...e]), 'kcal'))}&nbsp;calories`;
  const food = (e: Entry) => {
    const name = esc(entryName(e)),
      id = esc(e.id),
      step = e.g ? `<button class="stp" data-act="eless" data-k="${id}" aria-label="Less ${name}">${minusSvg}</button><button class="stp" data-act="emore" data-k="${id}" aria-label="More ${name}">${plusSvg}</button>` : '';
    return `<button class="mfood" data-act="entry" data-k="${id}"><span class="sr">Edit </span><span class="mn">${name}<span class="sr">, </span><small class="num dots">${e.g ? `<span>${amountShort({ portions: portionsOf(e.fid) }, e.g)}<span class="sr">, </span></span>` : ''}<span>${cals([e])}</span></small></span></button>${step}`;
  };
  // A meal read as one is one row that opens to its foods.
  const foods = mealLines(es)
    .map((l) => (l.dish ? dishBox(l.dish, l.es, 'day', 'mfood', `<span class="mn">${esc(l.dish.n)}<span class="sr">, </span><small class="num dots"><span>${dishCount(l.es, '<span class="sr">, </span>')}</span><span>${cals(l.es)}</span></small></span>`, (e) => `<div class="prow">${food(e)}</div>`) : foodLine(l.es[0], food(l.es[0]))))
    .join('');
  const low = SLOT_NAME[slot].toLowerCase();
  return `<div class="served" data-flip="served" role="group" aria-label="${SLOT_NAME[slot]}"><div class="mfoods${lined(foods)}">${foods}</div><button class="ghost sm srva" data-act="logslot" data-k="${slot}">${plusSvg}Add food<span class="sr"> to ${low}</span></button>${swipeTip()}</div>`;
}
/** A little less or more of a food, from its row: a piece where it has pieces. Less than one takes it out, with Undo. */
function step(id: string, way: 1 | -1) {
  const hit = findEntry(id),
    was = hit?.e.g;
  if (!hit || !was) return;
  const g = stepAmount({ portions: portionsOf(hit.e.fid) }, was, way);
  if (g === was) return way < 0 ? ACT.swdel(id, document.body, new Event('click')) : undefined;
  const d = draftOf(hit.date, hit.e);
  setGrams(d, g);
  if (applyDraft(d, today())) return;
  haptic('tap');
  save();
  render(true);
}
/** The tick beside "Logged" on a plan meal on the Meals tab. */
export const checkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/></svg>';

export function vToday() {
  const t = today(),
    d = viewDay(),
    isToday = d === t;
  noticeFood(d);
  return `<section class="wrap">${homeCard()}${fullCard()}${healthOffer()}${weekHtml(d)}
  ${heroHtml(d, isToday)}
  ${isToday ? weekLine() : ''}
  <h2 class="sr">Meals</h2>
  <ul class="mealp" aria-label="Meals ${esc(onDay(d, t))}">${SLOTS.map((s) => mealPlate(d, s)).join('')}</ul>
  ${mealFoods(d)}
  ${habits(d)}</section>`;
}

/** Slot to suggest when "Add food" is tapped without one: by time of day. */
export function slotNow(): Slot {
  const h = new Date().getHours();
  // Before four in the morning it is the end of an evening, not breakfast.
  return h < 4 ? 's' : h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd';
}

// Back later in the day: the room of Today and the meal that asks to be logged go by the clock, and the date has not moved.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void (!document.hidden && tab === 'today' && render()));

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
/** The calories made small: a short tube and what is left. A tap goes back up to them. */
function smallCard(d: string) {
  const T = S.targets.kcal,
    k = dayKcal(d),
    left = T - k,
    over = left < 0;
  return `<button class="pill glass mini" data-act="totop" tabindex="-1" aria-hidden="true" style="visibility:hidden"><span class="tube"><i class="${over ? 'over' : 'eat'}${k ? '' : ' none'}" style="width:${(clamp(k / (T || 1), 0, 1) * 100).toFixed(1)}%"></i></span><span class="num">${fmt(Math.abs(left))}&nbsp;${over ? 'over' : 'left'}</span></button>`;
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
  wopen: () => openWeight(viewDay()),
  logslot: (k) => openLog((k as Slot) || slotNow(), viewDay()),
  entry: (k) => openEntry(k),
  // Open a meal, or close the one that is open.
  mealopen(k) {
    const d = viewDay(),
      open = shown.get(d) !== k;
    shown.set(d, open ? (k as Slot) : null);
    render(true);
    if (open) unroll(document.querySelector('.served'));
  },
  eless: (k) => step(k, -1),
  emore: (k) => step(k, 1),
  stopen: () => openSteps(viewDay()),
  totop: () => window.scrollTo({ top: 0, behavior: scrollBehavior() }),
});
