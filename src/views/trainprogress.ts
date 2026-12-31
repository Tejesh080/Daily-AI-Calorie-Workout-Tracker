// Progress in Train: how often, how much, how strong and which muscles, then every workout there is. It stood at the bottom of the
// Progress tab, two taps from where a workout is logged (owner, 29 December 2026: "The progress of the workouts made is also very hard
// to track in same section").
import { emptyState } from '../illustrations';
import { S, act, drawSheet, drawTab, leavers, openSheet, render, save, sheetClosers, sheetView, showMore } from '../app';
import { refuse } from '../feedback';
import { comeFrom } from '../effects';
import { liftHistory, liftSets } from '../history';
import { firstDay, isGymSession, isWorkout, sessions } from '../logic';
import { MAIN_LIFTS } from '../data/workouts';
import { exOf } from '../session';
import { MAX_LIFTS, moveOf, workoutDays } from '../state';
import { activeDays, trainWeeks, trainedDays, type TrainWeek } from '../trainstats';
import { DAYS, addDays, backSvg, dowOf, esc, fmt, nice, parseDate, signedKg, tickSvg, today } from '../util';
import { openExercise } from './exercise';
import { muscleCard } from './musclebody';
import { sessRow } from './pastworkout';
import { switchRow } from './remind';
import { sparkRow } from './sparkrow';
import { dial } from './things';
import { numEms } from './todaybits';

type LiftPt = { date: string; v: number };

