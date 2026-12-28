import { muscleRing, setMeter, weekBars } from './emblems';
import { openProgress } from './progress';
import { ARM_MIN_MS, S, act, arm, canKeepPlaying, closeSheet, disarm, drawSheet, drawTab, forms, go, isArmed, leavers, newDay, openSheet, render, renderSheet, replaced, save, sheet, sheetDay, sheetView, toast, view } from '../app';
import { refuse, unsay } from '../feedback';
import {
  followMove,
  deleteSession,
  finishSession,
  inProgress,
  keepSessionPlan,
  lastSets,
  leavePast,
  logActivity,
  nextDay,
  planChanged,
  progAddExercise,
  progAddSession,
  progMoveExercise,
  progMoveSession,
  progRemoveExercise,
  progRemoveSession,
  progRename,
  progSetPrescription,
  progSuperset,
  progSwapExercise,
  programme,
  choosePlan,
  sessionName,
  sessions,
  firstDay,
  isGymSession,
  trainedDates,
  trainedLine,
} from '../logic';
import { forDayLabel, pickedDay } from '../foodlog';
import { EDIT_DAYS_BACK } from '../entryedit';
import {
  MAX_MIN,
  aboutMinutes,
  addExercise,
  afterTick,
  type AfterTick,
  alternatives,
  carryWeight,
  exCount,
  exOf,
  isBodyweight,
  ownWeight,
  fillWeight,
  nextStep,
  setText,
  setsText,
  nextWeight,
  planOf,
  pairedNext,
  pairedPrev,
  removeExercise,
  restartIfStale,
  restLeft,
  restText,
  rirOf,
  sessionProgress,
  sessionSummary,
  oddSet,
  repsMissing,
  setIssue,
  swapExercise,
  tookMinutes,
  type Beside,
} from '../session';
import { flash, makeLoop, reduced, rollDigits, scrollBehavior } from '../motion';
import { TELL_WORKOUT } from '../config';
import { tellFirst } from './aifirst';
import { aiOffered } from './pro';
import { exThumb, exVisual, finishArt, movementOf, poseArt } from '../illustrations';
import type { Session, SetRow } from '../state';
import { $, DAYN, DAYS, LOCALE, addDays, dowOf, downSvg, esc, fmt, nice, num, pad, parseDate, plusSvg, tickSvg, today, upSvg, withUnits } from '../util';
import { EX, HOME_EX, LIB, PLANS, PLAN_DAYS, isTimed, planIdOf, rangeText, topOfRange, type PlanId, type Prescription } from '../data/workouts';
import { moveOf, workoutDays } from '../state';
import { typedExercise } from '../exercises';
import { stepGoal, stepWeek, stepsShown } from '../steps';
import { weekMuscleSets } from '../muscles';
import { isBarbell, plateText, warmupText } from '../plates';
import { burst, relaxMuscles, tenseMuscles } from '../effects';
import { askRestAlerts, haptic, isNative } from '../native';
import { videoSrc } from '../video';
import { numEms } from './todaybits';

const openEx = new Set<string>();
/** Finished exercises opened to full size again, as "workout id|exercise key". Kept in memory only. */
const openFin = new Set<string>();
/** Opens a finished exercise to full size, or folds it again. Returns whether it is open now. */
export function toggleFold(s: Session, k: string): boolean {
  const id = `${s.id}|${k}`;
  if (openFin.delete(id)) return false;
  openFin.add(id);
  return true;
}
/** Videos playing now. Drawn again, one starts from the beginning, with its sound: closed when Train is left and when the workout ends. */
const videoOn = new Set<string>();
const photoOn = new Set<string>();

/**
 * The element id of an exercise card. A custom exercise's key has spaces and a colon ("u:Cable fly"), which an id
 * must not have, so anything but letters, digits and "-" is written as _<hex>_. Two keys never share an id.
 */
export const exDomId = (k: string) => `ex-${k.replace(/[^A-Za-z0-9-]/g, (c) => `_${c.codePointAt(0)!.toString(16)}_`)}`;

/**
 * What to do in an exercise, as HTML: "4 sets of 5–8", or in `full` "4 sets of 5–8 reps", "3 sets of 8–12 reps each
 * leg" and, for a hold, "3 sets of 30–45 s". The numbers never split across lines.
 */
export function setsReps(sets: number, range: string, full = false) {
  const n = `${sets} set${sets === 1 ? '' : 's'}`,
    [, num, rest] = /^(\d+(?:\s*(?:–|to)\s*\d+)?)((?:\s+\D.*)?)$/.exec(rangeText(range)) ?? ['', '', rangeText(range)];
  if (!num) return `${n}${rest ? `${/^\d/.test(rest) ? ' of ' : ', '}${esc(rest)}` : ''}`; // "12, 10, 8" or "as many as you can"
  if (isTimed(range)) return `${n} of <span class="nw">${withUnits(esc(num + rest))}</span>`;
  const reps = full && !/^\s*reps?\b/i.test(rest) ? `&nbsp;rep${num === '1' ? '' : 's'}` : '';
  return `${n} of <span class="nw">${num}${reps}</span>${esc(rest)}`;
}

/** The finished workout each of the last seven days opens (by date): a gym workout if there is one, else the first by time. */
export function weekDoneIds(d: string) {
  const from = addDays(d, -6),
    ids = new Map<string, Session>();
  for (const s of sessions()) {
    if (!s.done || s.date < from || s.date > d) continue;
    const cur = ids.get(s.date);
    const better = !cur || (isGymSession(s) && !isGymSession(cur)) || (isGymSession(s) === isGymSession(cur) && (s.t0 ?? 0) < (cur.t0 ?? 0));
    if (better) ids.set(s.date, s);
  }
  return new Map([...ids].map(([k, s]) => [k, s.id]));
}

/** The last seven days ending on `d`, oldest first: done, missed or upcoming workout days, and today. */
export function trainWeek(d: string, gymDays: number[], did: Set<string>, since = '') {
  return Array.from({ length: 7 }, (_, k) => {
    const day = addDays(d, k - 6),
      i = dowOf(day),
      gym = gymDays.includes(i),
      done = did.has(day),
      missed = gym && !done && day < d && day >= since;
    return {
      i,
      date: day,
      letter: DAYS[i][0],
      day: parseDate(day).getDate(),
      now: day === d,
      cls: done ? 'did' : missed ? 'gym miss' : gym ? 'gym' : '',
      label: `${DAYN[i]}${gym ? ', workout day' : ''}${done ? ', done' : missed ? ', missed' : ''}`,
    };
  });
}

/** A gym plan (the treadmill finisher belongs to it); home workouts and walking have none. */
const gymPlan = () => moveOf(S.prefs) === 'gym';
const chevDown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const chevSvg = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** The plan the person is on, one tap from choosing another. Walkers are offered one. */
function planCard(walker: boolean) {
  const id = planIdOf(S.prog);
  const [name, about] = walker
    ? ['Add a workout plan', 'Choose a home or gym plan']
    : id
      ? [`Your plan: ${PLANS[id].name.replace(/^./, (c) => c.toLowerCase())}`, PLANS[id].about]
      : ['Your own plan', 'Changed from a built-in plan'];
  return `<h2 class="sr">${walker ? 'Workout plan' : 'Your plan'}</h2><button class="card planc" data-act="planopen"><span><span class="ct">${name}</span><small>${about}</small></span>${chevSvg}</button>`;
}

/**
 * Walking as a plan: steps today against the goal, the week's daily average, and once the person beats the goal on
 * average over at least 4 days, one tap to raise it by 1,000 (never above 20,000).
 */
export function walkCard(d: string) {
  const goal = stepGoal(S.prefs),
    past = stepWeek(d, S.days, goal).filter((w) => w.date !== d && w.n != null),
    avg = past.length ? Math.round(past.reduce((a, w) => a + (w.n ?? 0), 0) / past.length) : null,
    up = avg != null && past.length >= 4 && avg >= goal && goal < 20000 ? Math.min(20000, goal + 1000) : null;
  const days = stepWeek(d, S.days, goal).map((w) => ({ letter: DAYS[dowOf(w.date)][0], kcal: w.n, pro: false }));
  return `<div class="card hero walkc"><h2>Walking</h2>
  <div class="wkn"><b class="num">${fmt(stepsShown(S.days[d], goal))}</b><span>steps today</span></div>
  <small class="num">Goal ${fmt(goal)}${avg != null ? `. About ${fmt(avg)} a day this week.` : ''}</small>
  ${weekBars(days, goal, true)}
  ${up ? `<p class="note">You beat your goal on average this week. Try ${fmt(up)} a day.</p><button class="btn" data-act="stepup" data-k="${up}">Make ${fmt(up)} my goal</button>` : ''}
  <div class="row"><button class="ghost" data-act="stopen">Log steps</button><button class="ghost" data-act="actopen">Log a walk or sport</button></div></div>`;
}

const PLAN_IDS: PlanId[] = ['gym4', 'gym3', 'home'];
/** The plan chooser: the three built-in plans; replacing a plan the person changed takes two taps. */
export function plansSheet() {
  const id = planIdOf(S.prog),
    walker = moveOf(S.prefs) === 'walk';
  return {
    title: 'Choose a plan',
    body: `<div class="plans">${PLAN_IDS.map((k) => {
      const now = k === id && !walker;
      const armed = isArmed(`plan-${k}`);
      return `<button class="card planopt${now ? ' on' : ''}" data-act="planuse" data-k="${k}" aria-pressed="${now}"><b>${PLANS[k].name}</b><small>${armed ? 'Tap again to replace your changes' : [PLANS[k].about, PLANS[k].who].filter(Boolean).join(', ')}</small>${now ? '<span class="plnow">Current</span>' : ''}</button>`;
    }).join('')}</div>${id === null ? '<p class="note">You changed your plan. Choosing a built-in one replaces your changes, so it takes two taps.</p>' : ''}`,
  };
}
sheetView('plans', plansSheet);

