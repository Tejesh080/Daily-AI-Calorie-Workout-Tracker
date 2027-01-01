// Train by day: the week on top, one tap to any day before, and everything that was done on that day, with a way to add what is missing
// (owner, 29 December 2026: "We can't go to previous days and see what's happening there. And the progress if you have done walking,
// it's only showing walking on the previous days").
import { S, act, drawn, go, leavers, partOf, render, save } from '../app';
import { comeFrom, drawOut, growUp, settleIn } from '../effects';
import { EDIT_DAYS_BACK } from '../entryedit';
import { pickedDay } from '../foodlog';
import { firstDay, isGymSession, isWorkout, leavePast, sessionName, sessions } from '../logic';
import { stepsOf } from '../steps';
import { workoutDays, type Session } from '../state';
import { DAYS, addDays, dayWord, dowOf, esc, fmt, nice, onDay, parseDate, today } from '../util';
import { freshPlace, searchSvg } from './exlist';
import { sessRow } from './pastworkout';
import { seg } from './statblock';
import { clampDay, stripEnd } from './todaybits';
import { resting } from './train';
import { dayCard } from './trainhome';

export type TrainPart = 'day' | 'progress' | 'moves';
const PARTS: [TrainPart, string][] = [['day', 'Workouts'], ['progress', 'History']];
const V = {
  part: 'day' as TrainPart,
  /** The day that is looked at, or null for today. */
  day: null as string | null,
  /** The open workout was put aside for a moment, to look at something else in Train. */
  away: false,
  /** The day was opened from the calendar of the progress part: how far that was scrolled, for the way back to it. */
  cal: null as number | null,
};
export const trainPart = () => V.part;
export const trainDay = () => clampDay(V.day, today());
/** The workout on show, in progress or opened to fix it. None while it is put aside. */
export const shownWorkout = (): Session | null => (S.active && !V.away ? (S.lifts[S.active] ?? null) : null);
partOf.train = () => (S.active && !V.away ? (resting() ? 'rest' : 'workout') : V.part);

/** Train as it opens: today, and the open workout if there is one. */
export function freshTrain() {
  Object.assign(V, { part: 'day', day: null, away: false, cal: null });
}
leavers.push((left) => left === 'train' && freshTrain());
/** Opens a part of Train, or a day in it, from anywhere. A workout in progress waits; a past one that was open is closed. */
export function openTrain(part: TrainPart = 'day', day: string | null = null) {
  if (leavePast()) save();
  Object.assign(V, { part, day: day && day !== today() ? day : null, away: !!S.active, cal: null });
  to();
}
/** Back to the open workout, on the day it belongs to. */
export function showWorkout() {
  const s = S.active ? S.lifts[S.active] : null;
  if (!s) return;
  Object.assign(V, { part: 'day', day: s.date === today() ? null : s.date, away: false, cal: null });
  to();
}
function to() {
  go('train');
  render(true);
  window.scrollTo?.(0, 0);
}
/** A tap on the tab that is lit already: today and its workout again. */
export function trainTapped() {
  freshTrain();
  render(true);
}
/** Out of the open workout, to look at another part of Train. One in progress goes on; a past one is saved and closed. */
function putAway() {
  const s = shownWorkout();
  if (!s) return;
  if (leavePast()) save();
  else V.away = true;
  V.day = s.date === today() ? null : s.date;
  V.part = 'day';
  render(true);
  window.scrollTo?.(0, 0);
}
/** Something else than today in Train is on show: an open workout, another day, or one of the other parts. */
export const trainInside = () => !!shownWorkout() || V.part !== 'day' || trainDay() !== today();
/** Whether the day on show was opened from the calendar, which is where Back leads then. */
export const fromCalendar = () => V.cal != null;
function toCalendar() {
  const y = V.cal ?? 0;
  Object.assign(V, { part: 'progress', day: null, cal: null });
  render(true);
  window.scrollTo?.(0, y);
}
/** The phone's own Back: as the button at the top of the screen, and out of another part to today. */
export const trainBack = () => (shownWorkout() ? putAway() : fromCalendar() ? toCalendar() : trainTapped());

/**
 * The two parts of Train, and the round button that opens the search, where it stands on Meals too: a page of its own, one tap from the first (owner,
 * 29 December 2026: “Why can't there be a search option on top”). It takes a line of what was done as well, “bench 40 3x8”.
 */
export const partsBar = () => `<div class="xtop">${seg('trpart', PARTS, V.part, 'Part of Train')}<button class="x" data-act="trfind" aria-label="Search, or type what you did">${searchSvg}</button></div>`;

const calSvg = '<svg class="wkcal" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>';
/** Everything that was finished on a day, the first of the day first. */
const doneOn = (d: string) => sessions().filter((s) => s.done && s.date === d).reverse();

