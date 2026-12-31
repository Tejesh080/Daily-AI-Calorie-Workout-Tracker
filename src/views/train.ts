import { setMeter } from './emblems';
import { letters, pills } from './pills';
import { finderHtml, freshList, goSvg, lately, moveRow, place } from './exlist';
import { showBody } from './musclebody';
import { dayDone, dayEmpty, findBtn, forDay, fromCalendar, openTrain, partsBar, showWorkout, shownWorkout, trainDay, trainPart, trainStrip } from './traindays';
import { sinceLine, trainProgress } from './trainprogress';
import { act, arm, ARM_MIN_MS, drawn, closeSheet, disarm, drawSheet, drawTab, forms, isArmed, keepFocus, leavers, newDay, openSheet, render, renderSheet, replaced, S, save, sheet, sheetDay, sheetView, toast, view } from '../app';
import { refuse, unsay } from '../feedback';
import {
  beside,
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
  moveSession,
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
  greyReps,
  loggedBack,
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
  ownName,
  canLoad,
  planName,
  showsKg,
  timeOf,
} from '../session';
import { flash, reduced, rollDigits, scrollBehavior } from '../motion';
import { exThumb } from '../illustrations';
import './exercise';
import { mine } from '../kinds';
import { IDEAS } from '../data/ideas';
import { manStage } from './moveman';
import { fitStage, lookAt, onShow, paintTabs, setStage, stageHead, tickTab } from './setstage';
import { doneToday, kindTiles, lineCard, myRow, trainHome, workoutsFor } from './trainhome';
import type { Session, SetRow } from '../state';
import { $, DAYN, DAYS, LOCALE, addDays, backSvg, dayLabel, dayWord, daysBetween, dowOf, downSvg, esc, fmt, hasKey, nice, niceBack, num, onDay, pad, parseDate, plusSvg, tickSvg, today, uid, upSvg, withUnits } from '../util';
import { LIB, PLANS, PLAN_DAYS, isTimed, newRow, planIdOf, rangeText, topOfRange, type PlanId, type Prescription } from '../data/workouts';
import { moveOf, workoutDays } from '../state';
import { typedExercise } from '../exercises';
import { burnOf, burnText } from '../burn';
import { stepGoal, stepWeek, stepsShown } from '../steps';
import { isBarbell, plateText, warmupText } from '../plates';
import { burst, lightUp, slideOn } from '../effects';
import { askRestAlerts, haptic } from '../native';
import { toRoom } from '../room';
import { barPic, loadBar, sideOfBar } from './barpic';
import { bodyMap, doneSets as setsDone, litBy } from './bodymap';
import { sportIcon } from './sporticons';
import { chevDown } from './statblock';
import { headDate, numEms } from './todaybits';

/** Finished exercises opened to full size again, as "workout id|exercise key". Kept in memory only. */
const openFin = new Set<string>();
/** Opens a finished exercise to full size, or folds it again. Returns whether it is open now. */
export function toggleFold(s: Session, k: string): boolean {
  const id = `${s.id}|${k}`;
  if (openFin.delete(id)) return false;
  openFin.add(id);
  return true;
}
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
/** The day of a workout put together from nothing, or one that is done again and is not in the plan. */
const OWN = 'own';
/** Whether the walk at the end belongs to this workout: one of the gym plan, that is being done now. */
export const uphill = (s: Session) => gymPlan() && !s.done && !loggedBack(s) && s.day !== OWN;