export function vTrain() {
  const a = S.active ? S.lifts[S.active] : null;
  if (a) return vSession(a);
  const p = programme(),
    nd = nextDay(),
    d = today(),
    days = workoutDays(S.prefs);
  const did = trainedDates(d),
    open = weekDoneIds(d);
  const exl = (k: string) =>
    p.s[k].x.length
      ? `<ol class="exl">${p.s[k].x.map((x) => `<li>${exThumb(x[0], exOf(x[0]).n, exOf(x[0]).m, drawnOf(p.s[k].x.map((y) => y[0])))}<span>${esc(exOf(x[0]).n)}</span><span class="xs num">${setsReps(x[1], x[2])}</span></li>`).join('')}</ol>`
      : '<p class="note">No exercises yet.</p>';
  // An empty session cannot be started: the button edits it instead. The next session's is the screen's main button.
  const goBtn = (k: string, main: boolean) => {
    const cls = main ? 'class="btn" style="flex:1 1 auto"' : 'class="ghost"';
    return p.s[k].x.length
      ? `<button ${cls} data-act="start" data-k="${esc(k)}">Start ${esc(p.s[k].n)}</button>`
      : `<button ${cls} data-act="progedit" data-k="${esc(k)}">Add exercises</button>`;
  };
  const next = p.s[nd],
    est = aboutMinutes(next.x),
    nSets = next.x.reduce((a, x) => a + x[1], 0);
  const walker = moveOf(S.prefs) === 'walk';
  // How many workouts those days hold is the line under the screen's title.
  const strip = `<h2 class="sr">Last 7 days</h2>
  <div class="wk tw" role="list" aria-label="Last 7 days">${trainWeek(d, days, did, firstDay(d))
    .map((w) => {
      const id = open.get(w.date),
        s = id ? S.lifts[id] : null,
        inner = `${w.letter}<span class="r ${w.cls}">${w.cls === 'did' ? tickSvg : w.day}</span>`;
      if (!id || !s) return `<div role="listitem" class="${w.now ? 'now' : ''}" aria-label="${w.label}">${inner}</div>`;
      return `<div role="listitem" class="${w.now ? 'now' : ''} go"><button class="twb" data-act="pastw" data-k="${esc(id)}" aria-label="${DAYN[w.i]} ${nice(w.date)}, ${esc(sessionName(s))} done: open it">${inner}</button></div>`;
    })
    .join('')}</div>`;
  // Walkers: their steps first, and a strength plan only if they choose one.
  if (walker)
    return `<section class="wrap">${strip}${walkCard(d)}${planCard(true)}</section>`;
  return `<section class="wrap">${strip}${planCard(false)}
  <div class="card hero nextup"><h2>Next: ${esc(next.n)}</h2><p class="note">${esc(next.t)}</p>
  ${next.x.length ? `<p class="dkcal"><span class="hnum num"><span class="big" style="--w:${numEms(String(nSets))}">${nSets}</span><small> set${nSets === 1 ? '' : 's'}</small></span> <small class="num">${exCount(next.x.length)}${est ? `<br>${est}` : ''}</small></p>` : ''}
  <div class="row">${goBtn(nd, true)}<button class="ghost" data-act="progedit" data-k="${esc(nd)}" aria-label="Edit ${esc(next.n)}">Edit</button></div></div>
  ${TELL_WORKOUT && aiOffered() ? tellFirst() : ''}
  ${next.x.length ? `<div class="card"><h2>Exercises</h2>${exl(nd)}</div>` : ''}
  <button class="ghost wide actrow" data-act="actopen">Log a walk or sport</button>
  ${muscleCard(d)}
  <div class="sec"><h2>Coming up</h2></div>
  <div class="stack12">${p.order
    .filter((k) => k !== nd)
    .map((k) => `<details class="card sesd"><summary><span><span class="ct">${esc(p.s[k].n)}</span><small>${esc(p.s[k].t)}, ${exCount(p.s[k].x.length)}</small></span></summary>${exl(k)}<div class="row" style="margin-top:10px">${goBtn(k, false)}<button class="ghost" data-act="progedit" data-k="${esc(k)}" aria-label="Edit ${esc(p.s[k].n)}">Edit</button></div></details>`)
    .join('')}</div>
  <button class="ghost wide addwk" data-act="progadd">${plusSvg}Add a workout</button>
  <p class="note endnote">New to this, or have an injury or a health condition? Ask a trainer or physio to watch you first.</p></section>`;
}

/** Whole minutes since a workout began. It said "1 min" at once: until one has passed, nothing is shown. */
const elapsed = (t0: number, now = Date.now()) => Math.max(0, Math.floor((now - t0) / 60000));

/** How many sets of each exercise the meter showed last, to see which one was just ticked. */
let metered: { id: string; did: number[] } = { id: '', did: [] };
/** Sets done, time and what is next. Once every set is done it carries the Finish button too, so it is not at the bottom only. */
export function progressCard(s: Session) {
  const g = sessionProgress(s, planOf(s)),
    mins = s.done ? tookMinutes(s) : elapsed(s.t0), // one opened to fix it says how long it took, with no clock running
    plan = planOf(s),
    at = plan.findIndex((x) => x[0] === g.current),
    next = g.current ? `${esc(exOf(g.current).n)}${plan.length > 1 ? `, exercise ${at + 1} of ${plan.length}` : ''}` : gymPlan() ? 'the uphill walk' : 'finishing',
    all = g.total > 0 && g.done === g.total;
  const of = plan.map(([k]) => (s.ex[k] ?? []).length),
    did = plan.map(([k]) => (s.ex[k] ?? []).filter((x) => x.ok).length);
  // The bar of a set that was just ticked comes up; one drawn again with the screen does not.
  const ticked = metered.id === s.id ? did.findIndex((n, i) => n > (metered.did[i] ?? n)) : -1;
  metered = { id: s.id, did };
  return `<div class="card hero sprog">
  <div class="sp1"><b class="num">${g.done}</b><span>of ${g.total} set${g.total === 1 ? '' : 's'}</span>${mins != null && mins <= MAX_MIN ? `<span class="spt num"${s.done ? '' : ' id="spmin"'}${mins ? '' : ' hidden'}>${mins} min</span>` : ''}</div>
  <div role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${g.total}" aria-valuenow="${g.done}">${setMeter(of, did, at, ticked)}</div>
  <small>${s.done ? 'A past workout. Change what is wrong, then tap Save changes.' : all ? (gymPlan() ? 'All sets done. Finish with the walk.' : 'All sets done.') : `Up next: ${next}`}</small>${all ? `<button class="btn wide spfin" data-act="finish">${s.done ? 'Save changes' : 'Finish workout'}</button>` : ''}</div>`;
}

export function vSession(s: Session) {
  const plan = planOf(s),
    cur = s.done ? null : sessionProgress(s, plan).current; // nothing is next in one that is over
  // A workout changed from the programme can hand its list back, so the next one starts from it. Never a past one
  // opened to fix it: there it is most likely the programme that changed since.
  const keep = !s.done && planChanged(s)
    ? `<div class="card actcard" style="margin-top:12px"><span><b>You changed this workout</b></span><button class="ghost" data-act="keepplan">Keep for next time</button></div>`
    : '';
  return `<section class="wrap">
  ${progressCard(s)}
  ${plan.map((x) => exCard(s, x, x[0] === cur)).join('')}
  <button class="ghost wide exadd" data-act="exadd">${plusSvg}Add an exercise</button>
  ${keep}
  ${gymPlan() && !s.done ? '<div class="ex"><h2>To finish: walk uphill</h2><p class="exs">10 to 15&nbsp;min on the treadmill, at 10 to 12% incline and about 5&nbsp;km/h. Go easy enough to talk.</p></div>' : ''}
  <button class="btn wide sfin" data-act="finish">${s.done ? 'Save changes' : 'Finish workout'}</button>
  <div class="row del"><button class="ghost danger" data-act="discard">${isArmed('discard') ? 'Tap again to delete' : 'Delete workout'}</button></div></section>`;
}

/** The words on the demo button, and what a screen reader hears after them, so its spoken name starts with what is shown. */
export function playerText(name: string, photo: boolean, online: boolean, hasPhotos = true) {
  if (photo) return { shown: 'Start position', sr: `. Photos of ${name}, tap to hide them` };
  return { shown: online ? 'Play video' : hasPhotos ? 'Offline: tap for photos' : 'Offline: no video now', sr: `: ${name}` };
}