/** Seven days, each a button, and the calendar for any other. A filled day had a workout, a ring round it is a walk or sport: the marks of the month in the progress part. */
export function trainStrip(d: string): string {
  const t = today(),
    end = stripEnd(d, t),
    first = firstDay(t),
    gym = workoutDays(S.prefs);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(end, i - 6),
      w = dowOf(day),
      plan = gym.includes(w),
      done = doneOn(day),
      did = done.some(isWorkout),
      missed = plan && !did && day < t && day >= first,
      says = done.length ? [...new Set(done.map(sessionName))].join(', ') : missed ? 'workout day, nothing logged' : plan && day >= t ? 'workout day' : 'nothing logged';
    const cls = `${did ? 'did' : missed ? 'gym miss' : plan && day >= first ? 'gym' : ''}${done.some((x) => !isWorkout(x)) ? ' act' : ''}`;
    return `<button class="${day === d ? 'now' : ''}${day === t ? ' tdy' : ''}" data-act="trday" data-k="${day}" aria-pressed="${day === d}" aria-label="${nice(day)}${day === t ? ', today' : ''}, ${esc(says)}"><span class="wl" data-l="${DAYS[w][0]}"></span><span class="r ${cls}">${parseDate(day).getDate()}</span></button>`;
  }).join('');
  return `<div class="wk trwk" role="group" aria-label="Week">${days}<label class="wkpick">${calSvg}<span class="sr">Pick a day</span><input type="date" name="trpick" aria-label="Pick a day" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value=""></label></div>`;
}

/** What was done on a day: a card for each workout with its exercises and sets, and one for walks, sports and steps (`walked`: unless they are on show already). '' for nothing. */
export function dayDone(d: string, walked = true): string {
  const all = doneOn(d),
    gym = all.filter(isGymSession),
    acts = all.filter((s) => !isGymSession(s)),
    past = d !== today(),
    st = walked && (past || acts.length) ? stepsOf(S.days[d]) : null;
  const moved = acts.length ? `<div class="card dcard"><h2>${acts.some(isWorkout) ? 'Logged in minutes' : 'Walks and sport'}</h2><ul class="list">${acts.map((s) => sessRow(s, false)).join('')}</ul></div>` : '',
    steps = st ? `<div class="card stepd"><h2>Steps</h2><b class="num">${fmt(st)}</b></div>` : '';
  return (gym.length ? dayCard(d) : '') + moved + steps;
}
/** Nothing was logged on a day that is over. */
export const dayEmpty = (d: string) => `<p class="empty dnone">Nothing logged ${onDay(d)}.</p>`;

/** The way to log by exercise: it looks like the search it opens. */
export const findBtn = () => `<button class="exq exqb" data-act="picknew">${searchSvg}<span>Find an exercise to log</span></button>`;

/** "For yesterday", "For Mon 22 Dec": which day a sheet logs to. '' for today. */
export const forDay = (d: string) => (d === today() ? '' : `For ${dayWord(d)}`);

act({
  trpart(k) {
    const p = PARTS.find(([x]) => x === k)?.[0];
    if (!p) return;
    V.part = p;
    V.day = V.cal = null; // the other parts are about every day, and what is logged from them is for today
    render(true);
  },
  /** To a part of Train from another tab. */
  trgo: (k) => openTrain(PARTS.find(([x]) => x === k)?.[0] ?? 'day'),
  /** The search over exercises, workouts and what somebody did, with the keyboard up. */
  trfind() {
    freshPlace('lib'); // what was typed before has been logged or looked at
    V.part = 'moves';
    V.day = V.cal = null;
    render(true);
    window.scrollTo?.(0, 0);
    document.querySelector<HTMLInputElement>('#view [data-exq]')?.focus();
  },
  trday(k) {
    const from = V.part;
    if (from !== 'day') V.cal = window.scrollY || 0; // from the calendar of the progress part, and back to it
    V.part = 'day';
    V.day = clampDay(k, today()) === today() ? null : k;
    render(true);
    if (from !== 'day') window.scrollTo?.(0, 0);
  },
  trtoday() {
    V.part = 'day'; // also out of the search
    V.day = V.cal = null;
    render(true);
    window.scrollTo?.(0, 0);
  },
  trcal: toCalendar,
  traway: putAway,
  trback: showWorkout,
});
if (typeof document !== 'undefined')
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | null;
    if (t?.name !== 'trpick') return;
    const d = pickedDay(t.value, today());
    if (!d) return;
    V.day = d === today() ? null : d;
    render(true);
  });

/** What of Train was on show last: the part and the day, so that another one comes in from its own side, once. */
let shown = '';
drawn.push(() => {
  const now = document.body.dataset.tab === 'train' && !shownWorkout() ? `${V.part === 'day' ? 0 : V.part === 'progress' ? 1 : 2}|${trainDay()}` : '',
    was = shown;
  if (now === was || typeof document.querySelectorAll !== 'function') return;
  shown = now;
  if (!now) return;
  const all = <T extends Element>(s: string) => document.querySelectorAll<T>(`#view ${s}`);
  // A tab that was just opened comes in by itself (body.enter).
  if (was) comeFrom([...all('.trainw>*')].filter((el) => !el.matches('.xtop,.trwk')), now > was ? 1 : -1);
  if (was && was[0] === now[0]) settleIn(all('.trwk .now')[0]);
  if (V.part === 'progress') {
    growUp(all('.wks .pls i'));
    drawOut(all('.lift svg'));
  }
});