/** The plan the person is on, one tap from choosing another. Walkers are offered one. */
function planCard(walker: boolean) {
  const id = planIdOf(S.prog);
  const [name, about] = walker
    ? ['Add a workout plan', 'Choose a home or gym plan']
    : id
      ? [`Your plan: ${PLANS[id].name.replace(/^./, (c) => c.toLowerCase())}`, PLANS[id].about]
      : ['Your own plan', 'Changed from a built-in plan'];
  return `<h2 class="sr">${walker ? 'Workout plan' : 'Your plan'}</h2><button class="card planc" data-act="planopen"><span><span class="ct">${name}</span><small>${about}</small></span>${goSvg}</button>`;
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
  const days = stepWeek(d, S.days, goal);
  return `<div class="card hero walkc"><h2>Walking</h2>
  <div class="wkn"><b class="num">${fmt(stepsShown(S.days[d], goal))}</b><span>steps today</span></div>
  <small class="num">Goal ${fmt(goal)}${avg != null ? `. About ${fmt(avg)} a day this week.` : ''}</small>
  <div class="wkfig">${pills(days.map((w) => w.n), { kind: 'pro', target: goal })}</div>${letters(days.map((w) => DAYS[dowOf(w.date)][0]))}
  ${up ? `<p class="note">You beat your goal on average this week. Try ${fmt(up)} a day.</p><button class="btn" data-act="stepup" data-k="${up}">Make ${fmt(up)} my goal</button>` : ''}
  <div class="row"><button class="ghost" data-act="stopen">Log steps</button></div></div>`;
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
      return `<button class="card planopt${now ? ' on' : ''}" data-act="planuse" data-k="${k}" aria-pressed="${now}"><b>${PLANS[k].name}</b><small>${armed ? 'Tap again to replace your changes' : [PLANS[k].about, PLANS[k].who].filter(Boolean).join(', ')}</small>${now ? `<span class="plnow">${tickSvg}Current</span>` : ''}</button>`;
    }).join('')}</div>${id === null ? '<p class="note">You changed your plan. Choosing a built-in one replaces your changes, so it takes two taps.</p>' : ''}${walker ? '' : `<button class="ghost wide addwk" data-act="progadd">${plusSvg}Add a workout to your plan</button>`}`,
  };
}
sheetView('plans', plansSheet);

/** The exercises of a workout of the plan, each opening its page. */
const exercisesOf = (x: readonly Prescription[]) =>
  x.length
    ? `<ol class="exl">${x.map((r) => `<li><button class="exo" data-act="exshow" data-k="${esc(r[0])}">${exThumb(r[0], exOf(r[0]).n)}<span>${esc(exOf(r[0]).n)}</span><span class="xs num">${setsReps(r[1], r[2])}</span><span class="sr">. How to do it</span></button></li>`).join('')}</ol>`
    : '<p class="note">No exercises yet.</p>';

/** What a workout of the plan is for and how much is in it: "Chest and back, heavier, 7 exercises". */
const about = (w: { n: string; t: string; x: readonly unknown[] }) => [planName(w.n, w.t) === w.t ? '' : esc(w.t), w.x.length ? exCount(w.x.length) : 'no exercises yet'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
/** The workout in progress while something else in Train is looked at. */
function runningCard(s: Session) {
  const g = sessionProgress(s, planOf(s)),
    mins = elapsed(s.t0),
    back = loggedBack(s);
  return `<div class="card hero nextup"><h2>${back ? 'Not saved yet' : 'In progress'}: ${esc(sessionName(s))}</h2><p class="note num">${g.done} of ${g.total} set${g.total === 1 ? '' : 's'} done${back ? `, for ${dayWord(s.date)}` : mins && mins <= MAX_MIN ? `, ${mins}&nbsp;min` : ''}</p>${setMeter(planOf(s).map(([k]) => (s.ex[k] ?? []).length), planOf(s).map(([k]) => (s.ex[k] ?? []).filter((x) => x.ok).length))}
  <div class="row"><button class="btn" style="flex:1 1 auto" data-act="trback">Go back to it</button></div></div>`;
}
/** Every workout of the plan, one tap from what is in it and from starting it: on another day it is logged there. */
function plansCard(d: string) {
  const p = programme(),
    nd = nextDay(),
    past = d !== today();
  const row = (k: string) =>
    `<li><button class="row sb pastw" data-act="sess" data-k="${esc(k)}">${bodyMap(litBy(p.s[k].x.map((x) => [x[0], x[1]])))}<span class="pwt"><b>${esc(planName(p.s[k].n, p.s[k].t))}</b>${k === nd && !past ? ' <span class="tag">Next</span>' : ''}<br><small>${about(p.s[k])}</small></span><span class="pwr">${goSvg}</span></button></li>`;
  return `<div class="card planl"><h2>${past ? 'Log a workout of your plan' : 'Your workouts'}</h2><ul class="list">${p.order.map(row).join('')}</ul></div>`;
}

/** A day of Train: what comes next, or what was done, and every way to log. */
function dayView() {
  const d = trainDay(),
    t = today(),
    past = d !== t,
    walker = moveOf(S.prefs) === 'walk',
    open = inProgress(),
    done = past ? dayDone(d) : '';
  const log = `${findBtn()}<button class="ghost wide actrow" data-act="actopen" data-k="${d}">${sportIcon('Walk')}Log a walk or sport</button>`;
  if (past)
    return `${open ? runningCard(open) : ''}${done || (open?.date === d ? '' : dayEmpty(d))}<div class="sec"><h2>Add to this day</h2></div>${log}${walker ? '' : plansCard(d)}`;
  // Walkers: their steps first, and a strength plan only if they choose one.
  if (walker) return `${open ? runningCard(open) : ''}${walkCard(d)}${doneToday()}${mine().length ? myRow() : ''}${kindTiles()}${planCard(true)}`;
  return trainHome(open ? runningCard(open) : '', planCard(false));
}

/** The exercises to look through, whatever the plan. */
const libPlace = place('lib', {
  row: (k, small) => moveRow(k, 'exshow', small),
  own: { act: 'exlog', says: (n) => `Log “${n}” as your own exercise` },
  top: (q) => lineCard(q) + workoutsFor(q),
  lines: () => true,
});
leavers.push((left) => left === 'train' && freshList(libPlace)); // what was searched for last week is not what is looked for now

export function vTrain() {
  const a = shownWorkout();
  if (a) return vSession(a);
  const part = trainPart();
  return `<section class="wrap trainw">${part === 'moves' ? '' : partsBar()}${part === 'day' ? (trainDay() === today() ? '' : trainStrip(trainDay())) + dayView() : part === 'progress' ? trainProgress() : finderHtml(libPlace)}</section>`;
}

/** The workout whose exercises are on show, and the day it would be logged on. */
let sessKey = '';
/** One workout of the plan: what is in it, and Start. On another day than today it is logged there. */
export function sessSheet(k = sessKey, d = trainDay()) {
  const ses = programme().s[k];
  if (!ses) return { title: 'Workout', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const open = inProgress(),
    go = !ses.x.length
      ? `<button class="btn wide" data-act="progedit" data-k="${esc(k)}">Add exercises</button>`
      : open
        ? `<button class="btn wide" data-act="start" data-k="${esc(k)}">Go back to ${esc(sessionName(open))}</button>`
        : `<button class="btn wide" data-act="start" data-k="${esc(k)}">${d === today() ? 'Start' : `Log it for ${dayWord(d)}`}</button>`;
  return {
    title: esc(planName(ses.n, ses.t)),
    sub: [about(ses), aboutMinutes(ses.x)].filter(Boolean).join(', '),
    side: `<button class="ghost" data-act="progedit" data-k="${esc(k)}">Edit<span class="sr"> ${esc(planName(ses.n, ses.t))}</span></button>`,
    body: exercisesOf(ses.x),
    foot: `<div class="fput">${go}</div>`,
  };
}
sheetView('sess', () => sessSheet());

/** Whole minutes since a workout began. It said "1 min" at once: until one has passed, nothing is shown. */
export const elapsed = (t0: number, now = Date.now()) => Math.max(0, Math.floor((now - t0) / 60000));

/** What the button at the end says: a workout for an earlier day is only saved, nobody has just finished it. */
const finishWord = (s: Session) => (s.done ? 'Save changes' : loggedBack(s) ? 'Save workout' : 'Finish workout');
/** How many sets of each exercise the meter showed last, to see which one was just ticked. */
let metered: { id: string; did: number[] } = { id: '', did: [] };
/** Sets done, time and what is next. Once every set is done it carries the Finish button too, so it is not at the bottom only. */
export function progressCard(s: Session) {
  const g = sessionProgress(s, planOf(s)),
    mins = s.done ? tookMinutes(s) : null, // one opened to fix it says how long it took; one typed in afterwards has no clock
    plan = planOf(s),
    at = plan.findIndex((x) => x[0] === g.current),
    all = g.total > 0 && g.done === g.total,
    says = s.done
      ? 'A past workout. Change what is wrong, then tap Save changes.'
      : `Tick the sets you did ${onDay(s.date)}.`;
  const of = plan.map(([k]) => (s.ex[k] ?? []).length),
    did = plan.map(([k]) => (s.ex[k] ?? []).filter((x) => x.ok).length);
  // The bar of a set that was just ticked comes up; one drawn again with the screen does not.
  const ticked = metered.id === s.id ? did.findIndex((n, i) => n > (metered.did[i] ?? n)) : -1;
  metered = { id: s.id, did };
  return `<div class="card hero sprog">
  <div class="sp1"><b class="num">${g.done}</b><span>of ${g.total} set${g.total === 1 ? '' : 's'}</span>${mins != null && mins <= MAX_MIN ? `<span class="spt num"${mins ? '' : ' hidden'}>${mins} min</span>` : ''}</div>
  <div role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${g.total}" aria-valuenow="${g.done}">${setMeter(of, did, at, ticked)}</div>
  <small>${says}</small>${all ? `<button class="btn wide spfin" data-act="finish">${finishWord(s)}</button>` : ''}</div>`;
}

export function vSession(s: Session) {
  const del = `<div class="row del"><button class="ghost danger" data-act="discard">${isArmed('discard') ? 'Tap again to delete' : 'Delete workout'}</button></div>`;
  // One in progress is one set at a time (./setstage). One that is over, or typed in for an earlier day, is a list of all of them.
  if (staged(s)) return `<section class="wrap">${setStage(s, del)}</section>`;
  const plan = planOf(s),
    cur = s.done ? null : sessionProgress(s, plan).current; // nothing is next in one that is over
  // A workout changed from the programme can hand its list back, so the next one starts from it. Never a past one
  // opened to fix it: there it is most likely the programme that changed since.
  const keep = !s.done && planChanged(s)
    ? `<div class="card actcard" style="margin-top:12px"><span><b>You changed this workout</b></span><button class="ghost" data-act="keepplan">Keep for next time</button></div>`
    : '';
  // At full size: the exercise to do now, the one it is done back to back with, and any that was begun. The rest are a line each.
  const now = new Set(cur ? [cur, pairedNext(plan, cur), pairedPrev(plan, cur)] : []);
  const wide = (k: string) => !!s.done || now.has(k) || (s.ex[k] ?? []).some((x) => x.ok || x.r !== '');
  const t = today();
  return `<section class="wrap">
  ${progressCard(s)}
  ${s.done ? `<label class="card sday">Day<input type="date" name="sday" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${esc(s.date)}"></label>` : ''}
  ${plan.map((x) => exCard(s, x, x[0] === cur, wide(x[0]))).join('')}
  <button class="ghost wide exadd" data-act="exadd">${plusSvg}Add an exercise</button>
  ${keep}
  ${uphill(s) ? '<div class="ex"><h2>To finish: walk uphill</h2><p class="exs">10 to 15&nbsp;min on the treadmill, at 10 to 12% incline and about 5&nbsp;km/h. Go easy enough to talk.</p></div>' : ''}
  <button class="btn wide sfin" data-act="finish">${finishWord(s)}</button>
  ${del}</section>`;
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

/** Whether a workout is in progress and is shown one set at a time. */
const staged = (s: Session) => !s.done && !loggedBack(s);

/** What is tapped to say a set was done. */
const tickName = (s: Session, i: number) => (staged(s) ? `“Set ${i + 1} done”` : 'the tick');

/** The weight on the bar: of the next set that is not done yet, or of the last one with a weight. */
export const onBar = (sets: SetRow[]) => +(sets.find((x) => !x.ok && +x.kg > 0) ?? [...sets].reverse().find((x) => +x.kg > 0) ?? { kg: 0 }).kg;
/** The plates line for a barbell lift. */
export function plateLine(k: string, sets: SetRow[]) {
  const kg = isBarbell(k, exOf(k).n) ? onBar(sets) : 0;
  return kg ? plateText(kg) : '';
}

export const ON_BAR = 'Each side: ';
/** A quiet row's small label and its words: the "Each side: " and "Warm up: " the text starts with move to the label. */
function lineParts(text: string, prefix: string, label: string): [string, string] {
  return text.startsWith(prefix) ? [label, text.slice(prefix.length)] : ['', text];
}
/** Puts a plates or warm-up line in its row, with the label drawn from `data-l`, so a line typed over keeps its label. */
function paintLine(el: Element, text: string, prefix: string, label: string) {
  const [l, v] = lineParts(text, prefix, label);
  (el as HTMLElement).dataset.l = l;
  el.textContent = v;
}
const paintPlates = (el: Element, text: string) => paintLine(el, text, ON_BAR, 'Each side');
const paintWarm = (el: Element, text: string) => paintLine(el, text, 'Warm up: ', 'Warm up');
export const lineRow = (cls: string, text: string, prefix: string, label: string, live = false) => {
  const [l, v] = lineParts(text, prefix, label);
  return `<p class="plates ${cls} num"${live ? ' aria-live="polite"' : ''} data-l="${l}">${esc(v)}</p>`;
};

/**
 * The set just ticked, whose "reps left" question shows under it until answered or the next set is ticked. `wait`:
 * the page stayed on the question instead of moving to the next set in another exercise, so it moves on once answered.
 */
let askRir: { s: string; ex: string; i: number; wait?: boolean } | null = null;
/** The question open in this workout: it belongs to the workout it was asked in, and to a set that is still done. */
export const asked = (s: Session) => (askRir?.s === s.id && s.ex[askRir.ex]?.[askRir.i]?.ok ? askRir : null);
const RIR_OPTS: [number, string][] = [
  [0, '0'],
  [1, '1'],
  [2, '2'],
  [3, '3+'],
];
/** The question under set `i` (`x`), with the answer it already has pressed when it is asked again. */
export function rirAsk(ek: string, i: number, x: SetRow, after = '') {
  const r = rirOf(x);
  return `<div class="rirq" role="group" aria-label="Set ${i + 1}: how many more reps could you have done?"><span>How many more could you do?</span>${RIR_OPTS.map(([n, t]) => `<button class="chip" data-act="setrir" data-k="${ek}|${i}|${n}" aria-pressed="${r === n}">${t}</button>`).join('')}${after}</div>`;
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
export function warmLine(k: string, sets: SetRow[]) {
  if (!isBarbell(k, exOf(k).n) || sets.some((x) => x.ok)) return '';
  return warmupText(+(sets[0]?.kg || 0));
}

/**
 * What to do the first time, in words for someone who never trained: "First time: start light. One set is 5–8 in a row.
 * Stop when you could still do 2 more." The set is left out for a range typed in words ("as many as you can").
 */
export function firstTime(range: string, hold: boolean, bodyweight: boolean) {
  const n = rangeText(range).match(/^\d+(?:–\d+)?/)?.[0];
  const parts = hold
    ? [n ? `one set is one hold of ${withUnits(esc(rangeText(range)))}` : '', 'stop when you can’t keep the position']
    : [bodyweight ? '' : 'start light', n ? `one set is ${n} in a row` : '', 'stop when you could still do 2 more'];
  return `First time: ${parts.filter(Boolean).map((p, i) => (i ? p[0].toUpperCase() + p.slice(1) : p)).join('. ')}.`;
}

/**
 * The boxes somebody typed in while the app is open: "id|bench|0|kg". A number in any other box of an open set is the app's own, from last time or
 * carried on from the set before, and looks like a proposal until it is typed over or the set is ticked. Never saved: a set is a set.
 */
const typedIn = new Set<string>();
export const proposed = (s: Session, k: string, i: number, f: 'kg' | 'r') => (!s.ex[k][i].ok && `${s.ex[k][i][f] ?? ''}` && !typedIn.has(`${s.id}|${k}|${i}|${f}`) ? ' class="sug"' : '');

function exCard(s: Session, [k, n, range, rest]: Prescription, isCur: boolean, wide = true) {
  const e = exOf(k),
    ek = esc(k), // a key from a restored backup can hold anything, so it is escaped wherever it goes into the page
    sets = s.ex[k] ?? [],
    last = lastSets(k, s),
    tp = topOfRange(range),
    sec = isTimed(range),
    bw = isBodyweight(k);
  // The first time there is nothing to go by, so the exercise to do now says what a set is and how to pick the weight.
  let hint = isCur ? firstTime(range, sec, bw) : '';
  if (last && (s.done || loggedBack(s))) hint = `<span class="lastl num">The time before: ${setsLine(last, sec)}</span>`;
  else if (last) {
    // A hold reads in seconds, with the weight only when some was added: "40 s" or "10 kg × 40 s".
    const aim = nextStep(last, n, tp, sec, ownWeight(k, last));
    hint = `<span class="lastl num">Last time: ${setsLine(last, sec)}</span>${aim ? `<span class="aim">${aim}</span>` : ''}`;
    // When the advice is to add weight, one tap puts it in every set still to do.
    const kg = nextWeight(last, n, tp, sec);
    if (kg != null && sets.some((x) => !x.ok && (+x.kg || 0) < kg))
      hint += `<button class="chip" data-act="usekg" data-k="${ek}|${kg}">Use ${kg}&nbsp;kg for ${sets.some((x) => x.ok) ? 'the sets left' : 'all sets'}</button>`;
  }
  const kg = showsKg(k, sets, last) || hasLoad(s, k),
    q = asked(s),
    fin = sets.length > 0 && sets.every((x) => x.ok);
  // A finished exercise folds to its name and sets, in one button that opens it again. While its reps left question
  // is waiting for an answer it stays open, so the question is not hidden; it folds once that is answered or left.
  const opened = openFin.has(`${s.id}|${k}`);
  if (fin && !opened && q?.ex !== k)
    return `<div class="ex fin fold${isCur ? ' cur' : ''}" id="${exDomId(k)}" data-flip="${exDomId(k)}"><button class="exb" data-act="exopen" data-k="${ek}"><span class="exh"><span class="exname">${esc(e.n)}</span><span class="tgt ok">${tickSvg}Done</span></span><span class="exs num">${setsLine(sets, sec)}</span><span class="sr">. Open to change</span></button></div>`;
  // One that is still to come is a line too, with what to do and what it was last time. A tap opens it, in any order.
  if (!fin && !wide && !opened && q?.ex !== k)
    return `<div class="ex fold todo" id="${exDomId(k)}" data-flip="${exDomId(k)}"><button class="exb exbt" data-act="exopen" data-k="${ek}">${exThumb(k, e.n)}<span class="exw"><span class="exname">${esc(e.n)}</span><span class="exs num">${setsReps(n, range)}${last ? `. Last time: ${setsLine(last, sec)}` : ''}</span></span>${chevDown}<span class="sr">. Open it</span></button></div>`;
  // Read aloud, a card is a group with the exercise's name, and its buttons say whose they are.
  const of = (word: string) => `<span class="sr"> ${word} ${esc(e.n)}</span>`;
  return `<div class="ex${isCur ? ' cur' : ''}${fin ? ' fin' : ''}" id="${exDomId(k)}" data-flip="${exDomId(k)}" role="group" aria-labelledby="${exDomId(k)}-n">${isCur ? `<div class="exstage">${manStage(k, e.n)}</div>` : ''}<div class="exh">${isCur ? '' : exThumb(k, e.n).replace('<span ', `<span data-act="exshow" data-k="${ek}" `)}<div class="exw"><h2 id="${exDomId(k)}-n">${isCur ? '<span class="sr">Now: </span>' : ''}${esc(e.n)}</h2><p class="exs num">${setsReps(n, range, true)}${rest > 0 && !pairedNext(planOf(s), k) ? `, rest&nbsp;${withUnits(restText(rest))}` : ''}</p></div>${fin ? `<span class="tgt ok">${tickSvg}Done</span>` : ''}</div>
  ${ssLine(s, k)}${hint ? `<div class="hint${last ? ' lastt' : ''}">${hint}</div>` : ''}${!sec && !s.done && !loggedBack(s) && isBarbell(k, e.n) ? `<div class="barrow">${lineRow('', plateLine(k, sets), ON_BAR, 'Each side', true)}${barPic(sideOfBar(k, onBar(sets)))}</div>${lineRow('warm', warmLine(k, sets), 'Warm up: ', 'Warm up')}` : ''}
  <div class="sets${kg ? '' : ' nokg'}"><div class="set seth"><span></span>${kg ? `<span>${bw || sec ? 'kg, if any' : 'kg'}</span>` : ''}<span>${sec ? 'Seconds' : 'Reps'}</span><span></span></div>
  ${sets.map((x, i) => `<div class="set ${x.ok ? 'done' : ''}">${setNo(x, i, ek, sec)}${kg ? `<input${proposed(s, k, i, 'kg')} aria-label="Set ${i + 1} weight" type="text" inputmode="decimal" autocomplete="off" maxlength="7" value="${x.kg ?? ''}" data-set="${ek}|${i}|kg">` : ''}<input${proposed(s, k, i, 'r')} aria-label="Set ${i + 1} ${sec ? 'seconds' : 'reps'}" type="text" inputmode="numeric" autocomplete="off" maxlength="5" value="${x.r ?? ''}" data-set="${ek}|${i}|r" placeholder="${greyReps(sets, i, last, range) ?? ''}"><button class="chk" data-act="tickset" data-k="${ek}|${i}" aria-pressed="${!!x.ok}" aria-label="Set ${i + 1} done">${tickSvg}</button></div>${q?.ex === k && q.i === i ? rirAsk(ek, i, x) : ''}`).join('')}</div>
  ${!kg && canLoad(k) ? `<button class="link wload" data-act="addkg" data-k="${ek}">Add a weight${of('to')}</button>` : ''}
  <div class="exdo"><button class="ghost addset" data-act="addset" data-k="${ek}">${plusSvg}Add set${of('to')}</button><button class="ghost" data-act="exshow" data-k="${ek}">${e.c.length ? `How to${of('do')}` : `History${of('of')}`}</button><button class="ghost" data-act="exchg" data-k="${ek}" aria-label="Change ${esc(e.n)}: swap or remove it">Change</button></div>
  ${fin || opened ? `<button class="link" data-act="exopen" data-k="${ek}">Close<span class="sr"> ${esc(e.n)}</span></button>` : ''}</div>`;
}

/** The header: the tab's name and the last seven days, the day that is looked at, or the open workout's name and when it started, each with the way back. */
export function trainHead() {
  const s = shownWorkout(),
    t = today(),
    back = (doing: string, to: string) => `<button class="pill glass back" data-act="${doing}">${backSvg}<span class="sr">Back to </span>${to}</button>`;
  if (!s) {
    const d = trainDay();
    // The last seven days stood over all three parts, also over "This week", which counts from Monday: 3 of 4 above 1 of 4.
    if (trainPart() === 'moves') return { title: 'Search', sub: 'Exercises, workouts, or what you did', extra: back('trtoday', 'Train') };
    if (trainPart() === 'progress') return { title: 'Train', sub: sinceLine() };
    if (d === t) return { title: 'Train', sub: trainedLine(t) };
    const ago = daysBetween(d, t);
    return { title: ago === 1 ? 'Yesterday' : ago <= 30 ? `${ago} days ago` : nice(d, true), sub: headDate(d, 400), extra: fromCalendar() ? back('trcal', 'History') : back('trtoday', 'Today') };
  }
  if (staged(s)) return stageHead(s);
  const at = new Date(s.t0).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }),
    // One typed in later, or told, has no end, and nobody knows when it began: it said "started 12:00 pm" (until 29 December 2026).
    known = !s.done || s.t1 != null,
    when = s.date === t ? `Started ${at}` : `${nice(s.date)}, started ${at}`;
  return { title: sessionName(s), sub: loggedBack(s) ? forDay(s.date) : known ? when : dayLabel(s.date), extra: back('traway', 'Train') };
}
// The tabs of the sets are fitted before the glass slides to the one that was tapped (render()).
view('train', vTrain, () => (showBody(), fitStage()), trainHead);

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
  if (!t.to && !uphill(s)) return stopRest();
  rest.name = t.name;
  keepRest();
  drawRest();
}
replaced.push(stopRest); // signed out, everything deleted or a backup restored: it is not this person's any more
/** The rest that is still running, for the alert shown while the app is in the background. */
export const restNow = () => rest;
/** The last seconds of a rest: the bar takes the colour of the set that is about to begin. */
const SOON = 10;
const clockOf = (left: number) => `${Math.floor(left / 60)}:${pad(left % 60)}`;
/** The rest on the stage of the workout, beside the coach, where a bar over the page would lie on the numbers. What comes next stands on the main button. */
export function restHtml(): string {
  if (!rest || S?.active !== rest.s) return '';
  const { left, frac } = restLeft(rest, Date.now());
  if (left <= 0) return `<div class="srin over" role="status"><b>Go</b><span class="rl">Rest over</span><button class="ghost" data-act="restskip">Close</button></div>`;
  return `<div class="srin${left <= SOON ? ' soon' : ''}" role="timer" aria-label="Rest timer" style="--f:${frac.toFixed(3)}"><b>${clockOf(left)}</b><i class="srbar" aria-hidden="true"><i></i></i><span class="row"><button class="ghost" data-act="restadd">+30 s</button><button class="ghost" data-act="restskip">Skip</button></span></div>`;
}
/** Whether a rest is running, for the wall: it is another colour until it is over. */
export const resting = () => !!rest && S?.active === rest.s && restLeft(rest, Date.now()).left > 0;
function drawRest() {
  const bar = $('#restbar')!,
    here = $('#view #srest'),
    el = here ?? bar;
  // Gone with its workout (deleted here or on another phone, or a backup restored), and 20 seconds after it ended.
  if (rest && (S?.active !== rest.s || restLeft(rest, Date.now()).left < -20)) {
    rest = null;
    keepRest();
  }
  document.body.classList.toggle('resting', !!rest && !here);
  here?.closest('.setw')?.classList.toggle('rests', !!rest);
  if (here || !rest) bar.innerHTML = '';
  if (here) toRoom(resting() ? 'rest' : 'gym');
  if (!rest) {
    el.innerHTML = restSays = '';
    clearInterval(restT);
    return;
  }
  const { left, frac } = restLeft(rest, Date.now()),
    says = `${here ? 'stage' : 'bar'}|${left <= 0 ? 'go' : 'run'}|${rest.name}`,
    same = says === restSays && !!el.firstElementChild;
  restSays = says;
  if (left <= 0) {
    if (!same && here) here.innerHTML = restHtml();
    else if (!same) el.innerHTML = `<div class="rest go" role="status"><b>Go</b><span class="rl">Rest over. Next: ${esc(rest.name)}.</span><button data-act="restskip">Close</button></div>`;
    if (!rest.done) dropRest();
    if (!rest.done) haptic('alert'); // a long buzz you feel with the phone in a pocket, as before; it follows the haptics setting
    rest.done = true;
    return;
  }
  const clock = clockOf(left);
  const live = same ? el.querySelector<HTMLElement>(here ? '.srin' : '.rest:not(.go)') : null;
  if (live) {
    live.querySelector('b')!.textContent = clock;
    live.style.setProperty('--f', frac.toFixed(3));
    live.classList.toggle('soon', left <= SOON);
    return;
  }
  if (here) return void (here.innerHTML = restHtml());
  el.innerHTML = `<div class="rest${left <= SOON ? ' soon' : ''}" role="timer" aria-label="Rest timer" style="--f:${frac.toFixed(3)}"><i class="rbar" aria-hidden="true"></i><b>${clock}</b><span class="rl">Next: ${esc(rest.name)}</span><button data-act="restadd">+30 s</button><button data-act="restskip">Skip</button></div>`;
}
drawn.push(() => rest && drawRest()); // on the stage or in its bar, wherever the page went
if (typeof document !== 'undefined') {
  // The minutes on the session card tick while the screen is open.
  setInterval(() => {
    const m = $('#spmin');
    const s = S?.active ? S.lifts[S.active] : null;
    if (!m || !s) return;
    m.textContent = `${elapsed(s.t0)} min`;
    m.hidden = !elapsed(s.t0);
  }, 20000);
}

// ---------- finish summary ----------
let lastDone: string | null = null;
/** The finish summary of a workout that was told in one's own words (src/views/tell.ts). */
export function showDone(id: string) {
  lastDone = id;
  openSheet('done');
  lightUp($('#sheet .bmap'));
}
const trophy =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/></svg>';
/** Roughly what it burned, with how that was worked out one tap away. Nothing when there is no number. */
function burnLine(s: Session) {
  const said = burnText(burnOf(s));
  return said ? `<details class="finburn"><summary><span>${said}<small>How is this worked out?</small></span></summary><p class="note">An estimate from your weight, the time and the exercises. Your food target already counts your training.</p></details>` : '';
}
/** The sheet after Finish workout: the body with what was worked, the numbers, this week's circles and any personal bests. */
export function doneSheet(s: Session | null) {
  if (!s) return { title: 'Workout saved', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const t = planName(sessionName(s), programme().s[s.day]?.t) === programme().s[s.day]?.t ? '' : programme().s[s.day]?.t,
    took = timeOf([s]),
    out = sessionSummary(s, sessions(), planOf(s), Date.now());
  const stats = [
    ['sets', String(out.sets), out.sets === 1 ? 'set' : 'sets'],
    ...(took ? [['min', String(took.min), `${took.min === 1 ? 'minute' : 'minutes'}${took.about ? ', about' : ''}`]] : []),
    // Weight times reps, for workouts with weights. A home workout of bodyweight sets has none to show.
    ...(out.volume > 0 ? [['kg', fmt(out.volume), 'kg in total']] : []),
  ];
  const of = planOf(s).map(([k]) => (s.ex[k] ?? []).filter((x) => x.ok).length).filter((n) => n > 0),
    lit = litBy(setsDone(s));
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
    sub: `${t ? `${esc(t)}, ` : ''}${niceBack(s.date)}`,
    body: `<div class="card hero fslab">${lit.size ? `<div class="finmap">${bodyMap(lit, 'big')}<span class="fintick ti" aria-hidden="true">${tickSvg}</span></div>` : ''}<div class="dstats" style="--n:${stats.length};--w:${Math.max(...stats.map(([, v]) => numEms(v)))}">${stats.map(([id, v, l]) => `<div><b class="num"><span aria-hidden="true">${rollDigits(`fin-${id}`, v)}</span><span class="sr">${v}</span></b><small>${l}</small></div>`).join('')}</div>${setMeter(of, of)}</div>
  ${burnLine(s)}${week}${prs}<button class="btn wide" data-act="closesheet">Done</button>`,
  };
}
sheetView('done', () => doneSheet(lastDone ? S.lifts[lastDone] : null));

// ---------- another activity: a walk, a run, a sport, a home workout ----------
const ACTIVITIES = ['Walk', 'Run', 'Cycle', 'Cricket', 'Badminton', 'Football', 'Swim', 'Yoga', 'Surya namaskar', 'Home workout'];
let actDate = '',
  /** What it was, when that was said already: "running" typed in the search. */
  actName = '';
newDay.push((was, left) => (actDate = sheetDay(actDate, was, left)));
/** Opens the sheet for a walk or a sport on a day: today from Train, the day being looked at from the + menu. */
export function openActivity(date = today(), name = '') {
  [actDate, actName] = [date, name];
  openSheet('activity');
  if (name) $<HTMLInputElement>('#sheet input[name=min]')?.focus();
}
/** The sheet for a walk or a sport on a day, saying which day when it is not today. */
export function activitySheet(date: string, t = today(), name = '') {
  const day = forDayLabel(date, t);
  return {
    title: 'Log a walk or sport',
    sub: day || undefined,
    body: `<form id="actform" data-form="actsave" class="form" novalidate><div class="full"><small id="actq">What did you do?</small><div class="chips wrapc" role="group" aria-labelledby="actq">${ACTIVITIES.map((a) => `<button type="button" class="chip" data-act="actpick" data-k="${a}" aria-pressed="${a === name}">${sportIcon(a)}${a}</button>`).join('')}</div><input name="name" maxlength="40" required autocomplete="off" placeholder="Or type your own" aria-labelledby="actq" value="${esc(name)}"></div>
    <label>Minutes<input name="min" type="text" inputmode="numeric" maxlength="3" required autocomplete="off" placeholder="e.g. 45"></label>
    <label>Day<input name="date" type="date" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${esc(date)}" required></label>
    </form>`,
    foot: '<div class="fput"><button class="btn wide" form="actform">Save</button></div>',
  };
}
sheetView('activity', () => activitySheet(actDate || today(), today(), actName));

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
/** The exercises added since the sheet was opened: a second tap on one takes it out again. */
const added = new Set<string>();
/** The exercises ticked for a workout that does not exist yet. */
let picks: string[] = [];

/** Sets already done on an exercise of a workout. Removing or swapping the exercise deletes them. */
const doneSets = (s: Session, k: string | null) => (k ? (s.ex[k] ?? []).filter((x) => x.ok).length : 0);
const lostSets = (n: number) => (n === 1 ? '1 done set' : `${n} done sets`);
/** The exercises for the same muscles, first in the list of a swap: with nothing but a chair for someone who trains at home. */
const sameMuscles = (k: string, have: readonly Prescription[]) => ({ title: 'These work the same muscles', ks: alternatives(k, moveOf(S.prefs) === 'home' ? ['chair'] : null).filter((x) => !have.some((r) => r[0] === x)) });
const keysOf = (x: readonly Prescription[]) => new Set(x.map((r) => r[0]));

/** Exercises for a workout: the one that is open, or one that is put together here. */
export const pickPlace = place('pick', {
  row(k, small) {
    const s = cur();
    if (!s) return moveRow(k, 'exto', small, { on: picks.includes(k) });
    if (!chg) return moveRow(k, 'exto', small, { on: planOf(s).some((x) => x[0] === k) });
    // A row waiting for its second tap says so in place of the muscles it works, in the colour of a delete button.
    return moveRow(k, 'exto', small, isArmed(`exto|${k}`) ? { armed: `Tap again to swap and delete ${lostSets(doneSets(s, chg))}` } : {});
  },
  own: { act: 'exown', says: (n) => (isArmed('exown') ? `Tap again to swap and delete ${lostSets(doneSets(cur()!, chg))}` : `Use “${n}” as your own exercise`) },
  first: () => {
    const s = cur();
    return s && chg ? sameMuscles(chg, planOf(s)) : lately();
  },
  skip: () => (cur() && chg ? keysOf(planOf(cur()!)) : new Set()),
  // Nothing is open: the list is for an earlier day, and a typed line is logged on that day. Into an open workout an exercise goes with its own boxes.
  top: (q) => (cur() ? '' : lineCard(q, trainDay())),
  lines: () => !cur(),
});
/** Exercises for a workout of the plan. */
const planPlace = place('plan', {
  row: (k, small) => moveRow(k, 'pexto', small),
  own: { act: 'pexown', says: (n) => `Use “${n}” as your own exercise` },
  first: () => (pchg ? sameMuscles(pchg, programme().s[progEdit]?.x ?? []) : lately()),
  skip: () => keysOf(programme().s[progEdit]?.x ?? []),
  noSport: true,
});

/** The sheet for a new workout: its exercises are ticked first, and it is there only once Start is tapped. */
export function newSheet(d = trainDay()) {
  const n = picks.length;
  return {
    title: 'Find an exercise',
    sub: forDay(d) || 'Tick the ones you do today',
    body: finderHtml(pickPlace),
    foot: `<div class="fput">${n ? `<p class="note pickn">${picks.map((k) => esc(exOf(k).n)).join(', ')}</p>` : ''}<button class="btn wide" data-act="startown"${n ? '' : ' disabled'}>${!n ? 'Tick an exercise' : d === today() ? `Start with ${exCount(n)}` : `Log ${exCount(n)} for ${dayWord(d)}`}</button></div>`,
  };
}

/** The sheet for changing or adding an exercise in the workout that is open. */
export function exchangeSheet(s: Session, changing: string | null) {
  chg = changing; // the list puts what works the same muscles first
  const plan = planOf(s),
    done = doneSets(s, changing);
  // The only exercise of a workout cannot be removed, only swapped.
  const canDrop = !!changing && plan.length > 1,
    how = canDrop ? 'Removing or swapping it' : 'Swapping it';
  const warn = done ? `<p class="warn" style="margin-top:0">${done === 1 ? `1 set done. ${how} deletes that set.` : `${done} sets done. ${how} deletes them.`}</p>` : '';
  const drop = canDrop ? `<div class="row del"><button class="ghost danger" data-act="exdrop">${isArmed('exdrop') ? `Tap again to remove it${done ? ` and ${lostSets(done)}` : ''}` : 'Remove from this workout'}</button></div>` : '';
  const foot = changing ? '' : `<div class="fput"><button class="btn wide" data-act="closesheet">Done${added.size ? `, ${exCount(added.size)} added` : ''}</button></div>`;
  return {
    title: changing ? `Change ${esc(exOf(changing).n)}` : 'Add exercises',
    sub: changing ? 'Only this workout changes' : 'They go at the end of this workout',
    body: `${warn}${drop}${finderHtml(pickPlace)}`,
    foot,
  };
}

/**
 * Whether removing or swapping exercise `k` may go ahead. With sets done it takes a second tap on the same button
 * (`key`): the first arms it, and the button says what will go.
 */
export const sureToLose = (s: Session, k: string | null, key: string) => !doneSets(s, k) || arm(key, drawSheet('exchange', '[data-act="exto"],[data-act="exdrop"],[data-act="exown"]'));

sheetView('exchange', () => {
  const s = cur();
  return s ? exchangeSheet(s, chg) : newSheet();
});

/** A workout somebody put together themselves is called after what is in it. */
const nameOwn = (s: Session) => void (s.day === OWN && ![...mine(), ...IDEAS].some((w) => w.n === s.name) && (s.name = ownName(planOf(s))));
/** The weights of last time in the sets of an exercise, where there was one. */
function lastWeights(s: Session, k: string, last = lastSets(k, s)) {
  if (last) s.ex[k].forEach((row, i) => (row.kg = last[Math.min(i, last.length - 1)].kg ?? ''));
}
/** Puts an exercise at the end of a workout, with as many sets as last time and their weights. */
function putIn(s: Session, k: string): boolean {
  const last = lastSets(k, s);
  if (!addExercise(s, k, last?.length)) return false;
  lastWeights(s, k, last);
  nameOwn(s);
  return true;
}
/** One exercise at a time stands at the head of the page. What changes it is at the foot, and left the new one above the screen. */
const toStage = () => globalThis.scrollTo?.({ top: 0 });
const toExercise = (k: string) => {
  const s = cur();
  if (s && staged(s)) return lookAt(s, k), render(true), toStage();
  setTimeout(() => document.getElementById(exDomId(k))?.scrollIntoView({ block: 'center', behavior: scrollBehavior() }), 120);
};

/** Swaps the chosen exercise in, starting from the weight used last time if there is one, or adds it at the end. */
function useExercise(k: string) {
  const s = cur();
  if (!s) return;
  const was = chg;
  if (!(was ? swapExercise(s, was, k) : putIn(s, k))) return refuse('That exercise is already in this workout');
  if (was) {
    lastWeights(s, k);
    nameOwn(s);
  }
  renameRest(s);
  save();
  closeSheet();
  render(true);
  haptic('tap');
  toast(was ? `Swapped for ${exOf(k).n}` : `Added ${exOf(k).n}`);
  toExercise(k);
}
/** Draws the rows and the foot again, where nothing jumps under the finger. */
function pickedAgain() {
  haptic('tap');
  keepFocus(drawSheet('exchange', '[data-act="exto"],.fput'));
}
/** A tap in a list where several can be taken: in, or out again. */
function pickOne(k: string) {
  const s = cur();
  if (!s) {
    picks = picks.includes(k) ? picks.filter((x) => x !== k) : [...picks, k];
    return pickedAgain();
  }
  if (planOf(s).some((x) => x[0] === k)) {
    // Only what was just added goes with a tap: the rest of the workout is changed where it stands.
    if (!added.has(k) || doneSets(s, k) || !removeExercise(s, k)) return refuse('That exercise is already in this workout');
    added.delete(k);
    nameOwn(s);
  } else {
    if (!putIn(s, k)) return;
    added.add(k);
  }
  renameRest(s);
  save();
  render(true);
  pickedAgain();
}
/** Opens the exercises to add to the open workout, or to begin one with (`first` is ticked already). */
/** Whether exercises are ticked in the list that is open. */
export const hasTicks = () => sheet === 'exchange' && !cur() && picks.length > 0;
function openPicker(first: string[] = []) {
  chg = null;
  added.clear();
  picks = first;
  freshList(pickPlace);
  disarm('ex');
  openSheet('exchange');
}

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
  const i = p.order.indexOf(k),
    called = planName(ses.n, ses.t);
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
    title: esc(called),
    sub: `Workout ${i + 1} of ${p.order.length}`,
    body: `<div class="progedit">
    <form data-form="prename" class="form stgoal" novalidate><label>Name<input name="name" maxlength="40" autocomplete="off" value="${esc(called)}" required></label><button class="ghost">Save name</button></form>
    ${ses.x.length ? '' : '<p class="note" style="margin:12px 0 0">No exercises yet. Add the first one below.</p>'}${rows}
    <button class="ghost wide exadd" data-act="pexadd" style="margin-top:10px">${plusSvg}Add an exercise</button>
    ${p.order.length > 1 ? `<div class="row exacts" style="margin-top:14px"><button class="ghost" data-act="smove" data-k="-1"${i === 0 ? ' disabled' : ''}>Move earlier<span class="sr">: ${esc(called)}</span></button><button class="ghost" data-act="smove" data-k="1"${i === p.order.length - 1 ? ' disabled' : ''}>Move later<span class="sr">: ${esc(called)}</span></button></div>` : ''}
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
  // The only exercise of a workout cannot be removed, only swapped.
  const drop = pchg && ses.x.length > 1 ? `<div class="row del"><button class="ghost danger" data-act="pexdrop">${isArmed('pexdrop') ? 'Tap again to remove it' : 'Remove from this workout'}</button></div>` : '';
  return {
    title: pchg ? `Change ${esc(exOf(pchg).n)}` : 'Add an exercise',
    sub: pchg ? `${esc(planName(ses.n, ses.t))} changes from the next workout` : `It goes at the end of ${esc(planName(ses.n, ses.t))}`,
    body: `${drop}${finderHtml(planPlace)}`,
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
    const at = programme().s[progEdit],
      name = at ? planName(at.n, at.t) : 'The workout';
    if (!progRemoveSession(progEdit)) return refuse('This workout is in progress. Finish it first.');
    save();
    closeSheet();
    render(true);
    toast(`${name} removed`);
  },
  pexchg(k) {
    pchg = k;
    freshList(planPlace);
    disarm('pexdrop');
    openSheet('pexchange');
  },
  pexadd() {
    pchg = null;
    freshList(planPlace);
    openSheet('pexchange');
  },
  pexto: (k) => useProgExercise(k),
  pexown(name) {
    const k = typedExercise(name);
    if (k) useProgExercise(k);
  },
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
/** Opens a workout on a day with these exercises, and the weights of last time in them. One that was begun there goes on. */
function openWorkout(day: string, name: string, plan: readonly Prescription[], d: string) {
  // One of the plan that was begun and not finished goes on. A new one has an id of its own: two phones that had not seen
  // each other's both called theirs by the day, and only one stayed.
  const begun = day === OWN ? undefined : Object.values(S.lifts).find((s) => s.date === d && s.day === day && !s.done),
    id = begun?.id ?? `${d}-${day}-${uid()}`;
  if (!S.lifts[id]) {
    // The workout is given the name and the exercises it starts with, so later programme edits never change it.
    const s: Session = (S.lifts[id] = { id, day, date: d, ex: {}, name, plan: plan.map((x): Prescription => [...x]), t0: Date.now(), done: 0, ...(d === today() ? {} : { back: 1 }) });
    for (const [k, n] of plan) {
      s.ex[k] = Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
      lastWeights(s, k);
    }
  }
  S.active = id;
  haptic('press');
  save();
  showWorkout();
}
function startSession(day: string) {
  const ses = programme().s[day];
  if (!ses?.x.length) {
    // An empty session from the person's own programme: take them to the editor to fill it.
    progEdit = day;
    disarm('progsdel');
    openSheet('prog');
    return;
  }
  openWorkout(day, planName(ses.n, ses.t), ses.x, trainDay());
}
/** Begins a workout from its page: one of the plan by its key, any other under its own name. One that is open is gone back to. */
export function startThis(day: string, name: string, x: readonly Prescription[]) {
  if (sheet) closeSheet();
  if (inProgress()) return showWorkout();
  openWorkout(day || OWN, name, x, trainDay());
}
/** Begins a workout with these exercises, each with as many sets as last time. */
function startOwn(ks: string[]) {
  if (!ks.length) return;
  const plan = ks.map((k): Prescription => {
    const row = newRow(k, exOf(k).n),
      n = lastSets(k)?.length;
    if (n) row[1] = Math.min(n, 10);
    return row;
  });
  openWorkout(OWN, ownName(plan), plan, trainDay());
}
const cur = () => (S.active ? S.lifts[S.active] : null);
/** Sets whose tick was taken off again, as "workout id|exercise|set": reps left in one do not count at the finish. */
const unticked = new Set<string>();
/** Sets whose reps came from the tick and were not typed, and which they were, so taking the tick off empties them again. */
const filled = new Map<string, number>();
// Leaving Train closes a past workout that was opened to fix it: it was finished all along, and its changes are saved.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    if (/^#train\b/.test(location.hash)) return;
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
  if ($('#view .setw')) return; // the next set stands where this one stood
  if (t.wait) reveal($('#view .rirq'));
  else if (t.jump && t.to) reveal(document.getElementById(exDomId(t.to)), 'start');
  else if (t.show) reveal($(`#view .chk[data-act="tickset"][data-k="${CSS.escape(t.show.join('|'))}"]`)?.closest('.set'));
  else reveal($('#view .sfin'));
};