function player(k: string) {
  const e = exOf(k);
  const src = videoSrc(e.v, isNative());
  if (videoOn.has(k) && src)
    return `<div class="player"><iframe src="${src}" title="${esc(e.n)} technique video" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
  const pb = '<span class="pb"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg></span>';
  // No photo of it (a home exercise): the same picture to press, with its drawing.
  if (!(k in EX)) {
    const t = playerText(e.n, false, navigator.onLine, false);
    return `<button class="player draw" data-act="vplay" data-k="${esc(k)}">${poseArt(movementOf(e.n, e.m))}<span class="ph">${t.shown}</span><span class="sr">${esc(t.sr)}</span>${pb}</button>`;
  }
  const photo = photoOn.has(k);
  const t = playerText(e.n, photo, navigator.onLine);
  return `<button class="player ${photo ? 'photo' : ''}" data-act="vplay" data-k="${esc(k)}"><i class="f0" style="background-image:url(demos/${esc(k)}.jpg)"></i><i class="f1" style="background-image:url(demos/${esc(k)}.jpg)"></i><span class="ph">${t.shown}</span><span class="sr">${esc(t.sr)}</span>${photo ? '' : pb}</button>`;
}

/** Working sets per muscle group this week, against the 10 to 20 a week most people grow well on. */
function muscleCard(d: string) {
  const w = weekMuscleSets(sessions(), d);
  if (!w.length) return '';
  return `<div class="card musc"><h2>Muscles this week</h2><ul>${w.map((x) => muscleRing(x.m, x.sets)).join('')}</ul><p class="note">10 to 20 sets a week is a good amount, and a full ring is 10. A second muscle counts half.</p></div>`;
}

/** What comes after a set of an exercise in a pair: "No rest: go straight to Rope pushdown", "Then back to Biceps curl". */
function ssLine(s: Session, k: string) {
  const plan = planOf(s),
    nx = pairedNext(plan, k),
    pv = pairedPrev(plan, k);
  if (nx) return `<p class="ssl">No rest: go straight to ${esc(exOf(nx).n)}</p>`;
  if (pv) return `<p class="ssl">Then back to ${esc(exOf(pv).n)}</p>`;
  return '';
}

/** Sets that were done as a line of HTML ("62.5 kg × 8, 8, 7"); a weight never parts from its unit or its reps. */
export const setsLine = (sets: SetRow[], timed: boolean) => withUnits(esc(setsText(sets, timed))).replace(/ × /g, '&nbsp;×&nbsp;').replace(/\u00a0/g, '&nbsp;');

/** The plates line for a barbell lift: for the next set not yet done, or the last set with a weight. */
function plateLine(k: string, sets: SetRow[]) {
  if (!isBarbell(k, exOf(k).n)) return '';
  const w = sets.find((x) => !x.ok && +x.kg > 0) ?? [...sets].reverse().find((x) => +x.kg > 0);
  return w ? plateText(+w.kg) : '';
}

/** A quiet row's small label and its words: the "Plates each side: " and "Warm up: " the text starts with move to the label. */
function lineParts(text: string, prefix: string, label: string): [string, string] {
  return text.startsWith(prefix) ? [label, text.slice(prefix.length)] : ['', text];
}
/** Puts a plates or warm-up line in its row, with the label drawn from `data-l`, so a line typed over keeps its label. */
function paintLine(el: Element, text: string, prefix: string, label: string) {
  const [l, v] = lineParts(text, prefix, label);
  (el as HTMLElement).dataset.l = l;
  el.textContent = v;
}
const paintPlates = (el: Element, text: string) => paintLine(el, text, 'Plates each side: ', 'Plates per side');
const paintWarm = (el: Element, text: string) => paintLine(el, text, 'Warm up: ', 'Warm up');
const lineRow = (cls: string, text: string, prefix: string, label: string, live = false) => {
  const [l, v] = lineParts(text, prefix, label);
  return `<p class="plates ${cls} num"${live ? ' aria-live="polite"' : ''} data-l="${l}">${esc(v)}</p>`;
};

/**
 * The set just ticked, whose "reps left" question shows under it until answered or the next set is ticked. `wait`:
 * the page stayed on the question instead of moving to the next set in another exercise, so it moves on once answered.
 */
let askRir: { s: string; ex: string; i: number; wait?: boolean } | null = null;
/** The question open in this workout: it belongs to the workout it was asked in, and to a set that is still done. */
const asked = (s: Session) => (askRir?.s === s.id && s.ex[askRir.ex]?.[askRir.i]?.ok ? askRir : null);
const RIR_OPTS: [number, string][] = [
  [0, '0'],
  [1, '1'],
  [2, '2'],
  [3, '3+'],
];
/** The question under set `i` (`x`), with the answer it already has pressed when it is asked again. */
export function rirAsk(ek: string, i: number, x: SetRow) {
  const r = rirOf(x);
  return `<div class="rirq" role="group" aria-label="Set ${i + 1}: how many more reps could you have done?"><span>How many more could you do?</span>${RIR_OPTS.map(([n, t]) => `<button class="chip" data-act="setrir" data-k="${ek}|${i}|${n}" aria-pressed="${r === n}">${t}</button>`).join('')}</div>`;
}

/**
 * The set number. On a done set it is a button that asks for the reps left, again or for the first time, with an
 * answer already given under the number ("2 more"). The space keeps the words apart ("1 2 more", not "12 more").
 */
function setNo(x: SetRow, i: number, ek: string, timed: boolean) {
  if (!x.ok || timed) return `<span>${i + 1}</span>`;
  const r = rirOf(x),
    t = r == null ? '' : ` <small>${RIR_OPTS[r][1]} more</small>`;
  return `<button class="setn" data-act="rirask" data-k="${ek}|${i}"><span class="sr">Set </span>${i + 1}${t}<span class="sr">. ${r == null ? 'Say' : 'Change'} how many more you could do</span></button>`;
}

/** Warm-up sets for a barbell lift, from the first set's weight, until the first set is done. */
function warmLine(k: string, sets: SetRow[]) {
  if (!isBarbell(k, exOf(k).n) || sets.some((x) => x.ok)) return '';
  return warmupText(+(sets[0]?.kg || 0));
}

/** The muscles of an exercise in a sentence: "thighs and glutes". */
const worksWords = (m: string) => m.toLowerCase().replace(/, ([^,]+)$/, ' and $1');

/**
 * What to do the first time, in words for someone who never trained: "First time: start light. One set is 5–8 in a row.
 * Stop when you could still do 2 more." The set is left out for a range typed in words ("as many as you can").
 */
function firstTime(range: string, hold: boolean, bodyweight: boolean) {
  const n = rangeText(range).match(/^\d+(?:–\d+)?/)?.[0];
  const parts = hold
    ? [n ? `one set is one hold of ${withUnits(esc(rangeText(range)))}` : '', 'stop when you can’t keep the position']
    : [bodyweight ? '' : 'start light', n ? `one set is ${n} in a row` : '', 'stop when you could still do 2 more'];
  return `First time: ${parts.filter(Boolean).map((p, i) => (i ? p[0].toUpperCase() + p.slice(1) : p)).join('. ')}.`;
}

/** The small pictures of a workout are of one kind: where most of its exercises have no photo (at home), the plank is drawn too. */
const drawnOf = (keys: readonly string[]) => keys.filter((k) => !(k in EX)).length * 2 > keys.length;
const drawnIn = (s: Session) => drawnOf(planOf(s).map(([k]) => k));

function exCard(s: Session, [k, n, range, rest]: Prescription, isCur: boolean) {
  const e = exOf(k),
    ek = esc(k), // a key from a restored backup can hold anything, so it is escaped wherever it goes into the page
    sets = s.ex[k] ?? [],
    last = lastSets(k, s),
    tp = topOfRange(range),
    sec = isTimed(range),
    bw = isBodyweight(k);
  // The first time there is nothing to go by, so the exercise to do now says what a set is and how to pick the weight.
  let hint = isCur ? firstTime(range, sec, bw) : '';
  if (last && s.done) hint = `<span class="lastl num">The time before: ${setsLine(last, sec)}</span>`;
  else if (last) {
    // A hold reads in seconds, with the weight only when some was added: "40 s" or "10 kg × 40 s".
    const aim = nextStep(last, n, tp, sec, ownWeight(k, last));
    hint = `<span class="lastl num">Last time: ${setsLine(last, sec)}</span>${aim ? `<span class="aim">${aim}</span>` : ''}`;
    // When the advice is to add weight, one tap puts it in every set still to do.
    const kg = nextWeight(last, n, tp, sec);
    if (kg != null && sets.some((x) => !x.ok && (+x.kg || 0) < kg))
      hint += `<button class="chip" data-act="usekg" data-k="${ek}|${kg}">Use ${kg}&nbsp;kg for ${sets.some((x) => x.ok) ? 'the sets left' : 'all sets'}</button>`;
  }
  const open = openEx.has(k),
    q = asked(s),
    fin = sets.length > 0 && sets.every((x) => x.ok);
  // A finished exercise folds to its name and sets, in one button that opens it again. While its reps left question
  // is waiting for an answer it stays open, so the question is not hidden; it folds once that is answered or left.
  const opened = openFin.has(`${s.id}|${k}`);
  if (fin && !opened && q?.ex !== k)
    return `<div class="ex fin fold${isCur ? ' cur' : ''}" id="${exDomId(k)}" data-flip="${exDomId(k)}"><button class="exb" data-act="exopen" data-k="${ek}"><span class="exh"><span class="exname">${esc(e.n)}</span><span class="tgt ok">${tickSvg}Done</span></span><span class="exs num">${setsLine(sets, sec)}</span><span class="sr">. Open to change</span></button></div>`;
  // Read aloud, a card is a group with the exercise's name, and its buttons say whose they are.
  const of = (word: string) => `<span class="sr"> ${word} ${esc(e.n)}</span>`;
  return `<div class="ex${isCur ? ' cur' : ''}${fin ? ' fin' : ''}" id="${exDomId(k)}" data-flip="${exDomId(k)}" role="group" aria-labelledby="${exDomId(k)}-n"><div class="exh">${exThumb(k, e.n, e.m, drawnIn(s))}<div class="exw"><h2 id="${exDomId(k)}-n">${isCur ? '<span class="sr">Now: </span>' : ''}${esc(e.n)}</h2><p class="exs num">${setsReps(n, range, true)}${rest > 0 && !pairedNext(planOf(s), k) ? `, rest&nbsp;${withUnits(restText(rest))}` : ''}</p></div>${fin ? `<span class="tgt ok">${tickSvg}Done</span>` : ''}</div>
  ${ssLine(s, k)}${hint ? `<div class="hint${last ? ' lastt' : ''}">${hint}</div>` : ''}${!sec && isBarbell(k, e.n) ? `${lineRow('', plateLine(k, sets), 'Plates each side: ', 'Plates per side', true)}${lineRow('warm', warmLine(k, sets), 'Warm up: ', 'Warm up')}` : ''}
  <div class="sets"><div class="set seth"><span></span><span>${sec || bw ? 'kg, if any' : 'kg'}</span><span>${sec ? 'Seconds' : 'Reps'}</span><span></span></div>
  ${sets.map((x, i) => `<div class="set ${x.ok ? 'done' : ''}">${setNo(x, i, ek, sec)}<input aria-label="Set ${i + 1} weight" type="text" inputmode="decimal" autocomplete="off" maxlength="7" value="${x.kg ?? ''}" data-set="${ek}|${i}|kg"><input aria-label="Set ${i + 1} ${sec ? 'seconds' : 'reps'}" type="text" inputmode="numeric" autocomplete="off" maxlength="5" value="${x.r ?? ''}" data-set="${ek}|${i}|r" placeholder="${tp ?? ''}"><button class="chk" data-act="tickset" data-k="${ek}|${i}" aria-pressed="${!!x.ok}" aria-label="Set ${i + 1} done">${tickSvg}</button></div>${q?.ex === k && q.i === i ? rirAsk(ek, i, x) : ''}`).join('')}</div>
  <div class="row exacts" style="margin-top:10px">${e.c.length ? `<button class="ghost" data-act="form" data-k="${ek}" aria-expanded="${open}">How to${of('do')}</button>` : ''}<button class="ghost" data-act="addset" data-k="${ek}">Add set${of('to')}</button><button class="ghost" data-act="exchg" data-k="${ek}" aria-label="Change ${esc(e.n)}: swap or remove it">Change</button></div>
  ${open && e.c.length ? `<p class="note">Works your ${worksWords(e.m)}.</p>${e.v ? player(k) : exVisual(k, e.n, e.m)}<ul class="cues">${e.c.map((c) => `<li>${c}</li>`).join('')}</ul>${videoOn.has(k) ? `<button class="link" data-act="vstop" data-k="${ek}">Close video</button>` : !(k in EX) ? '' : `<button class="link" data-act="vphoto" data-k="${ek}">${photoOn.has(k) ? 'Hide photos' : 'Show photos instead'}</button>`}` : ''}${fin ? `<button class="link" data-act="exopen" data-k="${ek}">Close<span class="sr"> ${esc(e.n)}</span></button>` : ''}</div>`;
}

/** The header: the tab's name and the last seven days, or the open workout's name and when it started. */
export function trainHead() {
  const s = S.active ? S.lifts[S.active] : null;
  if (!s) return { title: 'Train', sub: trainedLine(today()) };
  const t = programme().s[s.day]?.t,
    at = new Date(s.t0).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
  return { title: sessionName(s), sub: [t, s.date === today() ? '' : nice(s.date), `started ${at}`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) };
}
view('train', vTrain, tenseMuscles, trainHead);
leavers.push((left) => void (left === 'train' && relaxMuscles()));

// ---------- rest timer ----------
// Drawn once, then only the clock and the draining bar change, so a tap on +30 s or Skip is never lost to a
// redraw mid-press.
let rest: { end: number; total: number; name: string; done?: boolean; s: string; set: string } | null = null;
let restT: number | undefined;
/** What the bar says now ("run|Squat"). It is only drawn again when that changes. */
let restSays = '';
/** Starts the rest after a set (`set`: "bench|0") of workout `s`, leading to `name`. */
function startRest(sec: number, name: string, s: string, set: string) {
  rest = { end: Date.now() + sec * 1000, total: sec, name, s, set };
  askRestAlerts();
  clearInterval(restT);
  restT = window.setInterval(drawRest, 250);
  restSays = '';
  keepRest();
  drawRest();
}
function stopRest() {
  rest = null;
  keepRest();
  drawRest();
}
/** Where the rest that is running stands on this phone: closing the app in the middle of one lost its clock, and the workout was back without it. */
const REST = 'cutto90.rest';
function keepRest() {
  if (!rest) return dropRest();
  try {
    localStorage.setItem(REST, JSON.stringify(rest));
  } catch {
    // No room or no storage: the clock runs as long as the app is open.
  }
}
function dropRest() {
  try {
    localStorage.removeItem(REST);
  } catch {
    // No storage, so nothing is kept in it.
  }
}
/** Whether a rest still belongs to something: its workout is the one in progress, and the set it followed is ticked. */
function restStands(r: NonNullable<typeof rest>): boolean {
  const s = S.active === r.s ? S.lifts[r.s] : null,
    [ex, i] = cut(r.set, 1);
  return !!s && !s.done && !!s.ex[ex]?.[+i]?.ok;
}
/** The rest that was running when the app was closed, picked up at start-up. True while it still runs: the app shows it, and no notification has to. */
export function resumeRest(now = Date.now()): boolean {
  let r: typeof rest = null;
  try {
    r = JSON.parse(localStorage.getItem(REST) ?? 'null');
  } catch {
    // Not readable: there is none.
  }
  if (rest) return false;
  if (!r || !(r.end > now && r.end - now <= r.total * 1000) || typeof r.name !== 'string' || typeof r.set !== 'string' || !restStands(r)) {
    keepRest(); // over, or of something that is gone
    return false;
  }
  rest = r;
  clearInterval(restT);
  restT = window.setInterval(drawRest, 250);
  drawRest();
  return true;
}
/** After an exercise was swapped, removed or added, or a set added: the rest leads to what really comes next. */
function renameRest(s: Session) {
  if (rest?.s !== s.id) return;
  const t = afterTick(s, planOf(s), cut(rest.set, 1)[0], false);
  if (!t.to && !gymPlan()) return stopRest();
  rest.name = t.name;
  keepRest();
  drawRest();
}
replaced.push(stopRest); // signed out, everything deleted or a backup restored: it is not this person's any more
/** The rest that is still running, for the alert shown while the app is in the background. */
export const restNow = () => rest;
function drawRest() {
  const el = $('#restbar')!;
  // Gone with its workout (deleted here or on another phone, or a backup restored), and 20 seconds after it ended.
  if (rest && (S?.active !== rest.s || restLeft(rest, Date.now()).left < -20)) {
    rest = null;
    keepRest();
  }
  document.body.classList.toggle('resting', !!rest);
  if (!rest) {
    el.innerHTML = restSays = '';
    clearInterval(restT);
    return;
  }
  const { left, frac } = restLeft(rest, Date.now()),
    says = `${left <= 0 ? 'go' : 'run'}|${rest.name}`,
    same = says === restSays;
  restSays = says;
  if (left <= 0) {
    if (!same) el.innerHTML = `<div class="rest go" role="status"><b>Go</b><span class="rl">Rest over. Next: ${esc(rest.name)}.</span><button data-act="restskip">Close</button></div>`;
    if (!rest.done) dropRest();
    if (!rest.done) haptic('alert'); // a long buzz you feel with the phone in a pocket, as before; it follows the haptics setting
    rest.done = true;
    return;
  }
  const clock = `${Math.floor(left / 60)}:${pad(left % 60)}`;
  const live = same ? el.querySelector<HTMLElement>('.rest:not(.go)') : null;
  if (live) {
    live.querySelector('b')!.textContent = clock;
    live.style.setProperty('--f', frac.toFixed(3));
    return;
  }
  el.innerHTML = `<div class="rest" role="timer" aria-label="Rest timer" style="--f:${frac.toFixed(3)}"><i class="rbar" aria-hidden="true"></i><b>${clock}</b><span class="rl">Next: ${esc(rest.name)}</span><button data-act="restadd">+30 s</button><button data-act="restskip">Skip</button></div>`;
}
if (typeof document !== 'undefined') {
  // The minutes on the session card tick while the screen is open.
  setInterval(() => {
    const m = $('#spmin');
    const s = S?.active ? S.lifts[S.active] : null;
    if (!m || !s) return;
    m.textContent = `${elapsed(s.t0)} min`;
    m.hidden = !elapsed(s.t0);
  }, 20000);
  // The start and end photos swap while one is on screen. The interval exists only then: it is cleared when the
  // photo leaves the page, in the background and with reduced motion.
  const slides = makeLoop(1300, {
    has: () => !!document.querySelector('.player.photo'),
    hidden: () => document.hidden,
    tick: () =>
      document.querySelectorAll('.player.photo').forEach((d) => {
        d.classList.toggle('alt');
        const p = d.querySelector('.ph');
        if (p) p.textContent = d.classList.contains('alt') ? 'End position' : 'Start position';
      }),
  });
  if (typeof MutationObserver === 'function' && document.body) {
    new MutationObserver(slides.sync).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', slides.sync);
    slides.sync();
  }
}

// ---------- finish summary ----------
let lastDone: string | null = null;
/** The finish summary of a workout that was told in one's own words (src/views/tell.ts). */
export function showDone(id: string) {
  lastDone = id;
  openSheet('done');
}
const trophy =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/></svg>';
/** The sheet after Finish workout: a drawing, the numbers, this week's circles and any personal bests. */
export function doneSheet(s: Session | null) {
  if (!s) return { title: 'Workout saved', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const t = programme().s[s.day]?.t,
    out = sessionSummary(s, sessions(), planOf(s), Date.now());
  const stats = [
    ['sets', String(out.sets), out.sets === 1 ? 'set' : 'sets'],
    ...(s.t1 != null && out.minutes <= MAX_MIN ? [['min', String(out.minutes), out.minutes === 1 ? 'minute' : 'minutes']] : []),
    // Weight times reps, for workouts with weights. A home workout of bodyweight sets has none to show.
    ...(out.volume > 0 ? [['kg', fmt(out.volume), 'kg in total']] : []),
  ];
  const of = planOf(s).map(([k]) => (s.ex[k] ?? []).filter((x) => x.ok).length).filter((n) => n > 0);
  const days = workoutDays(S.prefs),
    did = trainedDates(s.date);
  const week = `<div class="wk tw finwk" role="list" aria-label="Last 7 days">${trainWeek(s.date, days, did, firstDay(s.date))
    .map((w) => `<div role="listitem" class="${w.now ? 'now' : ''}" aria-label="${w.label}">${w.letter}<span class="r ${w.cls}">${w.cls === 'did' ? tickSvg : w.day}</span></div>`)
    .join('')}</div><p class="note finnote">${trainedLine(s.date)}</p>`;
  const prs = out.prs.length
    ? `<div class="card prs"><h3>${trophy}New personal best${out.prs.length > 1 ? 's' : ''}</h3><ul>${out.prs.map((r) => `<li><span>${esc(exOf(r.k).n)}</span><b class="num">${setText({ kg: r.kg, r: r.r, ok: 1 }, !!r.timed)}</b></li>`).join('')}</ul><p class="note">A best is more weight, more reps or a longer hold than before.</p></div>`
    : '';
  return {
    title: `${esc(sessionName(s))} done`,
    sub: `${t ? `${esc(t)}, ` : ''}${nice(s.date)}`,
    body: `<div class="finart" aria-hidden="true">${finishArt()}</div>
  <div class="card hero fslab"><div class="dstats" style="--n:${stats.length};--w:${Math.max(...stats.map(([, v]) => numEms(v)))}">${stats.map(([id, v, l]) => `<div><b class="num"><span aria-hidden="true">${rollDigits(`fin-${id}`, v)}</span><span class="sr">${v}</span></b><small>${l}</small></div>`).join('')}</div>${setMeter(of, of)}</div>
  ${week}${prs}<button class="btn wide" data-act="closesheet">Done</button>`,
  };
}
sheetView('done', () => doneSheet(lastDone ? S.lifts[lastDone] : null));

// ---------- another activity: a walk, a run, a sport, a home workout ----------
const ACTIVITIES = ['Walk', 'Run', 'Cycle', 'Cricket', 'Badminton', 'Football', 'Swim', 'Yoga', 'Home workout'];
let actDate = '';
newDay.push((was, left) => (actDate = sheetDay(actDate, was, left)));
/** Opens the activity sheet for a day: today from Train, the day being looked at from the + menu. */
export function openActivity(date = today()) {
  actDate = date;
  openSheet('activity');
}
/** The activity sheet for a day, saying which day when it is not today. */
export function activitySheet(date: string, t = today()) {
  const day = forDayLabel(date, t);
  return {
    title: 'Log an activity',
    sub: day || undefined,
    body: `<form data-form="actsave" class="form" novalidate><div class="full"><small id="actq">What did you do?</small><div class="chips wrapc" role="group" aria-labelledby="actq">${ACTIVITIES.map((a) => `<button type="button" class="chip" data-act="actpick" data-k="${a}">${a}</button>`).join('')}</div><input name="name" maxlength="40" required autocomplete="off" placeholder="Or type your own" aria-labelledby="actq"></div>
    <label>Minutes<input name="min" type="text" inputmode="numeric" maxlength="3" required autocomplete="off" placeholder="e.g. 45"></label>
    <label>Day<input name="date" type="date" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${esc(date)}" required></label>
    <button class="btn wide full">Save</button></form>`,
  };
}
sheetView('activity', () => activitySheet(actDate || today()));

forms({
  actsave(f) {
    const d = new FormData(f);
    const date = pickedDay(String(d.get('date') || ''), today());
    if (!date) return refuse('Pick a day in the last year, up to today', '[name="date"]');
    const min = Number(String(d.get('min') || '').trim());
    const a = logActivity(date, String(d.get('name') || ''), min);
    if (!a) return refuse('Give it a name and the minutes, from 1 to 600');
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast(`${a.name} logged, ${a.min} min`);
  },
});

// ---------- changing this workout: swap, remove or add an exercise ----------
/** The exercise being changed, or null when one is being added. */
let chg: string | null = null;

/** Sets already done on an exercise of a workout. Removing or swapping the exercise deletes them. */
const doneSets = (s: Session, k: string | null) => (k ? (s.ex[k] ?? []).filter((x) => x.ok).length : 0);

/**
 * The body of a sheet for picking an exercise, shared by a workout in progress and the programme editor. The
 * short choices come first: exercises for the same muscles, your own by name, and removing it. The library of
 * every other exercise is last, since it is long.
 */
function exchangeBody(plan: Prescription[], changing: string | null, acts: { to: string; drop: string; own: string }, dropLabel: string, done = 0) {
  const have = new Set(plan.map((x) => x[0]));
  const home = moveOf(S.prefs) === 'home';
  const alts = changing ? alternatives(changing, home).filter((k) => !have.has(k)) : [];
  // The ones that need no equipment come first for people who train at home.
  const rest = Object.keys(home ? { ...HOME_EX, ...EX } : LIB).filter((k) => !have.has(k) && !alts.includes(k));
  const lost = done === 1 ? '1 done set' : `${done} done sets`;
  // A row waiting for its second tap says so in place of the muscles it works, in the colour of a delete button.
  const row = (k: string) =>
    `<button class="ri to" data-act="${acts.to}" data-k="${k}"><b>${LIB[k].n}</b>${isArmed(`${acts.to}|${k}`) ? `<small class="armed">Tap again to swap and delete ${lost}</small>` : `<small>${LIB[k].m}</small>`}${chevSvg}</button>`;
  const list = (title: string, ks: string[]) => (ks.length ? `<p class="note" style="margin:12px 0 0">${title}</p><div class="res">${ks.map(row).join('')}</div>` : '');
  const ownArmed = isArmed(acts.own);
  const own = `<form data-form="${acts.own}" class="form exownf" novalidate><label class="full">${alts.length ? 'Or type your own' : 'Type your own'}<input name="name" maxlength="40" autocomplete="off" placeholder="e.g. Cable fly"></label><button class="ghost wide full${ownArmed ? ' danger' : ''}">${ownArmed ? `Tap again to swap and delete ${lost}` : 'Use this exercise'}</button></form>`;
  // The only exercise of a workout cannot be removed, only swapped.
  const canDrop = !!changing && plan.length > 1;
  const drop = canDrop ? `<div class="row del"><button class="ghost danger" data-act="${acts.drop}">${isArmed(acts.drop) ? `Tap again to remove it${done ? ` and ${lost}` : ''}` : dropLabel}</button></div>` : '';
  const how = canDrop ? 'Removing or swapping it' : 'Swapping it';
  const warn = done ? `<p class="warn" style="margin-top:0">${done === 1 ? `1 set done. ${how} deletes that set.` : `${done} sets done. ${how} deletes them.`}</p>` : '';
  return `${warn}${list('These work the same muscles. Tap one to use it instead.', alts)}${own}${drop}${list(alts.length ? 'All the others' : 'Or tap one', rest)}`;
}

/**
 * The sheet for changing or adding an exercise in the workout in progress.
 */
export function exchangeSheet(s: Session, changing: string | null) {
  return {
    title: changing ? `Change ${esc(exOf(changing).n)}` : 'Add an exercise',
    sub: changing ? 'Only this workout changes' : 'It goes at the end of this workout',
    body: exchangeBody(planOf(s), changing, { to: 'exto', drop: 'exdrop', own: 'exown' }, 'Remove from this workout', doneSets(s, changing)),
  };
}

/**
 * Whether removing or swapping exercise `k` may go ahead. With sets done it takes a second tap on the same button
 * (`key`): the first arms it, and the button says what will go.
 */
export const sureToLose = (s: Session, k: string | null, key: string) => !doneSets(s, k) || arm(key, drawSheet('exchange', '[data-act="exto"],[data-act="exdrop"],.exownf button'));

sheetView('exchange', () => {
  const s = cur();
  if (!s) return { title: 'Change exercise', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  return exchangeSheet(s, chg);
});

/** Swaps in or adds the chosen exercise, starting from the weight used last time if there is one. */
function useExercise(k: string) {
  const s = cur();
  if (!s) return;
  const was = chg;
  const ok = was ? swapExercise(s, was, k) : addExercise(s, k);
  if (!ok) return refuse('That exercise is already in this workout');
  const last = lastSets(k, s);
  if (last) s.ex[k].forEach((row, i) => (row.kg = last[Math.min(i, last.length - 1)].kg ?? ''));
  renameRest(s);
  save();
  closeSheet();
  render(true);
  haptic('tap');
  toast(was ? `Swapped for ${exOf(k).n}` : `Added ${exOf(k).n}`);
  setTimeout(() => document.getElementById(exDomId(k))?.scrollIntoView({ block: 'center', behavior: scrollBehavior() }), 120);
}

forms({
  exown(f) {
    const k = typedExercise(String(new FormData(f).get('name') || ''));
    if (!k) return refuse('Type the name of the exercise');
    const s = cur();
    if (!s) return;
    if (planOf(s).some((x) => x[0] === k)) return refuse('That exercise is already in this workout');
    if (sureToLose(s, chg, 'exown')) useExercise(k);
  },
});

// ---------- editing the programme ----------
/** The session the edit sheet is working on. */
let progEdit = '';
/** The exercise being changed in the programme sheet, or null when one is being added. */
let pchg: string | null = null;

/**
 * The sheet for editing one session of the programme: its name, its exercises with their sets, reps and rest,
 * and its place in the rotation. Every change is saved at once, so there is nothing to lose on closing.
 */
/** The exercise that is open in the editor, by its key: one at a time. */
let pexOpen = '';
/** What a plan asks for in an exercise, in one line: "4 sets of 5–8, rest 2.5 min". Of two done together, the first says what comes next. */
export function pexSays([, sets, reps, rest, ss]: Prescription, next?: Prescription) {
  return `${setsReps(sets, reps)}, ${ss === 1 && next ? `then straight to ${esc(exOf(next[0]).n)}` : rest > 0 ? `<span class="nw">rest ${withUnits(restText(rest))}</span>` : 'no rest after it'}`;
}
export function progSheet(k: string) {
  const p = programme(),
    ses = p.s[k];
  if (!ses) return { title: 'Edit workout', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const i = p.order.indexOf(k);
  // The one exercise of a new workout is open: there is nothing else to look at.
  const at = ses.x.length === 1 ? ses.x[0][0] : pexOpen;
  const rows = ses.x
    .map((x, j) => {
      const [key, sets, reps, rest, ss] = x;
      const e = exOf(key),
        ek = esc(key),
        nx = ses.x[j + 1];
      const last = ses.x.length - 1;
      const pair = nx ? `<button class="link sslink" data-act="xpair" data-k="${ek}" aria-pressed="${ss === 1}">${ss === 1 ? `No rest before ${esc(exOf(nx[0]).n)}. Undo` : `No rest before the next one<span class="sr">: ${esc(e.n)} and ${esc(exOf(nx[0]).n)}</span>`}</button>` : '';
      const open = key === at,
        row = `<div class="pex${open ? ' on' : ''}${ss === 1 ? ' ss' : ''}"><button class="pexo" data-act="pexopen" data-k="${ek}" aria-expanded="${open}"><span><b>${esc(e.n)}<span class="sr">, exercise ${j + 1} of ${ses.x.length}</span></b><small class="num">${pexSays(x, nx)}</small></span>${chevDown}</button>`;
      if (!open) return `${row}</div>`;
      return `${row}<div class="pexb"><div class="pexf">
      <label>Sets<input type="number" inputmode="numeric" min="1" max="20" value="${sets}" data-prog="${ek}|sets" aria-label="Sets of ${esc(e.n)}"></label>
      <label>Reps<input type="text" maxlength="20" value="${esc(reps)}" data-prog="${ek}|reps" aria-label="Rep range for ${esc(e.n)}" placeholder="8-12"></label>
      <label>Rest (sec)<input type="number" inputmode="numeric" min="0" max="600" step="15" value="${rest}" data-prog="${ek}|rest" aria-label="Rest seconds after ${esc(e.n)}"></label>
    </div>
    <div class="pexa"><button class="ghost" data-act="pexchg" data-k="${ek}" aria-label="Change ${esc(e.n)}: swap or remove it">Change</button><button class="rbtn" data-act="xmove" data-k="${ek}|-1" ${j === 0 ? 'disabled' : ''} aria-label="Move up: ${esc(e.n)} earlier">${upSvg}</button><button class="rbtn" data-act="xmove" data-k="${ek}|1" ${j === last ? 'disabled' : ''} aria-label="Move down: ${esc(e.n)} later">${downSvg}</button></div>${pair}</div></div>`;
    })
    .join('');
  return {
    title: esc(ses.n),
    sub: `Workout ${i + 1} of ${p.order.length}`,
    body: `<div class="progedit">
    <form data-form="prename" class="form stgoal" novalidate><label>Name<input name="name" maxlength="40" autocomplete="off" value="${esc(ses.n)}" required></label><button class="ghost">Save name</button></form>
    ${ses.x.length ? '' : '<p class="note" style="margin:12px 0 0">No exercises yet. Add the first one below.</p>'}${rows}
    <button class="ghost wide exadd" data-act="pexadd" style="margin-top:10px">${plusSvg}Add an exercise</button>
    ${p.order.length > 1 ? `<div class="row exacts" style="margin-top:14px"><button class="ghost" data-act="smove" data-k="-1"${i === 0 ? ' disabled' : ''}>Move earlier<span class="sr">: ${esc(ses.n)}</span></button><button class="ghost" data-act="smove" data-k="1"${i === p.order.length - 1 ? ' disabled' : ''}>Move later<span class="sr">: ${esc(ses.n)}</span></button></div>` : ''}
    ${p.order.length > 1 ? `<div class="row del"><button class="ghost danger" data-act="progsdel">${isArmed('progsdel') ? 'Tap again to remove this workout' : 'Remove this workout'}</button></div>` : ''}
    <p class="note" style="margin:12px 0 0">Changes start from your next workout. Past workouts stay as they were.</p>
  </div>`,
  };
}
sheetView('prog', () => progSheet(progEdit));

/** The sheet for swapping, removing or adding an exercise of a programme session. */
function progExchangeSheet() {
  const ses = programme().s[progEdit];
  if (!ses) return { title: 'Change exercise', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  return {
    title: pchg ? `Change ${esc(exOf(pchg).n)}` : 'Add an exercise',
    sub: pchg ? `${esc(ses.n)} changes from the next workout` : `It goes at the end of ${esc(ses.n)}`,
    body: exchangeBody(ses.x, pchg, { to: 'pexto', drop: 'pexdrop', own: 'pexown' }, 'Remove from this workout'),
  };
}
sheetView('pexchange', progExchangeSheet);

/** Swaps in or adds the chosen exercise to the programme session being edited. */
function useProgExercise(k: string) {
  const was = pchg;
  const ok = was ? progSwapExercise(progEdit, was, k) : progAddExercise(progEdit, k);
  if (!ok) return refuse('That exercise is already in this workout');
  pexOpen = k; // open, because its sets and reps are what comes next
  save();
  openSheet('prog'); // replaces the picker, so the edited list is straight away in front of the finger
  $('#sheet .pex.on')?.scrollIntoView?.({ block: 'nearest' });
  render(true); // and the Train screen behind it stays true, so closing the sheet shows the change
  haptic('tap');
  toast(was ? `Swapped for ${exOf(k).n}` : `Added ${exOf(k).n}`);
}

act({
  progedit(k) {
    progEdit = k;
    renamed = '';
    pexOpen = '';
    disarm('progsdel');
    openSheet('prog');
  },
  progadd() {
    const k = progAddSession();
    progEdit = k;
    pexOpen = '';
    disarm('progsdel');
    save();
    openSheet('prog');
    render(true); // the new session's card appears on the Train screen behind the sheet
    toast('Workout added. Give it a name and exercises.');
  },
  keepplan() {
    const s = cur();
    if (!s || !keepSessionPlan(s)) return refuse('That workout is no longer in your plan');
    save();
    render(true);
    haptic('success');
    toast('Kept for your next workout');
  },
  /** Opens an exercise to its boxes, and closes the one that was open. One with a number that cannot be stays, with the reason under it. */
  pexopen(k) {
    const wrong = $<HTMLElement>('#sheet .pexf [aria-invalid]');
    if (wrong) return wrong.focus();
    pexOpen = pexOpen === k ? '' : k;
    renderSheet();
    const row = $('#sheet .pex.on');
    row?.lastElementChild?.classList.add('opened');
    row?.scrollIntoView?.({ block: 'nearest', behavior: scrollBehavior() });
  },
  xpair(k) {
    if (!progSuperset(progEdit, k)) return;
    haptic('tap');
    save();
    renderSheet();
    render(true);
  },
  xmove(k) {
    const i = k.lastIndexOf('|');
    const dir = k.slice(i + 1) === '-1' ? -1 : 1;
    if (!progMoveExercise(progEdit, k.slice(0, i), dir as -1 | 1)) return;
    save();
    renderSheet();
    render(true);
  },
  smove(k) {
    if (!progMoveSession(progEdit, (+k === -1 ? -1 : 1) as -1 | 1)) return;
    save();
    renderSheet();
    render(true);
  },
  progsdel() {
    if (!arm('progsdel', drawSheet('prog', '[data-act="progsdel"]'))) return;
    const name = programme().s[progEdit]?.n ?? 'The workout';
    if (!progRemoveSession(progEdit)) return refuse('This workout is in progress. Finish it first.');
    save();
    closeSheet();
    render(true);
    toast(`${name} removed`);
  },
  pexchg(k) {
    pchg = k;
    disarm('pexdrop');
    openSheet('pexchange');
  },
  pexadd() {
    pchg = null;
    openSheet('pexchange');
  },
  pexto: (k) => useProgExercise(k),
  pexdrop() {
    if (!pchg || !arm('pexdrop', drawSheet('pexchange', '[data-act="pexdrop"]'))) return;
    const name = exOf(pchg).n;
    if (!progRemoveExercise(progEdit, pchg)) return refuse('A workout keeps at least one exercise');
    pchg = null;
    save();
    openSheet('prog');
    render(true);
    toast(`${name} removed from this workout`);
  },
});

const NO_NAME = 'Type a name for this workout';
/** The workout that was renamed by leaving the box, until "Save name" has said so. */
let renamed = '';
forms({
  prename(f) {
    const n = String(new FormData(f).get('name') || ''),
      was = programme().s[progEdit]?.n;
    if (!progRename(progEdit, n)) return refuse(NO_NAME);
    // The tap on the button left the box first, and that has renamed it already. A name nobody changed is no news.
    const changed = renamed === progEdit || programme().s[progEdit].n !== was;
    renamed = '';
    if (!changed) return;
    save();
    renderSheet(); // the sheet's title shows the new name
    render(true); // and so does the card behind it
    haptic('success');
    toast('Workout renamed');
  },
  pexown(f) {
    const k = typedExercise(String(new FormData(f).get('name') || ''));
    if (!k) return refuse('Type the name of the exercise');
    useProgExercise(k);
  },
});

// The name, sets, reps and rest in the programme sheet are saved when the box is left. On values a workout cannot
// use, the sheet is drawn again, which puts back what was there.
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (sheet !== 'prog') return;
    if (t.name === 'name' && t.form?.dataset.form === 'prename') {
      // Changed where it is: drawing the sheet again would swallow the tap that left the box.
      const was = programme().s[progEdit]?.n,
        changed = progRename(progEdit, t.value);
      // An empty box stays empty and says so. It took the old name back, and "Save name" then said "Workout renamed".
      if (!changed) return refuse(NO_NAME, t);
      const n = programme().s[progEdit]?.n ?? '';
      t.value = n;
      if (n !== was) renamed = progEdit;
      unsay();
      const h = $('#sheet-t');
      if (h) h.textContent = n;
      save();
      render(true);
      return;
    }
    if (!t.dataset?.prog) return;
    const i = t.dataset.prog.lastIndexOf('|');
    const key = t.dataset.prog.slice(0, i);
    const row = t.closest('.pex');
    if (!row) return;
    const inputs = [...row.querySelectorAll<HTMLInputElement>('[data-prog]')];
    const valOf = (f: string) => inputs.find((el) => el.dataset.prog!.endsWith(`|${f}`))?.value ?? '';
    // An empty box is not a rest of 0 seconds.
    const sets = Math.round(num(valOf('sets')) ?? NaN),
      rest = Math.round(num(valOf('rest')) ?? NaN);
    if (!progSetPrescription(progEdit, key, sets, valOf('reps'), rest)) {
      // What was typed stays, with the reason under it: it is not saved until it can be read.
      const f = !(sets >= 1 && sets <= 20) ? 'sets' : !(rest >= 0 && rest <= 600) ? 'rest' : 'reps';
      return refuse(f === 'sets' ? 'Use 1 to 20 sets' : f === 'rest' ? 'Use 0 to 600 seconds of rest' : 'Type the reps like 8-12, or 30-45 s for a hold', inputs.find((el) => el.dataset.prog!.endsWith(`|${f}`)));
    }
    unsay();
    const x = programme().s[progEdit]?.x ?? [],
      j = x.findIndex((e) => e[0] === key),
      says = row.querySelector('.pexo small');
    if (says && x[j]) says.innerHTML = pexSays(x[j], x[j + 1]);
    save();
    render(true); // the card behind the sheet shows the session, so keep it true
  });
}

// ---------- actions ----------
function startSession(day: string) {
  const ses = programme().s[day];
  if (!ses?.x.length) {
    // An empty session from the person's own programme: take them to the editor to fill it.
    progEdit = day;
    disarm('progsdel');
    openSheet('prog');
    return;
  }
  const d = today();
  const ex: Session['ex'] = {};
  for (const [k, n] of ses.x) {
    const last = lastSets(k);
    ex[k] = Array.from({ length: n }, (_, i) => ({ kg: last ? last[Math.min(i, last.length - 1)].kg ?? '' : '', r: '', ok: 0 }));
  }
  let id = `${d}-${day}`,
    i = 2;
  while (S.lifts[id]?.done) id = `${d}-${day}-${i++}`;
  // The workout is given the name and the exercises it starts with, so later programme edits never change it.
  if (!S.lifts[id]) S.lifts[id] = { id, day, date: d, ex, name: ses.n, plan: ses.x.map((x): Prescription => [...x]), t0: Date.now(), done: 0 };
  S.active = id;
  haptic('press');
  save();
  go('train');
  window.scrollTo({ top: 0 });
}
const cur = () => (S.active ? S.lifts[S.active] : null);
/** Sets whose tick was taken off again, as "workout id|exercise|set": reps left in one do not count at the finish. */
const unticked = new Set<string>();
/** Sets whose reps came from the tick and were not typed, so taking the tick off empties them again. */
const filled = new Set<string>();
// Leaving Train closes a video, and a past workout that was opened to fix it: it was finished all along, and its changes are saved.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    if (/^#train\b/.test(location.hash)) return;
    videoOn.clear();
    if (S && leavePast()) save();
  });
/** A small pop on the set just ticked; the row is new after render, so it is found again by its key. */
const popTick = (k: string) => {
  const el = reduced() ? null : document.querySelector(`#view .chk[data-act="tickset"][data-k="${CSS.escape(k)}"]`);
  flash(el);
  flash(el?.closest('.set'));
  burst(el);
};
/** Scrolls `el` just into view, as little as it takes; the stylesheet keeps it clear of the tab bar and the rest bar. */
const reveal = (el: Element | null | undefined, block: ScrollLogicalPosition = 'nearest') => el?.scrollIntoView({ block, behavior: scrollBehavior() });
/**
 * After a tick: on to the superset partner's card, or the next set to do, or once every set is done the Finish
 * button. While the reps-left question waits for an answer (`t.wait`) it is kept in view instead.
 */
