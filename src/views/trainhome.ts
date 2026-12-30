// The first page of Train and what it leads to: the next workout of the plan with its picture, one's own workouts, and ready ones to choose by kind
// (owner, 29 December 2026: “Why can't there be a search option on top”, “create a bunch of different workouts just like other apps”; the drawing is
// prototypes/2026-12-29-train-new/). Whoever shows the exercises is on every picture (src/coach.ts). One that is on the way is src/views/train.ts.
import { ARM_MIN_MS, S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, leavers, openSheet, render, renderSheet, save, sheet, sheetView, toast } from '../app';
import { burnAll, burnText } from '../burn';
import type { KindId } from '../data/ideas';
import { newRow, type Prescription } from '../data/workouts';
import { typedExercise } from '../exercises';
import { refuse } from '../feedback';
import { exThumb } from '../illustrations';
import { KINDS, KIND_IDS, coverUrl, inKind, kcalOf, keep, keptAs, kindPic, letGo, minutesOf, movesIn, myWorkouts, ready, repFilm, setsIn, workoutById, type Workout } from '../kinds';
import { inProgress, isGymSession, nextDay, sessionName, sessions } from '../logic';
import { reduced, scrollBehavior } from '../motion';
import { haptic } from '../native';
import { exCount, exOf, ownName, timeOf } from '../session';
import { logLine, oddLine, readLine, type Line } from '../setline';
import { moveOf, type Session } from '../state';
import { dayWord, esc, fmt, minusSvg, plusSvg, tickSvg, today, withUnits } from '../util';
import { drawPlace, finderHtml, freshList, freshPlace, goSvg, lately, moveRow, place, searchSvg } from './exlist';
import { sessCard } from './pastworkout';
import { hasTicks, setsLine, setsReps, startThis } from './train';
import { dayDone, openTrain, trainDay } from './traindays';

const nb = (s: string) => s.replace(/ /g, '&nbsp;');
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const img = (name: string, lazy = true) => `<img src="${esc(coverUrl(name))}" alt="" decoding="async"${lazy ? ' loading="lazy"' : ''}>`;
const facts = (w: Workout) => `${nb(`${minutesOf(w)} min`)}, ${w.at}, ${nb(`about ${fmt(kcalOf(w))} kcal`)}`;

// ---------- the first page ----------
/** Search, or one line of what was done. It opens the page of exercises with the keyboard up. */
export const findTop = () => `<button class="exq exqb tfind" data-act="trfind">${searchSvg}<span>Search, or type what you did</span></button>`;

const gymOf = (d: string) => sessions().filter((s) => s.done && s.date === d && isGymSession(s)).reverse();
/** What the workouts of one day are called together: the name of the only one, or what they were for. */
export const dayName = (list: readonly Session[]): string => {
  if (list.length === 1) return sessionName(list[0]);
  const x = new Map<string, Prescription>();
  for (const s of list) for (const [k, rows] of Object.entries(s.ex)) if (rows.some((r) => r.ok)) x.set(k, [k, rows.length, '', 0]);
  return ownName([...x.values()]);
};
const setsDone = (list: readonly Session[]) => list.reduce((a, s) => a + Object.values(s.ex).flat().filter((x) => x.ok).length, 0);