/** One row of the Strength card: the lift, its estimated one-rep max, how much it changed and a small trend line. */
export function liftRow(name: string, pts: LiftPt[], k = ''): string {
  const a = pts[0].v,
    b = pts[pts.length - 1].v,
    diff = b - a,
    flat = Math.abs(diff) < 0.05,
    days = Math.max(1, Math.round((parseDate(pts[pts.length - 1].date).getTime() - parseDate(pts[0].date).getTime()) / 864e5)),
    weeks = Math.round(days / 7),
    // Two workouts four days apart are no week.
    long = days < 7 ? `${days} ${days === 1 ? 'day' : 'days'}` : `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  // After one workout there is nothing to be steady against.
  const change = pts.length < 2 ? '1 workout so far' : flat ? 'steady' : `${signedKg(diff)} kg in ${long}`;
  return sparkRow({
    name,
    num: b.toFixed(0),
    unit: 'kg',
    vs: pts.map((p) => p.v),
    note: change,
    tone: flat || pts.length < 2 ? 'flat' : diff > 0 ? 'up' : 'down',
    ...(k && { act: 'lifthist', k, more: 'See history' }),
  });
}

/** Every exercise with a ticked weighted set in a finished gym workout, with how many workouts it is in, most used first. */
export function liftChoices(): { k: string; n: number }[] {
  const n = new Map<string, number>();
  for (const s of sessions()) {
    if (!isGymSession(s)) continue;
    for (const k of Object.keys(s.ex)) if (liftSets(s, k).length) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n].map(([k, c]) => ({ k, n: c })).sort((a, b) => b.n - a.n || exOf(a.k).n.localeCompare(exOf(b.k).n));
}

/** The lifts chosen for the Strength card (the built-in ones when none were chosen), those with data, in the sheet's order. */
export function chosenLifts(): string[] {
  const have = new Set(liftChoices().map((c) => c.k));
  return S.prefs.lifts ? S.prefs.lifts.filter((k) => have.has(k)) : MAIN_LIFTS.filter((k) => have.has(k));
}

export function shownLifts(): string[] {
  const chosen = new Set(chosenLifts());
  return liftChoices().filter((c) => chosen.has(c.k)).map((c) => c.k);
}

/** Turns a lift on or off for the Strength card. False when it was refused because 8 are already chosen. */
export function toggleLift(k: string): boolean {
  const cur = chosenLifts();
  if (cur.includes(k)) S.prefs.lifts = cur.filter((x) => x !== k);
  else if (cur.length >= MAX_LIFTS) return false;
  else S.prefs.lifts = [...cur, k];
  return true;
}

export function liftPickSheet() {
  const on = new Set(chosenLifts());
  const rows = liftChoices()
    .map((c) => switchRow('liftsw', on.has(c.k), esc(exOf(c.k).n), `${c.n} ${c.n === 1 ? 'workout' : 'workouts'}`, ` data-k="${esc(c.k)}"`))
    .join('');
  return {
    title: 'Choose exercises',
    sub: `Up to ${MAX_LIFTS} show under Strength`,
    body: `<div class="card">${rows}</div>`,
    foot: '<div class="fput"><button class="btn wide" data-act="closesheet">Done</button></div>',
  };
}

sheetView('liftpick', liftPickSheet);
// Set when a lift was turned on or off: the Strength rows are drawn again when the sheet closes (the Choose exercises button stays, so focus returns to it).
let liftsChanged = false;
sheetClosers.push(() => {
  if (!liftsChanged) return;
  liftsChanged = false;
  drawTab('train', '#liftrows')();
});

/** What is lifted at most, one row for each of the exercises that were chosen. */
function strengthCard() {
  const any = liftChoices().length > 0;
  // This card is about weights lifted: people who train at home or walk see it once there is one.
  if (!any && moveOf(S.prefs) !== 'gym') return '';
  const lifts = shownLifts()
    .map((k) => {
      const pts = liftHistory(k).map((d): LiftPt => ({ date: d.date, v: d.e1 })).reverse();
      return pts.length ? liftRow(exOf(k).n, pts, k) : '';
    })
    .join('');
  const none = sessions().some((s) => s.done && isGymSession(s)) ? emptyState('rack', 'Type the kilos you lift in a workout to see them here.') : emptyState('rack', 'Finish a workout to start tracking your main lifts.', { label: 'Go to your workouts', act: 'trgo', k: 'day' });
  return `<div class="card"><h2>Strength</h2><p class="note" style="margin:0 0 6px">Heaviest you could lift once.${lifts ? ' Tap one to see how it went.' : ''}</p><div id="liftrows">${lifts || (any ? '<p class="note" style="margin:0">No lifts chosen yet.</p>' : none)}</div>${any ? `<button class="ghost wide" data-act="liftpick" style="margin-top:10px">Choose exercises</button>` : ''}</div>`;
}

const WEEKS = 8;
const many = (n: number, one: string) => `${fmt(n)} ${one}${n === 1 ? '' : 's'}`;
/**
 * This week: how many of the workouts that were planned, and three round meters that are full at as much as last week had. For someone who only walks or
 * plays, the minutes and the days. Until 29 December 2026 these were three numbers in a row like any others in the app.
 */
function weekCard(t = today()) {
  const all = trainWeeks(t, WEEKS),
    now = all[WEEKS - 1],
    last = all[WEEKS - 2],
    // Someone who walks has their walks here, not "0 workouts" for the eight weeks after the one time they lifted something.
    gym = all.some((w) => w.gym) && !(moveOf(S.prefs) === 'walk' && all.some((w) => w.acts)),
    planned = workoutDays(S.prefs).length,
    left = 7 - dowOf(t), // today is one of them
    days = activeDays(t);
  const big = (n: string, small: string) => `<span class="hnum num"><span class="big" style="--w:${numEms(n)}">${n}</span><small>${small}</small></span>`,
    mid = (n: string, small: string) => `<span class="c"><b class="num">${n}</b><small>${small}</small></span>`;
  if (!gym)
    return `<div class="card hero wkc"><h2>This week</h2><div class="nxt"><div>${big(fmt(now.min), `min of walks and sport`)}</div>${dial('wk-days', days / 7, 'var(--water)', mid(String(days), days === 1 ? 'day' : 'days'), 7)}</div>
  ${last.acts ? `<p class="note num">Last week: ${many(last.acts, 'time')}, ${fmt(last.min)}&nbsp;min</p>` : ''}</div>${weeksCard(all, 'Minutes', (w) => w.min, ' sea')}`;
  const ring = planned ? dial('wk-gym', now.gym / planned, 'var(--pro)', now.gym >= planned ? `<span class="c done">${tickSvg}</span>` : mid(String(left), left === 1 ? 'day left' : 'days left'), planned) : '';
  /** One meter: what it is now, against last week. */
  const meter = (id: string, name: string, c: string, n: number, was: number, unit = '') =>
    all.some((w) => (id === 'sets' ? w.sets : id === 'took' ? w.took : w.min))
      ? `<div class="mc">${dial(`wk-${id}`, was ? n / was : n ? 1 : 0, c, `<b class="num${unit ? ' un' : ''}">${fmt(n)}${unit ? `<small>${unit}</small>` : ''}</b>`)}<em>${name}</em>${was ? `<span class="of num">last week ${fmt(was)}</span>` : ''}</div>`
      : '';
  const meters = [meter('sets', 'Sets', 'var(--pro)', now.sets, last.sets), meter('took', 'Workouts', 'var(--fat)', now.took, last.took, 'min'), meter('min', 'Walk or sport', 'var(--water)', now.min, last.min, 'min')].filter(Boolean);
  return `<div class="card hero wkc"><h2>This week</h2><div class="nxt"><div>${big(String(now.gym), planned && now.gym <= planned ? `of ${many(planned, 'workout')}` : `${now.gym === 1 ? 'workout' : 'workouts'}${planned ? `, ${planned} planned` : ''}`)}${now.kg ? `<p class="note num">${fmt(now.kg)}&nbsp;kg lifted in all</p>` : ''}</div>${ring}</div>
  ${meters.length ? `<div class="wkm" style="--n:${meters.length}">${meters.join('')}</div>` : ''}</div>${all.some((w) => w.sets) ? weeksCard(all, 'Sets', (w) => w.sets) : weeksCard(all, 'Minutes', (w) => w.min + w.took)}`;
}
/** Eight weeks beside each other: sets, or minutes where no workout has any. Before the second week there is nothing to stand beside this one. */
function weeksCard(all: TrainWeek[], what: string, of: (w: TrainWeek) => number, colour = '') {
  const top = Math.max(1, ...all.map(of));
  if (!all.slice(0, -1).some((w) => of(w))) return '';
  const bar = (n: number, now: boolean) => {
    const cls = [now && 'on', !n && 'none'].filter(Boolean).join(' ');
    return `<span${cls && ` class="${cls}"`}><b class="num">${n || ''}</b><span class="w8t">${n ? `<i style="height:${Math.max(12, (n / top) * 94).toFixed(0)}%"></i>` : ''}</span></span>`;
  };
  return `<div class="card"><h2>${what} a week</h2><div class="w8${colour}" aria-hidden="true">${all.map((w, i) => bar(of(w), i === all.length - 1)).join('')}</div><p class="w8f" aria-hidden="true"><span>${nice(all[0].mon)}</span><span>This week</span></p><p class="sr">${what} in each of the last ${all.length} weeks: ${all.map((w) => fmt(of(w))).join(', ')}.</p></div>`;
}

/** The month on show ("2026-12"), or null for this one. */
let month: string | null = null;
const addMonth = (m: string, by: number) => {
  const [y, n] = m.split('-').map(Number),
    d = new Date(y, n - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A month with the days that were trained. A tap on a day opens it. */
export function monthCard(t = today()) {
  const now = t.slice(0, 7),
    m = month && month < now ? month : now,
    first = `${m}-01`,
    did = trainedDays(m),
    [y, n] = m.split('-').map(Number),
    long = new Date(y, n, 0).getDate(),
    // An earlier day can be logged as well, so the month before is always there.
    from = [firstDay(t).slice(0, 7), addMonth(now, -1)].sort()[0];
  const cells = Array.from({ length: long }, (_, i) => {
    const d = addDays(first, i),
      x = did.get(d);
    if (d > t) return `<span class="cday off" aria-hidden="true"><i>${i + 1}</i></span>`;
    return `<button class="cday${x?.gym ? ' gym' : ''}${x?.act ? ' act' : ''}${d === t ? ' tdy' : ''}" data-act="trday" data-k="${d}" aria-label="${nice(d)}, ${x?.gym ? `workout${x.act ? ' and walk or sport' : ''}` : x?.act ? 'walk or sport' : 'nothing logged'}"><i${d === t ? ' class="sgl"' : ''}>${i + 1}</i></button>`;
  }).join('');
  const days = [...did.values()],
    g = days.filter((x) => x.gym).length,
    a = days.filter((x) => x.act).length;
  return `<div class="card calc"><div class="calh"><h2 id="calm">${MONTH[n - 1]}${y === parseDate(t).getFullYear() ? '' : ` ${y}`}</h2><span class="calb"><button class="x" data-act="calmove" data-k="-1" aria-label="The month before"${m <= from ? ' disabled' : ''}>${backSvg}</button><button class="x next" data-act="calmove" data-k="1" aria-label="The month after"${m === now ? ' disabled' : ''}>${backSvg}</button></span></div>
  <div class="calg" role="group" aria-labelledby="calm">${DAYS.map((d) => `<span class="calw" aria-hidden="true">${d[0]}</span>`).join('')}${'<span></span>'.repeat(dowOf(first))}${cells}</div>
  ${g || a ? `<p class="calk">${g ? `<span><i class="kg"></i>Workout, ${many(g, 'day')}</span>` : ''}${a ? `<span><i class="ka"></i>Walk or sport, ${many(a, 'day')}</span>` : ''}</p>` : ''}</div>`;
}

/** The line under the title of this part: how much there is to look back on, and since when. The walks where there are no workouts, and for someone who walks. */
export function sinceLine(t = today()) {
  const done = sessions().filter((s) => s.done),
    gym = done.filter(isWorkout),
    acts = done.filter((s) => !isWorkout(s)),
    walks = !gym.length || (acts.length > 0 && moveOf(S.prefs) === 'walk'),
    all = walks ? acts : gym,
    first = all[all.length - 1]?.date;
  if (!first) return 'Nothing logged yet';
  // Workouts by their days, as in the week and on the calendar.
  const n = !walks ? many(new Set(gym.map((s) => s.date)).size, 'workout') : acts.length === 1 ? '1 walk or sport' : `${fmt(acts.length)} walks and sports`;
  return first === t ? `${n} so far` : `${n} since ${nice(first, first.slice(0, 4) !== t.slice(0, 4))}`;
}

/** How many past workouts the list shows; "Show older" adds to it. */
const PAST_STEP = 10;
let pastShown = PAST_STEP;
leavers.push((left) => left === 'train' && ([month, pastShown] = [null, PAST_STEP]));
function allCard() {
  const done = sessions().filter((s) => s.done);
  return `<div class="card"><h2>All workouts</h2>${done.length ? `<ul class="list">${done.slice(0, pastShown).map((s) => sessRow(s)).join('')}</ul>${done.length > pastShown ? `<button class="ghost wide" data-act="pastmore" style="margin-top:10px">Show older (${done.length - pastShown} more)</button>` : ''}` : emptyState('workout', 'No workouts yet. Workouts, walks and sport you log show here.', { label: 'Log a walk or sport', act: 'actopen' })}</div>`;
}

export const trainProgress = () => `${monthCard()}${sessions().some((s) => s.done) ? weekCard() : ''}${strengthCard()}${muscleCard()}${allCard()}`;

act({
  lifthist: (k) => openExercise(k, 'sets'),
  liftpick() {
    openSheet('liftpick');
  },
  liftsw(k) {
    if (!toggleLift(k)) return refuse(`Up to ${MAX_LIFTS} lifts`);
    liftsChanged = true;
    save();
    drawSheet('liftpick', `[data-act="liftsw"][data-k="${CSS.escape(k)}"]`)();
  },
  pastmore() {
    pastShown += PAST_STEP * 2;
    showMore('#view [data-act="pastw"]', () => render(true));
  },
  calmove(k) {
    const now = today().slice(0, 7),
      to = addMonth(month && month < now ? month : now, k === '1' ? 1 : -1);
    month = to < now ? to : null;
    drawTab('train', '.calc')();
    comeFrom(document.querySelectorAll('#view .calg'), k === '1' ? 1 : -1);
  },
});