const moveOn = (t: AfterTick) => {
  if (t.wait) reveal($('#view .rirq'));
  else if (t.jump && t.to) reveal(document.getElementById(exDomId(t.to)), 'start');
  else if (t.show) reveal($(`#view .chk[data-act="tickset"][data-k="${CSS.escape(t.show.join('|'))}"]`)?.closest('.set'));
  else reveal($('#view .sfin'));
};

act({
  actopen: () => openActivity(),
  planopen: () => openSheet('plans'),
  planuse(k) {
    if (!(k in PLANS)) return;
    const id = k as PlanId,
      now = planIdOf(S.prog);
    if (now !== null) haptic('tap');
    else if (!arm(`plan-${id}`, drawSheet('plans', `[data-act="planuse"][data-k="${id}"]`))) return;
    choosePlan(id);
    // As many workout days as the plan is meant for, or a 3-day plan would read "0 of 4 workouts". Days the person
    // picked stay when there are as many; someone who walked until now never picked any.
    const days = PLAN_DAYS[id] ?? (moveOf(S.prefs) === 'walk' ? [0, 2, 4] : null),
      moved = !!days && days.length !== S.prefs.gymDays.length;
    if (moved) S.prefs.gymDays = [...days];
    // Choosing a plan is choosing how to move: walkers who pick one start training.
    S.prefs.move = id === 'home' ? 'home' : 'gym';
    const protein = followMove();
    save();
    closeSheet();
    render(true);
    toast(`Your plan is now ${PLANS[id].name}${moved ? `. Workout days: ${days.map((i) => DAYS[i]).join(', ')}` : ''}${protein ? `. Protein target: ${protein} g` : ''}`);
  },
  stepup(k) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < 1000 || n > 20000) return;
    S.prefs.stepGoal = n;
    haptic('tap');
    save();
    render(true);
    toast(`Your step goal is now ${fmt(n)} a day`);
  },
  actpick(k, el) {
    const f = el.closest('form');
    const name = f?.querySelector<HTMLInputElement>('input[name=name]');
    if (name) name.value = k;
    haptic('tap');
    f?.querySelectorAll('[data-act=actpick]').forEach((c) => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.k === k)));
    f?.querySelector<HTMLInputElement>('input[name=min]')?.focus();
  },
  exchg(k) {
    chg = k;
    disarm('ex'); // a swap or a removal waiting for its second tap was about another exercise
    openSheet('exchange');
  },
  exadd() {
    chg = null;
    disarm('ex');
    openSheet('exchange');
  },
  exto(k) {
    const s = cur();
    if (s && sureToLose(s, chg, `exto|${k}`)) useExercise(k);
  },
  exdrop() {
    const s = cur();
    if (!s || !chg || !sureToLose(s, chg, 'exdrop')) return;
    const name = exOf(chg).n;
    if (!removeExercise(s, chg)) return;
    renameRest(s);
    save();
    closeSheet();
    render(true);
    toast(`${name} removed from this workout`);
  },
  start(k) {
    if (inProgress()) return go('train');
    startSession(k);
  },
  form(k) {
    if (openEx.has(k)) openEx.delete(k);
    else openEx.add(k);
    render(true);
  },
  exopen(k) {
    const s = cur();
    if (!s) return;
    // The question kept the exercise open: folding it leaves the question.
    if (asked(s)?.ex === k) {
      askRir = null;
      openFin.delete(`${s.id}|${k}`);
    } else toggleFold(s, k);
    render(true);
    reveal(document.getElementById(exDomId(k)));
  },
  vplay(k) {
    if (photoOn.has(k)) photoOn.delete(k);
    else if (navigator.onLine) videoOn.add(k);
    else if (!(k in EX)) return refuse('You’re offline. The video plays once you have a connection');
    else photoOn.add(k);
    render(true);
  },
  vstop(k) {
    videoOn.delete(k);
    render(true);
  },
  vphoto(k) {
    videoOn.delete(k);
    if (photoOn.has(k)) photoOn.delete(k);
    else photoOn.add(k);
    render(true);
  },
  tickset(k) {
    const [ex, i] = cut(k, 1);
    const s = cur();
    const x = s?.ex[ex]?.[+i];
    if (!s || !x) return;
    const rx = planOf(s).find((e) => e[0] === ex)!;
    const slip = x.ok ? '' : setIssue(x, isTimed(rx[2])) || (x.r === 0 ? repsMissing(x, isTimed(rx[2])) : '');
    if (slip) return refuse(slip);
    // The second of two fast taps, a finger that bounced: it took the tick off again.
    if (x.ok && ticked?.id === `${s.id}|${k}` && performance.now() - ticked.at < ARM_MIN_MS) return;
    const odd = x.ok ? null : oddSet(x, beside(s, ex, +i));
    if (odd && !sureOf(`${s.id}|${k}|${odd[1]}`)) return refuse(`${odd[0]} If ${odd[1]} is right, tap the tick again.`, setRow(k));
    if (odd) carryOn(s, ex, +i, slipped?.box === `${k}|kg` ? slipped.was : '');
    slipped = sure = null;
    restartIfStale(s);
    x.ok = x.ok ? 0 : 1;
    ticked = x.ok ? { id: `${s.id}|${k}`, at: performance.now() } : null;
    askRir = x.ok && !isTimed(rx[2]) ? { s: s.id, ex, i: +i } : null;
    const id = `${s.id}|${k}`,
      top = topOfRange(rx[2]);
    if (!x.ok) {
      delete x.rir;
      if (filled.delete(id) && x.r === top) x.r = '';
      unticked.add(id);
      if (rest?.set === k) stopRest(); // the rest this set started
    }
    if (x.ok) {
      haptic('tap');
      unticked.delete(id);
      if (!canKeepPlaying()) videoOn.clear(); // it would start again from the beginning, with its sound
      if ((x.r === '' || x.r == null) && top) {
        x.r = top;
        filled.add(id);
      }
      const t = afterTick(s, planOf(s), ex, !!askRir);
      // A superset goes straight on to the next exercise in it with no rest. Otherwise the rest, and the alert on a
      // locked phone, name what comes next: this exercise, its superset partner, the next one or the walk. There is
      // none in a past workout opened to fix it, and none once nothing is left to rest for.
      if (t.jump || !(rx[3] > 0) || s.done || (!t.to && !gymPlan())) stopRest();
      else startRest(rx[3], t.name, s.id, k);
      if (askRir) askRir.wait = t.wait;
      save();
      render(true);
      popTick(k);
      moveOn(t);
      return;
    }
    save();
    render(true);
  },
  rirask(k) {
    // Asks for the reps left on a done set, again or for the first time. Answering it stays put.
    const s = cur(),
      [ex, i] = cut(k, 1);
    if (!s) return;
    askRir = { s: s.id, ex, i: +i };
    render(true);
  },
  usekg(k) {
    // The heavier weight the advice suggests, in every set still to do.
    const j = k.lastIndexOf('|');
    const rows = cur()?.ex[k.slice(0, j)],
      kg = num(k.slice(j + 1));
    if (!rows || kg == null || kg <= 0) return;
    // Typing the weight may already have carried it to every set, so the chip is redrawn away even when nothing changed.
    if (!fillWeight(rows, kg)) return render(true);
    haptic('tap');
    save();
    render(true);
    toast(`Changed to ${kg} kg`);
  },
  setrir(k) {
    const j = k.lastIndexOf('|'),
      h = k.lastIndexOf('|', j - 1);
    const ex = k.slice(0, h),
      i = +k.slice(h + 1, j);
    const s = cur(),
      x = s?.ex[ex]?.[i];
    if (!s || !x) return;
    x.rir = +k.slice(j + 1);
    // The page waited on this question after the set was ticked: now it moves on to what comes next.
    const wait = askRir?.wait && askRir.ex === ex && askRir.i === i;
    askRir = null;
    haptic('tap');
    save();
    render(true);
    if (wait) moveOn(afterTick(s, planOf(s), ex, false));
  },
  addset(k) {
    const s = cur();
    if (!s) return;
    const a = (s.ex[k] ??= []),
      l = a[a.length - 1];
    a.push({ kg: l ? l.kg : '', r: '', ok: 0 });
    renameRest(s);
    save();
    render(true);
  },
  finish() {
    const s = cur();
    if (!s) return;
    const again = !!s.done; // a past workout that was opened to fix it
    for (const [k, , reps] of planOf(s)) {
      const slip = (s.ex[k] ?? []).map((x) => setIssue(x, isTimed(reps))).find(Boolean);
      if (slip) return refuse(`${exOf(k).n}: ${slip[0].toLowerCase()}${slip.slice(1)}`);
      // A set that was typed and not ticked is about to count: a number that looks like a slip is asked about here too.
      const at = (s.ex[k] ?? []).findIndex((x, i) => !x.ok && +x.r > 0 && !unticked.has(`${s.id}|${k}|${i}`) && oddSet(x, beside(s, k, i))),
        odd = at >= 0 ? oddSet(s.ex[k][at], beside(s, k, at)) : null;
      if (odd) return refuse(`${exOf(k).n}: ${odd[0][0].toLowerCase()}${odd[0].slice(1)} If ${odd[1]} is right, tick the set first.`);
    }
    // Reps typed into a set are a set that was done: the tick is easy to forget, and the reps would be lost.
    for (const [ex, rows] of Object.entries(s.ex)) rows.forEach((x, i) => !x.ok && +x.r > 0 && !unticked.has(`${s.id}|${ex}|${i}`) && (x.ok = 1));
    // With nothing done it is no workout: it would count for the week and move the plan on.
    if (!Object.values(s.ex).some((rows) => rows.some((x) => x.ok)))
      return refuse(again ? 'Tick the sets you did. To remove this workout, tap Delete workout.' : 'Tick the sets you did first. If you did none, tap Delete workout.');
    finishSession(s);
    stopRest();
    videoOn.clear();
    save();
    haptic('success');
    if (again) {
      openProgress('activity');
      toast('Workout updated');
      return;
    }
    lastDone = s.id;
    render(true);
    openSheet('done');
  },
  discard() {
    if (!arm('discard', drawTab('train', '[data-act="discard"]'))) return;
    const again = !!cur()?.done; // a past workout that was opened to fix it
    if (S.active) deleteSession(S.active);
    S.active = null;
    stopRest();
    videoOn.clear();
    save();
    if (again) {
      openProgress('activity');
      toast('Workout deleted');
      return;
    }
    render(true);
  },
  restadd() {
    if (rest) {
      rest.end += 30000;
      rest.total += 30;
      rest.done = false;
      keepRest();
      drawRest();
    }
  },
  restskip: stopRest,
});