/** What was done today, in one row. */
export function doneToday(t = today()): string {
  const all = sessions().filter((s) => s.done && s.date === t),
    gym = gymOf(t),
    acts = all.filter((s) => !isGymSession(s)).reverse();
  if (!gym.length && !(moveOf(S.prefs) === 'walk' ? 0 : acts.length)) return '';
  const time = timeOf(gym),
    kcal = burnText(burnAll(gym), true),
    says = [gym.length ? many(setsDone(gym), 'set') : '', time ? `${time.about ? 'about ' : ''}${time.min} min` : '', kcal, ...acts.map((s) => `${sessionName(s).toLowerCase()} ${s.min} min`)].filter(Boolean);
  return `<button class="card tdone" data-act="daydone" data-k="${t}"><span class="tdk">${tickSvg}</span><span class="tdt"><b>Done today: ${esc(gym.length ? dayName(gym) : sessionName(acts[0]))}</b><small class="num">${says.map((x) => nb(esc(x))).join(', ')}</small></span>${goSvg}</button>`;
}
/** Everything that was done on a day, each to look at, change or do again. */
let doneDay = '';
sheetView('daydone', () => {
  const d = doneDay || today();
  return { title: d === today() ? 'Done today' : `Done ${dayWord(d)}`, body: dayDone(d) || '<p class="empty">Nothing logged yet.</p>' };
});
/**
 * The workouts of a day as one card, called after what was done. Until 29 December 2026 every start was a card of its own: somebody who began twice had
 * two, of one minute each. With more than one in it, Edit asks which.
 */
export function dayCard(d: string): string {
  const list = gymOf(d);
  if (list.length < 2) return list.map(sessCard).join('');
  const time = timeOf(list),
    rows = list.flatMap((s) => Object.entries(s.ex).flatMap(([k, x]) => (x.some((r) => r.ok) ? [{ k, x: x.filter((r) => r.ok) }] : []))),
    by = new Map<string, { k: string; x: (typeof rows)[number]['x'] }>();
  for (const r of rows) by.set(r.k, { k: r.k, x: [...(by.get(r.k)?.x ?? []), ...r.x] });
  return `<div class="card dcard"><h2>${esc(dayName(list))}</h2><p class="note num dnums">${[many(setsDone(list), 'set'), time && `${time.about ? 'about ' : ''}${time.min} min`, burnText(burnAll(list), true)].filter(Boolean).map((x) => nb(x as string)).join(', ')}</p>
  <ul class="list pwl">${[...by.values()].map(({ k, x }) => `<li><button class="pwx pwb" data-act="exshow" data-k="${esc(k)}">${exThumb(k, exOf(k).n)}<span><b>${esc(exOf(k).n)}</b><span class="num">${setsLine(x, k.startsWith('u:') ? false : isHold(k))}</span></span>${goSvg}</button></li>`).join('')}</ul>
  <div class="dparts">${list.map((s) => `<button class="ghost" data-act="pastw" data-k="${esc(s.id)}">Edit ${esc(sessionName(s))}</button>`).join('')}</div></div>`;
}
const isHold = (k: string) => /\bs$/.test(newRow(k, exOf(k).n)[2]);

/** The workout that comes next in the plan, with its picture: what the page is for. */
function heroCard(): string {
  const id = nextDay(),
    w = workoutById(id)!;
  if (!w.x.length) return `<div class="card hero nextup"><h2>Next: ${esc(w.n)}</h2><p class="note">No exercises yet</p><button class="btn wide" data-act="progedit" data-k="${esc(id)}">Add exercises</button></div>`;
  return `<div class="wc whero" style="--g:var(--g-${w.kind})">${img(`w-${w.pic}`, false)}<button class="wtap" data-act="wkopen" data-k="${esc(id)}"><small>Next in your plan</small><b>${esc(w.n)}</b><span class="num">${exCount(w.x.length)}, ${nb(`about ${minutesOf(w)} min`)}</span></button><button class="btn wgo" data-act="wkstart" data-k="${esc(id)}">Start<span class="sr"> ${esc(w.n)}</span></button></div>`;
}
const mineCard = (w: Workout, next: string) =>
  `<button class="wmine" data-act="wkopen" data-k="${esc(w.id)}"><span class="wc" style="--g:var(--g-${w.kind})">${img(`w-${w.pic}`)}${w.id === next ? '<span class="wtag">Next</span>' : ''}</span><b>${esc(w.n)}</b><small class="num">${w.x.length ? `${exCount(w.x.length)}, ${nb(`${minutesOf(w)} min`)}` : 'No exercises yet'}</small></button>`;