/** Exercises done with your own weight where some was hung on: they have the box for the kilos from then on. */
const loads = new Set<string>();
export const hasLoad = (s: Session, k: string) => loads.has(`${s.id}|${k}`);
act({
  addkg(k) {
    const s = cur();
    if (!s) return;
    loads.add(`${s.id}|${k}`);
    render(true);
    document.querySelector<HTMLInputElement>(`[data-set="${CSS.escape(`${k}|${staged(s) ? (onShow(s)?.[1] ?? 0) : 0}|kg`)}"]`)?.focus();
  },
  actopen: (k) => openActivity(k || today()),
  /** From the search: what was typed is a walk or a sport. */
  actfor: (k) => openActivity(trainPart() === 'day' ? trainDay() : today(), k),
  sess(k) {
    sessKey = k;
    openSheet('sess');
  },
  /** The exercises to begin a workout with. With one open they are added to it. */
  picknew() {
    const open = inProgress();
    // On another day than its own there is nothing to add to: it was opened there and then, without a word about the day.
    if (open && open.date !== trainDay()) return refuse('Finish the workout in progress first');
    if (open) showWorkout();
    openPicker();
  },
  startown: () => startOwn(picks),
  /** One exercise, straight from its page: into the workout that is open, or a new one with it. */
  exlog(k) {
    const key = hasKey(LIB, k) || k.startsWith('u:') ? k : typedExercise(k),
      s = cur();
    if (!key) return;
    if (!s) return startOwn([key]);
    showWorkout();
    if (planOf(s).some((x) => x[0] === key)) {
      openFin.add(`${s.id}|${key}`);
      render(true);
      return void toExercise(key);
    }
    chg = null;
    useExercise(key);
  },
  /** The same exercises once more, with today's date and the weights of that day or later. */
  again(k) {
    const s = S.lifts[k];
    if (!s) return;
    if (inProgress()) return refuse('Finish the workout in progress first');
    const all = planOf(s),
      plan = all.flatMap((x, i): Prescription[] => {
        if (!doneSets(s, x[0])) return [];
        const [ex, , range, rest, ss] = x,
          sets = Math.min(s.ex[ex].length, 20);
        return [ss === 1 && all[i + 1] && doneSets(s, all[i + 1][0]) ? [ex, sets, range, rest, 1] : [ex, sets, range, rest]];
      });
    if (!plan.length) return refuse('No sets were ticked in it');
    const inPlan = programme().order.includes(s.day);
    openWorkout(inPlan ? s.day : OWN, inPlan ? sessionName(s) : ownName(plan), plan, today());
  },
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
    freshList(pickPlace);
    disarm('ex'); // a swap or a removal waiting for its second tap was about another exercise
    openSheet('exchange');
  },
  exadd: () => openPicker(),
  exto(k) {
    const s = cur();
    if (!s || !chg) return pickOne(k);
    if (sureToLose(s, chg, `exto|${k}`)) useExercise(k);
  },
  /** What was typed in the search, as an exercise of their own. */
  exown(name) {
    const k = typedExercise(name),
      s = cur();
    if (!k) return;
    if (s && planOf(s).some((x) => x[0] === k)) return refuse('That exercise is already in this workout');
    if (s && chg) return void (sureToLose(s, chg, 'exown') && useExercise(k));
    pickOne(k);
    freshList(pickPlace); // the box is empty again for the next one
    renderSheet();
  },
  // "Swap to this" on the page of an exercise (src/views/exercise.ts).
  exswap(k) {
    const [from, to] = cut(k, 1),
      s = cur();
    if (!s || (doneSets(s, from) && !arm(`exswap|${to}`, drawSheet('exercise', '[data-act="exswap"]')))) return;
    chg = from;
    useExercise(to);
  },
  exdrop() {
    const s = cur();
    if (!s || !chg || !sureToLose(s, chg, 'exdrop')) return;
    const name = exOf(chg).n;
    if (!removeExercise(s, chg)) return;
    nameOwn(s);
    renameRest(s);
    save();
    closeSheet();
    render(true);
    if (staged(s)) toStage();
    toast(`${name} removed from this workout`);
  },
  start(k) {
    if (inProgress()) return showWorkout();
    startSession(k);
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
    if (odd && !sureOf(`${s.id}|${k}|${odd[1]}`)) return refuse(`${odd[0]} If ${odd[1]} is right, tap ${tickName(s, +i)} again.`, setRow(k));
    if (odd) carryOn(s, ex, +i, slipped?.box === `${k}|kg` ? slipped.was : '');
    slipped = sure = null;
    restartIfStale(s);
    x.ok = x.ok ? 0 : 1;
    ticked = x.ok ? { id: `${s.id}|${k}`, at: performance.now() } : null;
    askRir = x.ok && !isTimed(rx[2]) && !loggedBack(s) ? { s: s.id, ex, i: +i } : null;
    const id = `${s.id}|${k}`;
    if (!x.ok) {
      delete x.rir;
      if (filled.get(id) === x.r) x.r = '';
      filled.delete(id);
      unticked.add(id);
      if (rest?.set === k) stopRest(); // the rest this set started
      lookAt(s, ex, +i);
    }
    if (x.ok) {
      haptic('tap');
      unticked.delete(id);
      const grey = greyReps(s.ex[ex], +i, lastSets(ex, s), rx[2]);
      if ((x.r === '' || x.r == null) && grey) {
        x.r = grey;
        filled.set(id, grey);
      }
      const t = afterTick(s, planOf(s), ex, !!askRir);
      // A superset goes straight on to the next exercise in it with no rest. Otherwise the rest, and the alert on a
      // locked phone, name what comes next: this exercise, its superset partner, the next one or the walk. There is
      // none in a past workout opened to fix it, and none once nothing is left to rest for.
      if (t.jump || !(rx[3] > 0) || s.done || loggedBack(s) || (!t.to && !uphill(s))) stopRest();
      else startRest(rx[3], t.name, s.id, k);
      if (askRir) askRir.wait = t.wait;
      // Straight on to the next set. While the question waits for its answer the exercise it is about stays.
      if (t.wait) lookAt(s, ex, +i);
      else lookAt(s, t.show?.[0], t.show?.[1]);
      save();
      // In the workout that is one set at a time, the button that was pressed goes away with its set: the next one takes the focus,
      // or a keyboard and a screen reader would be back at the top of the page after every set.
      const onStage = !!document.activeElement?.closest?.('.sgo');
      render(true);
      if (onStage) $<HTMLElement>('#view .sgo .btn')?.focus({ preventScroll: true });
      popTick(k);
      tickTab(k);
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
    lookAt(s, ex, +i);
    render(true);
  },
  usekg(k) {
    // The heavier weight the advice suggests, in every set still to do.
    const j = k.lastIndexOf('|');
    const rows = cur()?.ex[k.slice(0, j)],
      kg = num(k.slice(j + 1));
    if (!rows || kg == null || kg <= 0) return;
    rows.forEach((x, i) => !x.ok && typedIn.delete(`${cur()!.id}|${k.slice(0, j)}|${i}|kg`));
    // Typing the weight may already have carried it to every set, so the chip is redrawn away even when nothing changed.
    if (!fillWeight(rows, kg)) return render(true);
    haptic('tap');
    save();
    render(true);
    slideOn(document.querySelectorAll(`#${CSS.escape(exDomId(k.slice(0, j)))} .barp .pl`));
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
    const t = wait ? afterTick(s, planOf(s), ex, false) : null;
    if (t) lookAt(s, t.show?.[0], t.show?.[1]);
    save();
    render(true);
    if (t) moveOn(t);
  },
  addset(k) {
    const s = cur();
    if (!s) return;
    const a = (s.ex[k] ??= []),
      l = a[a.length - 1];
    a.push({ kg: l ? l.kg : '', r: '', ok: 0 });
    for (const f of ['kg', 'r']) typedIn.delete(`${s.id}|${k}|${a.length - 1}|${f}`); // a set that was there before may have been typed in
    renameRest(s);
    lookAt(s, k, a.length - 1);
    save();
    render(true);
  },
  finish() {
    const s = cur();
    if (!s) return;
    const again = !!s.done, // a past workout that was opened to fix it
      back = loggedBack(s);
    for (const [k, , reps] of planOf(s)) {
      const slip = (s.ex[k] ?? []).map((x) => setIssue(x, isTimed(reps))).find(Boolean);
      if (slip) return refuse(`${exOf(k).n}: ${slip[0].toLowerCase()}${slip.slice(1)}`);
      // A set that was typed and not ticked is about to count: a number that looks like a slip is asked about here too.
      const at = (s.ex[k] ?? []).findIndex((x, i) => !x.ok && +x.r > 0 && !unticked.has(`${s.id}|${k}|${i}`) && oddSet(x, beside(s, k, i))),
        odd = at >= 0 ? oddSet(s.ex[k][at], beside(s, k, at)) : null;
      if (odd) return refuse(`${exOf(k).n}: ${odd[0][0].toLowerCase()}${odd[0].slice(1)} If ${odd[1]} is right, ${staged(s) ? `tap ${tickName(s, at)}` : 'tick the set'} first.`);
    }
    // Reps typed into a set are a set that was done: the tick is easy to forget, and the reps would be lost.
    for (const [ex, rows] of Object.entries(s.ex)) rows.forEach((x, i) => !x.ok && +x.r > 0 && !unticked.has(`${s.id}|${ex}|${i}`) && (x.ok = 1));
    // With nothing done it is no workout: it would count for the week and move the plan on.
    if (!Object.values(s.ex).some((rows) => rows.some((x) => x.ok)))
      return refuse(again ? 'Tick the sets you did. To remove this workout, tap Delete workout.' : 'Tick the sets you did first. If you did none, tap Delete workout.');
    finishSession(s);
    stopRest();
    save();
    haptic('success');
    // It is seen on its day, where it was opened from.
    if (again || back) {
      openTrain('day', s.date);
      toast(again ? 'Workout updated' : `Saved for ${dayWord(s.date)}`);
      return;
    }
    render(true);
    showDone(s.id);
  },
  discard() {
    if (!arm('discard', drawTab('train', '[data-act="discard"]'))) return;
    const s = cur(),
      past = s && (s.done || loggedBack(s)) ? s.date : null; // one that was opened to fix it, or for an earlier day
    if (S.active) deleteSession(S.active);
    S.active = null;
    stopRest();
    save();
    if (past) openTrain('day', past);
    else render(true);
    toast('Workout deleted');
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
/** The row of a set, for a line under it. */
const setRow = (k: string) => {
  const box = document.querySelector(`[data-set="${CSS.escape(`${k}|kg`)}"]`);
  return box?.closest<HTMLElement>('.set') ?? box?.closest('.setw')?.querySelector<HTMLElement>('.sreps') ?? null;
};
/** Carries a weight on to the later sets, in their boxes too: drawing the screen again would swallow the tap that left the box. */
function carryOn(s: Session, ex: string, i: number, was: SetRow['kg']) {
  const rows = s.ex[ex],
    moved = carryWeight(rows, i, was, rows[i].kg);
  for (const j of moved) {
    const el = document.querySelector<HTMLInputElement>(`[data-set="${CSS.escape(`${ex}|${j}|kg`)}"]`);
    typedIn.delete(`${s.id}|${ex}|${j}|kg`);
    if (!el) continue;
    el.value = String(rows[j].kg);
    el.classList.add('sug');
  }
  // The plates follow the next set to do, which may be one that just took the new weight.
  if (moved.length) paintBar(ex, rows);
  paintGrey(s, ex);
}
/** The plates of an exercise follow its weight: the words at once, the drawn ones when the typing rests (`typing`). */
function paintBar(ex: string, rows: SetRow[], typing = false) {
  const at = `#${CSS.escape(exDomId(ex))}`,
    pl = document.querySelector(`${at} .plates`);
  if (pl) paintPlates(pl, plateLine(ex, rows));
  loadBar(document.querySelector<HTMLElement>(`${at} .barp`), sideOfBar(ex, onBar(rows)), typing ? 260 : 0);
}
/** The grey numbers follow the weight that is typed: what a box shows is what a tap on its circle logs. */
function paintGrey(s: Session, ex: string) {
  const last = lastSets(ex, s),
    range = planOf(s).find((e) => e[0] === ex)?.[2] ?? '';
  (s.ex[ex] ?? []).forEach((_, i, rows) => {
    const el = document.querySelector<HTMLInputElement>(`[data-set="${CSS.escape(`${ex}|${i}|r`)}"]`);
    if (el) el.placeholder = String(greyReps(rows, i, last, range) ?? '');
  });
}

/** The last `n` parts of a button's or box's key, with the exercise first. An exercise key from a backup can hold a "|" itself. */
const cut = (k: string, n: number): string[] => {
  const p = k.split('|');
  return [p.slice(0, -n).join('|'), ...p.slice(-n)];
};
let kgWas: { key: string; kg: SetRow['kg'] } | null = null;
/** Somebody is about to change this box: by typing, or with the wheel, which holds it for as long as the finger is on it. */
export function gripKg(key: string) {
  if (!key.endsWith('|kg')) return;
  const [ex, i] = cut(key, 2),
    row = cur()?.ex[ex]?.[+i];
  kgWas = row ? { key, kg: slipped?.box === key ? slipped.was : row.kg } : null;
}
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
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name !== 'sday') return;
    const s = cur(),
      d = pickedDay(t.value, today());
    if (!s) return;
    if (!d) return refuse('Pick a day in the last year, up to today', t);
    if (!moveSession(s, d)) return;
    save();
    render(true);
    toast(`Moved to ${dayWord(d)}`);
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.set) return;
    const s = setField(t);
    if (s) typedIn.add(`${s.id}|${t.dataset.set}`);
    t.classList?.remove('sug');
    if (s) unticked.delete(`${s.id}|${t.dataset.set.slice(0, t.dataset.set.lastIndexOf('|'))}`); // a number typed again counts again
    // Keep the plates line in step with the weight being typed.
    const [k] = cut(t.dataset.set, 2);
    if (s) paintBar(k, s.ex[k] ?? [], true);
    const wl = s ? document.querySelector(`#${CSS.escape(exDomId(k))} .warm`) : null;
    if (wl && s) paintWarm(wl, warmLine(k, s.ex[k] ?? []));
    if (s) paintGrey(s, k);
  });
  // The weight a set had when its box took focus. Typing changes the set as it goes, so this is what tells the
  // later sets that still had the old weight from one changed on purpose.
  document.addEventListener('focusin', (e) => gripKg((e.target as HTMLInputElement).dataset?.set ?? ''));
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
      return slip ? refuse(slip) : refuse(`${ask} Then ${staged(s) ? `tap ${tickName(s, +i)}` : 'tick the set'} again.`, setRow(`${ex}|${i}`));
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
    if (row.ok) paintTabs(s, ex);
    if (ask) refuse(ask, setRow(`${ex}|${i}`));
  });
}