/** The set ticked last, and when. */
let ticked: { id: string; at: number } | null = null;
/** The number a tick was held back for, and when: the same tick once more says that it is right. */
let sure: { id: string; at: number } | null = null;
function sureOf(id: string): boolean {
  const now = performance.now();
  if (sure?.id !== id) sure = { id, at: now };
  return now - sure.at >= ARM_MIN_MS;
}
/** The box a weight that looks like a slip was typed in, and the weight that was there: the sets after it still have that one. */
let slipped: { box: string; was: SetRow['kg'] } | null = null;
/** What a set is measured by: last time's sets, and the other sets of today that are ticked. */
const beside = (s: Session, ex: string, i: number): Beside => {
  const range = planOf(s).find((e) => e[0] === ex)?.[2] ?? '';
  return { last: lastSets(ex, s), today: (s.ex[ex] ?? []).filter((x, j) => x.ok && j !== i), top: topOfRange(range), timed: isTimed(range) };
};
/** The row of a set, for a line under it. */
const setRow = (k: string) => document.querySelector(`[data-set="${CSS.escape(`${k}|kg`)}"]`)?.closest<HTMLElement>('.set') ?? null;
/** Carries a weight on to the later sets, in their boxes too: drawing the screen again would swallow the tap that left the box. */
function carryOn(s: Session, ex: string, i: number, was: SetRow['kg']) {
  const rows = s.ex[ex],
    moved = carryWeight(rows, i, was, rows[i].kg);
  for (const j of moved) {
    const el = document.querySelector<HTMLInputElement>(`[data-set="${CSS.escape(`${ex}|${j}|kg`)}"]`);
    if (el) el.value = String(rows[j].kg);
  }
  // The plates line follows the next set to do, which may be one that just took the new weight.
  const pl = moved.length ? document.querySelector(`#${CSS.escape(exDomId(ex))} .plates`) : null;
  if (pl) paintPlates(pl, plateLine(ex, rows));
}