const kindTile = (k: KindId) => `<button class="wc wtile" style="--g:var(--g-${k})" data-act="kindopen" data-k="${k}">${img(`t-${k}`)}<span class="wtx"><b>${KINDS[k]}</b><small>${many(inKind(k).length, 'workout')}</small></span></button>`;
const walkTile = () => `<button class="wc wtile wwide" style="--g:var(--g-walk)" data-act="actopen" data-k="${trainDay()}">${img('w-walk')}<span class="wtx"><b>Walk or sport</b><small>Log the minutes</small></span></button>`;
export const myRow = () => `<div class="sec wsec"><h2>My workouts</h2><button class="ghost" data-act="wknew">${plusSvg}New<span class="sr"> workout</span></button></div>
  <div class="wswipe" role="group" aria-label="My workouts">${myWorkouts().map((w) => mineCard(w, nextDay())).join('')}</div>`;
export const kindTiles = () => `<div class="sec wsec"><h2>Choose a workout</h2></div><div class="wtiles">${KIND_IDS.map(kindTile).join('')}${walkTile()}</div>`;
/** The first page, for today. `running` is the workout in progress, in place of the next one. */
export const trainHome = (running: string, plan: string) => `${findTop()}${running}${doneToday()}${running ? '' : heroCard()}${myRow()}${kindTiles()}${plan}
  <p class="note endnote">New to this, or have an injury or a health condition? Ask a trainer or physio to watch you first.</p>`;

// ---------- one kind ----------
const K = { id: 'upper' as KindId, max: 0, at: '' as '' | 'gym' | 'home', all: false };
const readyRow = (w: Workout) => `<li><button class="wrow" data-act="wkopen" data-k="${esc(w.id)}"><span class="wc" style="--g:var(--g-${w.kind})">${img(`w-${w.pic}`)}</span><span><b>${esc(w.n)}</b><small class="num">${facts(w)}</small></span>${goSvg}</button></li>`;
const cover = (pic: string, kind: string, film = '') =>
  `<div class="wc wcov" style="--g:var(--g-${kind})">${img(pic, false)}${film && !reduced() ? `<video class="wrep" src="${esc(film)}" muted playsinline autoplay preload="auto" aria-hidden="true"></video>` : ''}</div>`;
sheetView('kind', () => {
  const list = inKind(K.id, K),
    ks = movesIn(K.id),
    chip = (a: string, k: string | number, on: boolean, says: string) => `<button class="chip" data-act="${a}" data-k="${k}" aria-pressed="${on}">${says}</button>`;
  return {
    title: KINDS[K.id],
    sub: many(inKind(K.id).length, 'workout'),
    cover: cover(`w-${kindPic(K.id)}`, K.id),
    body: `<div class="chips" role="group" aria-label="How long and where">${[[0, 'Any length'], [15, 'Up to 15 min'], [30, 'Up to 30 min']].map(([m, t]) => chip('kindmax', m, K.max === m, String(t))).join('')}${K.id === 'home' ? '' : chip('kindat', 'home', K.at === 'home', 'At home') + chip('kindat', 'gym', K.at === 'gym', 'In the gym')}</div>
    ${list.length ? `<ul class="card wlist">${list.map(readyRow).join('')}</ul>` : '<p class="empty">Nothing fits both. Take one of them off.</p>'}
    <h3 class="wh3">${K.id === 'home' ? 'Exercises without equipment' : 'Exercises'}</h3><div class="res">${ks.slice(0, K.all ? undefined : 6).map((k) => moveRow(k, 'exshow', exOf(k).m)).join('')}</div>${ks.length > 6 && !K.all ? `<button class="ghost wide" data-act="kindall">Show all ${ks.length}</button>` : ''}`,
  };
});

// ---------- one workout ----------
let open = '',
  /** The sheet it was opened from, to go back to. */
  from: 'kind' | '' = '';