/** The last `n` parts of a button's or box's key, with the exercise first. An exercise key from a backup can hold a "|" itself. */
const cut = (k: string, n: number): string[] => {
  const p = k.split('|');
  return [p.slice(0, -n).join('|'), ...p.slice(-n)];
};
/** Puts what a set's box holds in the workout: kilos to the nearest 10 g, whole reps, and nothing below zero. */
function setField(t: HTMLInputElement) {
  const [ex, i, f] = cut(t.dataset.set!, 2);
  const s = cur();
  const row = s?.ex[ex]?.[+i];
  if (!s || !row) return null;
  const v = num(t.value),
    n = v == null || v < 0 ? '' : v;
  if (f !== 'kg' && +n >= 0.5) restartIfStale(s);
  if (f === 'kg') row.kg = n === '' ? '' : Math.round(n * 100) / 100;
  else row.r = n === '' ? '' : Math.round(n);
  return s;
}
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.set) return;
    const s = setField(t);
    if (s) unticked.delete(`${s.id}|${t.dataset.set.slice(0, t.dataset.set.lastIndexOf('|'))}`); // a number typed again counts again
    // Keep the plates line in step with the weight being typed.
    const [k] = cut(t.dataset.set, 2);
    const pl = s ? document.querySelector(`#${CSS.escape(exDomId(k))} .plates`) : null;
    if (pl && s) paintPlates(pl, plateLine(k, s.ex[k] ?? []));
    const wl = s ? document.querySelector(`#${CSS.escape(exDomId(k))} .warm`) : null;
    if (wl && s) paintWarm(wl, warmLine(k, s.ex[k] ?? []));
  });
  // The weight a set had when its box took focus. Typing changes the set as it goes, so this is what tells the
  // later sets that still had the old weight from one changed on purpose.
  let kgWas: { key: string; kg: SetRow['kg'] } | null = null;
  document.addEventListener('focusin', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.set?.endsWith('|kg')) return;
    const [ex, i] = cut(t.dataset.set, 2);
    const row = cur()?.ex[ex]?.[+i];
    kgWas = row ? { key: t.dataset.set, kg: slipped?.box === t.dataset.set ? slipped.was : row.kg } : null;
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.set) return;
    const s = setField(t);
    if (!s) return;
    const [ex, i, f] = cut(t.dataset.set, 2);
    // What the workout took from the box: "62,5" reads 62.5, and a weight below zero is not one.
    const row = s.ex[ex][+i],
      now = String(row[f as 'kg' | 'r'] ?? '');
    if (t.value !== now) t.value = now;
    // A ticked set changed to a number that can only be a slip, or to none, is not done any more, until the number is right.
    // A plan that asks for no number ("as many as you can") takes a set without one.
    const range = planOf(s).find((e) => e[0] === ex)?.[2] ?? '',
      timed = isTimed(range),
      gone = f === 'r' && (row.r === 0 || (row.r === '' && topOfRange(range)));
    const slip = row.ok ? setIssue(row, timed) || (gone ? repsMissing(row, timed) : '') : '',
      odd = slip || setIssue(row, timed) ? null : oddSet(row, beside(s, ex, +i), f as 'kg' | 'r'),
      ask = odd && `${odd[0]} Is ${odd[1]} right?`;
    if (slip || (row.ok && ask)) {
      row.ok = 0;
      delete row.rir;
      save();
      render(true);
      return slip ? refuse(slip) : refuse(`${ask} Then tick the set again.`, setRow(`${ex}|${i}`));
    }
    if (f === 'kg') {
      const was = kgWas?.key === t.dataset.set ? kgWas.kg : '';
      // A weight that looks like a slip stays in its own set until the tick says that it is right.
      slipped = odd ? { box: t.dataset.set, was } : null;
      if (!odd) {
        carryOn(s, ex, +i, was);
        kgWas = { key: t.dataset.set, kg: row.kg }; // a second change in the same box carries from here
      }
    }
    save();
    if (ask) refuse(ask, setRow(`${ex}|${i}`));
  });
}