sheetView('workout', () => {
  const w = workoutById(open);
  if (!w) return { title: 'Workout', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const d = trainDay(),
    busy = inProgress(),
    id = esc(w.id),
    kept = w.from === 'ready' ? keptAs(w.id) : null,
    side =
      w.from === 'plan'
        ? `<button class="ghost" data-act="progedit" data-k="${id}">Edit<span class="sr"> ${esc(w.n)}</span></button>`
        : w.from === 'mine'
          ? `<button class="ghost" data-act="wkedit" data-k="${id}">Edit<span class="sr"> ${esc(w.n)}</span></button>`
          : kept
            ? `<span class="wkept">${tickSvg}In My workouts</span>`
            : `<button class="ghost" data-act="wkkeep" data-k="${id}">${plusSvg}Save to My workouts</button>`;
  return {
    title: esc(w.n),
    cover: cover(w.pic === 'squat' ? 'w-squatfilm' : `w-${w.pic}`, w.kind, repFilm(w.pic)),
    ...(from && { back: { act: 'wkback', to: KINDS[K.id] } }),
    body: `<ul class="wfact num"><li>${nb(`${minutesOf(w)} min`)}</li><li>${w.at === 'gym' ? 'Gym' : 'Home'}</li><li>${many(setsIn(w), 'set')}</li><li>${nb(`about ${fmt(kcalOf(w))} kcal`)}</li></ul>
    <div class="sec wsec"><h3>${exCount(w.x.length)}</h3>${side}</div>
    ${w.x.length ? `<ol class="card exl wex">${w.x.map((r) => `<li><button class="exo" data-act="exshow" data-k="${esc(r[0])}">${exThumb(r[0], exOf(r[0]).n)}<span><b>${esc(exOf(r[0]).n)}</b><small class="num">${setsReps(r[1], r[2])}</small></span>${goSvg}<span class="sr">. How to do it</span></button></li>`).join('')}</ol>` : '<p class="note">No exercises yet.</p>'}
    ${w.from === 'mine' ? `<div class="row del"><button class="ghost danger" data-act="wkdrop" data-k="${id}">${isArmed('wkdrop') ? 'Tap again to remove it' : 'Remove from My workouts'}</button></div>` : ''}
    <div class="dfoot">${!w.x.length ? `<button class="btn wide" data-act="progedit" data-k="${id}">Add exercises</button>` : `<button class="btn wide" data-act="wkstart" data-k="${id}">${busy ? `Go back to ${esc(sessionName(busy))}` : d === today() ? 'Start' : `Log it for ${dayWord(d)}`}</button>`}</div>`,
  };
});

// ---------- a workout of one's own ----------
const N = { id: '', n: '', x: [] as Prescription[], picking: false };
/** Exercises for the workout that is put together. */
export const makePlace = place('make', { row: (k, small) => moveRow(k, 'wkpick', small, { on: N.x.some((r) => r[0] === k) }), own: { act: 'wkown', says: (n) => `Use “${n}” as your own exercise` }, first: () => lately(), noSport: true });
sheetView('make', () => {
  if (N.picking)
    return {
      title: 'Add exercises',
      sub: 'Tick the ones you want',
      back: { act: 'wkpicked', to: 'your workout' },
      body: `${finderHtml(makePlace)}<div class="dfoot"><button class="btn wide" data-act="wkpicked">${N.x.length ? `Done, ${exCount(N.x.length)}` : 'Done'}</button></div>`,
    };
  const w = { x: N.x },
    row = ([k, n, r]: Prescription, i: number) => {
      const name = esc(exOf(k).n);
      return `<li class="wmk">${exThumb(k, exOf(k).n)}<span class="wmn"><b>${name}</b><small class="num">${esc(setsReps(n, r).replace(/^.* of /, '').replace(/<[^>]+>|&nbsp;/g, ' ').trim())}${/\bs$/.test(r) ? '' : ' reps'}</small></span><span class="wstep"><button class="x" data-act="wksets" data-k="${i}|-1" aria-label="${n > 1 ? `One set fewer of ${name}` : `Take out ${name}`}">${minusSvg}</button><b class="num">${n}<small> set${n === 1 ? '' : 's'}</small></b><button class="x" data-act="wksets" data-k="${i}|1" aria-label="One set more of ${name}"${n > 9 ? ' disabled' : ''}>${plusSvg}</button></span></li>`;
    };
  return {
    title: N.id ? 'Edit workout' : 'New workout',
    sub: N.x.length ? `${exCount(N.x.length)}, about ${minutesOf(w)} min` : 'Choose your exercises, then save it',
    body: `<form class="form" data-form="wkform" novalidate><label class="full">Name<input id="wkname" name="n" maxlength="40" autocomplete="off" value="${esc(N.n)}" placeholder="${N.x.length ? esc(ownName(N.x)) : 'e.g. Sunday arms'}"></label></form>
    ${N.x.length ? `<ul class="card wmake">${N.x.map(row).join('')}</ul>` : ''}
    <button class="ghost wide" data-act="wkadd">${plusSvg}Add exercises</button>
    <div class="dfoot"><button class="btn wide" data-act="wksave"${N.x.length ? '' : ' disabled'}>Save</button></div>`,
  };
});
/** The box is read before the sheet is drawn again. */
const typedName = () => (N.n = document.querySelector<HTMLInputElement>('#wkname')?.value ?? N.n);
function togglePick(k: string) {
  const at = N.x.findIndex((r) => r[0] === k);
  if (at >= 0) N.x.splice(at, 1);
  else if (N.x.length >= 20) return void refuse('A workout holds up to 20 exercises');
  else N.x.push(newRow(k, exOf(k).n));
  haptic('tap');
  drawSheet('make', '[data-act="wkpick"],.dfoot')();
}
function make(w: Workout | null) {
  Object.assign(N, { id: w?.id ?? '', n: w?.n ?? '', x: (w?.x ?? []).map((r): Prescription => [...r]), picking: !w });
  freshList(makePlace);
  openSheet('make');
}

// ---------- the line that was typed ----------
/** The line that was held back because a number in it looks like a slip, and when: the same tap once more says that it is right. */
let held: { line: string; at: number } | null = null;
/** What a typed line was read as, over the exercises that were found, for the day it would be logged on. */
export function lineCard(q: string, d = today()): string {
  const l = readLine(q),
    line = `${d}|${q}`;
  if (held?.line !== line) held = null; // something else was typed
  if (!l) return '';
  const odd = held && oddLine(l, d);
  return `<div class="card wline"><div class="wlt">${exThumb(l.k, exOf(l.k).n)}<span><b>${esc(exOf(l.k).n)}</b><small class="num">${lineSays(l)}, for ${d === today() ? 'today' : dayWord(d)}</small></span></div>${odd ? `<p class="warn" role="alert">${withUnits(esc(`${odd[0]} Is ${odd[1]} right?`))}</p>` : ''}<button class="btn wide" data-act="linelog" data-k="${esc(line)}">${odd ? 'Log it anyway' : `Log ${many(l.reps.length, 'set')}`}</button></div>`;
}
const lineSays = (l: Line) => setsLine(l.reps.map((r) => ({ kg: l.kg, r, ok: 1 as const })), l.timed);
/** Ready and saved workouts whose name or kind has the words that were typed. */
export function workoutsFor(q: string): string {
  const ws = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (!ws.length) return '';
  const hits = [...myWorkouts(), ...ready()].filter((w) => w.x.length && ws.every((t) => `${w.n} ${KINDS[w.kind]}`.toLowerCase().includes(t))).slice(0, 4);
  return hits.length ? `<h3 class="exh3">Workouts</h3><ul class="card wlist">${hits.map(readyRow).join('')}</ul>` : '';
}

leavers.push((left) => left === 'train' && Object.assign(K, { max: 0, at: '', all: false }));
act({
  daydone(k) {
    doneDay = k;
    openSheet('daydone');
  },
  kindopen(k) {
    Object.assign(K, { id: KIND_IDS.includes(k as KindId) ? k : 'upper', max: 0, at: '', all: false });
    openSheet('kind');
  },
  kindmax(k) {
    K.max = +k;
    haptic('tap');
    renderSheet();
  },
  kindat(k) {
    K.at = K.at === k ? '' : (k as 'gym' | 'home');
    haptic('tap');
    renderSheet();
  },
  kindall() {
    K.all = true;
    renderSheet();
  },
  wkopen(k, el) {
    open = k;
    from = el.closest('#sheet') && el.closest('.wlist') ? 'kind' : '';
    disarm('wkdrop');
    openSheet('workout');
  },
  wkback: () => openSheet('kind', true),
  /** Back from an exercise that was opened from a workout. */
  wkagain: () => openSheet('workout', true),
  wkstart(k) {
    const w = workoutById(k);
    if (w) startThis(w.from === 'plan' ? w.id : '', w.n, w.x);
  },
  wkkeep(k) {
    const w = workoutById(k);
    if (!w || !keep(w.n, w.x, '', w.id)) return refuse('My workouts is full. Remove one first.');
    save();
    haptic('success');
    renderSheet();
    render(true);
    toast('Saved to My workouts');
  },
  wkdrop(k) {
    if (!arm('wkdrop', drawSheet('workout', '[data-act="wkdrop"]'))) return;
    const m = letGo(k);
    save();
    closeSheet();
    render(true);
    if (m) toast(`${m.n} removed`, { undo: () => (keep(m.n, m.x, '', m.of), save(), render(true)) });
  },
  wknew: () => make(null),
  wkedit: (k) => make(workoutById(k)),
  wkadd() {
    typedName();
    N.picking = true;
    freshList(makePlace);
    openSheet('make');
    const b = document.querySelector('.sheet-b');
    if (b) b.scrollTop = 0;
  },
  wkpicked() {
    if (!N.x.length && !N.id) return closeSheet();
    N.picking = false;
    renderSheet();
    const b = document.querySelector('.sheet-b');
    if (b) b.scrollTop = 0;
  },
  wkpick: togglePick,
  wkown(name) {
    const k = typedExercise(name);
    if (!k) return;
    togglePick(k);
    freshList(makePlace);
    renderSheet();
  },
  wksets(k) {
    typedName();
    const [i, by] = k.split('|').map(Number),
      r = N.x[i];
    if (!r) return;
    if (r[1] + by < 1) N.x.splice(i, 1);
    else r[1] = Math.min(10, r[1] + by);
    haptic('tap');
    renderSheet();
  },
  wksave: () => saveMake(),
  linelog(line) {
    const d = line.slice(0, 10),
      l = readLine(line.slice(11)),
      now = performance.now();
    if (!l) return;
    if (oddLine(l, d)) {
      if (held?.line !== line) {
        held = { line, at: now };
        haptic('warning');
        ['lib', 'pick'].forEach(drawPlace);
        // The question pushed the button down: at a large text size under the bar at the bottom.
        return document.querySelector('.wline .btn')?.scrollIntoView?.({ block: 'nearest', behavior: scrollBehavior() });
      }
      if (now - held.at < ARM_MIN_MS) return; // the finger bounced
    }
    held = null;
    const { undo } = logLine(l, d);
    save();
    haptic('success');
    // From the list of an earlier day: that day is behind it, and shows what was logged. What is ticked in the list is still to come.
    if (hasTicks()) {
      freshPlace('pick');
      renderSheet();
      render(true);
    } else if (sheet) {
      closeSheet();
      render(true);
    } else openTrain('day');
    toast(`Logged ${exOf(l.k).n}, ${many(l.reps.length, 'set')}${d === today() ? '' : `, for ${dayWord(d)}`}`, { undo: () => (undo(), save(), render(true)) });
  },
});
function saveMake() {
  const name = typedName().trim() || ownName(N.x);
  if (!N.x.length) return refuse('Add an exercise first');
  if (!keep(name, N.x, N.id)) return refuse('My workouts is full. Remove one first.');
  save();
  haptic('success');
  closeSheet();
  render(true);
  toast(`${name} saved in My workouts`);
}
forms({ wkform: saveMake });
