import { S } from './app';
import { forGrams, type Food } from './foods';
import { add, dietOf, nutrientGaps, proteinTarget, val, withProtein, zero, type NKey, type NVec, wholeKcal } from './nutrients';
import { moveOf, touched, workoutDays, type DayLog, type Entry, type Move, type Session, type Slot, type State } from './state';
import { addDays, cut, iso, parseDate, uid } from './util';
import { planFor, scalePlanDay, type PlanMeal } from './data/plan';
import { saysWorkout } from './data/names';
import { OLD_NAMES, PROG, blocks, canDo, defaultProgramme, dropRow, isTimed, moveRow, newRow, planIdOf, planProgramme, swapRow, topOfRange, unblock, type PlanId, type Prescription, type Programme } from './data/workouts';
import { cleanName, exOf, loggedBack, planName, planOf, programme, type Beside } from './session';
import { noteUse } from './usage';
import { estimatedIn, fillFrom } from './estimate';
import { byMeal, freshDishes, mealLines, type MealLine } from './dish';
import { letGo } from './photos';

export { programme };

// ---------- food log ----------
export const dayLog = (d: string): DayLog => (touched.add(d), (S.days[d] ??= { e: [] }));
/**
 * Whether a day was eaten on: food with calories. A black coffee alone is no day of food, and an average that counted it
 * said 1,000 calories a day for one of 2,000. Every average goes by this.
 */
export const ateOn = (L: DayLog | null | undefined): boolean => !!L?.e.some((e) => (e.v[0] ?? 0) > 0);
export const peekDay = (d: string): DayLog | undefined => S.days[d];

/**
 * What foods come to together. Their calories are added as their lines show them, in whole ones: a lunch of 538 stood over
 * lines that made 539, and the day was one off from its meals (27 December 2026).
 */
export function totals(entries: readonly { v: NVec }[]): NVec {
  return entries.reduce((acc, e) => add(acc, wholeKcal(e.v)), zero());
}
export const dayTotals = (d: string) => totals(S.days[d]?.e ?? []);
/** A day's calories as they are shown, in whole ones, with `more` about to be logged. What is left is the target less this, so eaten and left always add up. */
export const dayKcal = (d: string, more = 0) => Math.round(val(dayTotals(d), 'kcal') + more);
/** Nutrients whose day total is only a lower bound because some logged foods have no data for them. */
export const dayGaps = (d: string): Set<NKey> => nutrientGaps(S.days[d]?.e ?? []);
/** Nutrients whose day total is partly an estimate from similar foods. */
export const dayEst = (d: string): Set<NKey> => estimatedIn(S.days[d]?.e ?? []);

/** A usual clock time for each meal, used when food is logged for a day other than today. */
export const SLOT_TIME: Record<Slot, [number, number]> = { b: [8, 0], l: [13, 0], s: [17, 0], d: [20, 0] };
/**
 * After midnight it is still the evening before for who has not slept yet (owner, 26 December 2026: "I might be a night person, so
 * eating late at night at 1 AM"). `day` is the day they said it still is: what is logged to it in these hours has the
 * time it is now, after everything eaten that evening.
 */
export const night = { day: '' };
export const NIGHT_ENDS = 5;
export const lateNight = (now = Date.now()) => new Date(now).getHours() < NIGHT_ENDS;
/** The day that what is eaten now belongs to: today, or the evening before for who said so tonight. */
export function dayNow(now = Date.now()): string {
  const t = iso(new Date(now));
  return lateNight(now) && night.day === addDays(t, -1) ? night.day : t;
}
/** "Count it as yesterday" tapped with the food on `date`: the day it is on after that. */
export function pickNight(date: string): string {
  const t = iso(new Date()),
    y = addDays(t, -1);
  night.day = date === y && night.day === y ? '' : y;
  return night.day || t;
}
/** When a newly logged food was eaten: now if it is for today, otherwise a usual time for that meal on its day. */
export function logTime(date: string, slot: Slot, now = Date.now()): number {
  if (date === iso(new Date(now)) || (date === night.day && lateNight(now))) return now;
  const d = parseDate(date);
  d.setHours(SLOT_TIME[slot][0], SLOT_TIME[slot][1], 0, 0);
  return d.getTime();
}

/** Logs `grams` of a food. `name` replaces the food's own name on the entry, as the AI check screen shows it. */
export function logFood(date: string, slot: Slot, f: Food, grams: number, name?: string): Entry {
  const e: Entry = { id: uid(), slot, name: name?.trim() || (f.brand ? `${f.name} (${f.brand})` : f.name), fid: f.id, g: grams, v: forGrams(f, grams), t: logTime(date, slot) };
  if (f.x?.length) e.x = [...f.x];
  if (f.est) e.est = { from: f.est.from, k: [...f.est.k] };
  dayLog(date).e.push(e);
  rememberFood(f);
  noteUse(S.used, f.id, grams);
  return e;
}

/** The 28 days of dishes for the user's diet. */
const activePlan = (s: Pick<State, 'profile'> = S): PlanMeal[][] => planFor(dietOf(s.profile ?? {}));

/** Scaled, practically rounded and calorie-balanced meals for a single plan day. */
export function scaledPlanDay(day: number, s: Pick<State, 'profile' | 'prefs' | 'targets'> = S): PlanMeal[] {
  return scalePlanDay(activePlan(s)[day], s.targets.kcal);
}

/**
 * Logs typed calories and macros. With `like`, a database food matching the name, the vitamins and minerals are
 * estimated from it by energy and marked as estimated (src/estimate.ts).
 */
export function logQuick(date: string, slot: Slot, name: string, kcal: number, protein: number, carbs: number, fat: number, like?: Food | null): Entry {
  const typed = zero().map(() => null) as NVec;
  typed[0] = kcal;
  typed[1] = protein;
  typed[2] = carbs;
  typed[3] = fat;
  const { v, est } = fillFrom(typed, like);
  const e: Entry = { id: uid(), slot, name: name || 'Calories only', fid: null, g: null, v, t: logTime(date, slot) };
  if (est) e.est = est;
  dayLog(date).e.push(e);
  return e;
}

/**
 * Copies the food of one day (or one meal of it) to another day as new entries, at the same time of day.
 * Copying into today never stamps a time that has not happened yet. Returns how many were copied.
 * `only`: just these of its foods.
 */
export function copyEntries(from: string, to: string, slot?: Slot, now = Date.now(), only?: ReadonlySet<string>): number {
  const src = (S.days[from]?.e ?? []).filter((e) => (!slot || e.slot === slot) && (!only || only.has(e.id)));
  if (!src.length || from === to) return 0;
  const day = parseDate(to),
    dish = freshDishes();
  for (const e of src) {
    const was = new Date(e.t);
    const at = new Date(day);
    at.setHours(was.getHours(), was.getMinutes(), 0, 0);
    const copy: Entry = { ...e, v: [...e.v], id: uid(), t: Math.min(at.getTime(), now) };
    if (e.x) copy.x = [...e.x];
    if (e.items) copy.items = e.items.map(([id, g]): [number | string, number] => [id, g]);
    if (e.dish) copy.dish = dish(e.dish);
    dayLog(to).e.push(copy);
    if (e.fid != null && e.g) noteUse(S.used, e.fid, e.g, now);
  }
  dayLog(to).e.sort((a, b) => a.t - b.t);
  return src.length;
}

/** The line of a meal a food is in: the food by itself, or everything that was read together with it. */
export function findLine(id: string): { date: string; slot: Slot; line: MealLine } | null {
  const hit = findEntry(id),
    m = hit && byMeal(S.days[hit.date].e).find((x) => x.slot === hit.e.slot),
    line = m && mealLines(m.es).find((l) => l.es.some((e) => e.id === id));
  return line ? { date: hit!.date, slot: hit!.e.slot, line } : null;
}
export function findEntry(id: string): { date: string; e: Entry } | null {
  for (const [date, d] of Object.entries(S.days)) {
    const e = d.e.find((x) => x.id === id);
    if (e) return { date, e };
  }
  return null;
}
/** A meal of several foods by the id of its dish (src/dish.ts): the day and the meal it is in, and its foods. */
export function findDish(id: string): { date: string; slot: Slot; line: MealLine } | null {
  for (const [date, d] of Object.entries(S.days))
    for (const { slot, es } of byMeal(d.e)) {
      const line = mealLines(es).find((l) => l.dish?.id === id);
      if (line) return { date, slot, line };
    }
  return null;
}
export function removeEntry(id: string) {
  for (const d of Object.values(S.days)) {
    const i = d.e.findIndex((x) => x.id === id);
    if (i < 0) continue;
    const [e] = d.e.splice(i, 1);
    if (e.pic) letGo(e.pic);
  }
}

export function rememberFood(f: Food) {
  const snap: Food = { id: f.id, name: f.name, src: f.src, v: f.v, portions: f.portions.slice(0, 4), brand: f.brand };
  if (f.diet) snap.diet = f.diet;
  if (f.jain) snap.jain = true;
  if (f.x?.length) snap.x = [...f.x];
  if (f.est) snap.est = { from: f.est.from, k: [...f.est.k] };
  S.recent = [snap, ...S.recent.filter((x) => x.id !== f.id)].slice(0, 30);
}

/** Replaces a food of the user's own after an edit, keeping its place in your foods and recent foods. */
export function updateOwnFood(f: Food) {
  const i = S.myFoods.findIndex((m) => m.id === f.id);
  if (i < 0) return false;
  S.myFoods[i] = f;
  const r = S.recent.findIndex((m) => m.id === f.id);
  if (r >= 0) {
    rememberFood(f);
    const [snap] = S.recent.splice(0, 1);
    S.recent.splice(r, 0, snap);
  }
  return true;
}

/** Removes a food of the user's own (a label food, barcode product or recipe). Entries already logged keep their values. */
export function forgetFood(id: Food['id']) {
  const n = S.myFoods.length;
  S.myFoods = S.myFoods.filter((f) => f.id !== id);
  S.recent = S.recent.filter((f) => f.id !== id);
  return S.myFoods.length < n;
}

/** The weekday of a date, Monday = 0. */
export const planDayFor = (date: string) => (parseDate(date).getDay() + 6) % 7;

/**
 * The first day the person used the app: the earliest day with food, a weigh-in or a finished workout, or today when
 * there is none. Days before it are "before you started", never missed.
 */
export function firstDay(todayIso: string = iso(new Date()), st: Pick<State, 'days' | 'weights' | 'lifts'> = S): string {
  let first = todayIso;
  for (const [k, v] of Object.entries(st.days)) if (v.e.length && k < first) first = k;
  for (const k of Object.keys(st.weights)) if (k < first) first = k;
  for (const v of Object.values(st.lifts)) if (v.done && v.date < first) first = v.date;
  return first;
}

const KEEP_DAYS = 400;
/** Which of these days with a food log are too old to keep: over about 13 months ago, and not among the latest 400 with a log. */
export function oldDays(days: string[], todayIso: string): string[] {
  const cut = addDays(todayIso, -KEEP_DAYS);
  return [...days].sort().slice(0, -KEEP_DAYS).filter((d) => d < cut);
}

/**
 * Drops food logs older than about 13 months to keep storage small (weights and workouts are kept). The latest 400
 * days with a log always stay, so a phone whose clock is set years ahead cannot lose them. For someone signed in,
 * `uploaded` says whether the account holds a record (src/sync/records.ts): a day goes only once it holds all of it.
 * Returns the records that went.
 */
export function prune(todayIso: string, uploaded?: (record: string) => boolean): string[] {
  const gone: string[] = [];
  for (const k of oldDays(Object.keys(S.days), todayIso)) {
    const L = S.days[k];
    const recs = L.e.map((e) => `entry/${e.id}`);
    if (L.steps != null || L.st != null || L.w != null || L.hide) recs.push(`day/${k}`);
    if (uploaded && !recs.every(uploaded)) continue;
    gone.push(...recs);
    delete S.days[k];
  }
  return gone;
}

export { wEntries, avg7, weeklyRate, stalled, type WEntry } from './trend';

// ---------- training ----------
export const sessions = (): Session[] => Object.values(S.lifts).sort((a, b) => place(b).localeCompare(place(a)));
/** Where a session stands among the others: its day, and when on it. */
const place = (s: Session) => s.date + (s.t0 || 0);

/** A finished session that counts for what this person set out to do: a workout, or, for someone who walks, whatever they did. The one test for every number of workouts in the app. */
export const isTraining = (s: Session): boolean => !!s.done && (moveOf(S.prefs) === 'walk' || isWorkout(s));

/** The dates in the last seven days (ending on the given day) with at least one of those. A day counts once however many it has. */
export function trainedDates(d: string): Set<string> {
  const from = addDays(d, -6);
  return new Set(sessions().filter((s) => isTraining(s) && s.date >= from && s.date <= d).map((s) => s.date));
}

/**
 * Those days in words, the same on Today, on Train and in the summary of a workout: "3 of 4 workouts in the last 7
 * days". Today used to count from Monday, so on a Monday it said none beside Train's three. The 4 is the days the
 * person trains a week, left out once there were more; for a walker it is walks and sport that were logged.
 */
export function trainedLine(d: string): string {
  const n = trainedDates(d).size,
    walk = moveOf(S.prefs) === 'walk',
    days = workoutDays(S.prefs).length;
  if (!n) return `No ${walk ? 'walk or sport' : 'workouts'} ${sessions().some(isTraining) ? 'in the last 7 days' : 'logged yet'}`;
  if (walk) return `Walk or sport on ${n} of the last 7 days`;
  return `${n}${n <= days ? ` of ${days}` : ''} workout${n === 1 && n > days ? '' : 's'} in the last 7 days`;
}

/**
 * The ticked sets of an exercise in the last workout that had any. `of` is the workout they are for and never counts
 * itself; for a finished one, opened again to fix it, and for one typed in for an earlier day, only the workouts before it do.
 */
export function lastSets(k: string, of?: Session) {
  let before = !of?.done && !(of && loggedBack(of));
  for (const s of sessions()) {
    if (s.id === of?.id) {
      before = true;
      continue;
    }
    // One that is not kept yet (a typed line) has no place in the list: what is older than it is before it.
    before ||= !!of && place(s) < place(of);
    if (!before || !s.ex[k]) continue;
    const d = s.ex[k].filter((x) => x.ok);
    if (d.length) return d;
  }
  return null;
}
/** What a set is measured by, to see a slip of the finger (oddSet()): last time's sets, and the other sets of that workout that are ticked. */
export const beside = (s: Session, ex: string, i: number): Beside => {
  const range = planOf(s).find((e) => e[0] === ex)?.[2] ?? '';
  return { last: lastSets(ex, s), today: (s.ex[ex] ?? []).filter((x, j) => x.ok && j !== i), top: topOfRange(range), timed: isTimed(range) };
};
/** The next gym session in the rotation of the person's own programme. Other activities do not move it on. */
export function nextDay() {
  const p = programme(),
    done = lastDone(p);
  return done && p.next?.after === done.id && p.order.includes(p.next.k) ? p.next.k : inOrder(p, done);
}
/** The last finished workout that is in the plan. */
const lastDone = (p: Programme) => sessions().find((s) => s.done && p.order.includes(s.day));
/** The one after it in the order, or the first. */
const inOrder = ({ order }: Programme, done?: Session) => (done ? order[(order.indexOf(done.day) + 1) % order.length] : order[0]);

/**
 * What a session is called. A workout keeps the name it was given when it started, so renaming a session never
 * changes past workouts; PROG holds the built-in names for workouts from old saves. A built-in name from before the
 * plans were put in plain words is read as the one the plan has now, or "Upper A" and "Upper body A" stand side by side.
 */
export function sessionName(s: Session): string {
  const own = programme().s[s.day] ?? PROG[s.day],
    now = s.name && OLD_NAMES.get(s.name),
    n = now && now === own?.n ? now : (s.name ?? PROG[s.day]?.n ?? own?.n ?? 'Activity');
  return planName(n, PROG[s.day]?.t ?? own?.t);
}

/**
 * Whether a logged session is a gym workout rather than an activity. A gym workout carries its own plan; older
 * saves may not, and PROG or the person's programme still knows the session key.
 */
export const isGymSession = (s: Session): boolean => !!(s.plan || PROG[s.day] || programme().s[s.day]);
/**
 * Whether a session is a workout wherever workouts are counted, coloured or marked. A walk or a sport is none: it has its own colour and its own minutes. Until 29 December 2026 each
 * place had its own answer: with a game of badminton it said "3 of 4 workouts" at the top of Train and "1 of 4" in the week below, and with a walk the phone had counted by itself
 * "5 of 4 workouts" in Progress. For someone who walks, all that is logged in minutes stands together.
 */
export const isWorkout = (s: Session): boolean => isGymSession(s) || (moveOf(S.prefs) !== 'walk' && saysWorkout(s.name ?? ''));

/**
 * Logs something other than a gym session (a walk, a run, a sport, a home workout) as a finished session, in minutes. Returns null when the name is empty or the minutes are not between 1 and 600.
 */
export function logActivity(date: string, name: string, min: number, now = Date.now()): Session | null {
  const n = cleanName(name);
  if (!n || !Number.isInteger(min) || min < 1 || min > 600) return null;
  const s: Session = { id: `${date}-act-${uid()}`, day: 'other', name: n, min, date, ex: {}, t0: now, t1: now, done: 1 };
  S.lifts[s.id] = s;
  return s;
}

/** Changes a logged activity's name, minutes and day. False, changing nothing, for a gym workout or bad values. */
export function updateActivity(id: string, name: string, min: number, date: string): boolean {
  const s = S.lifts[id];
  const n = cleanName(name);
  if (!s || s.day !== 'other' || !n || !Number.isInteger(min) || min < 1 || min > 600) return false;
  Object.assign(s, { name: n, min, date });
  return true;
}

/** Removes a workout or activity for good. */
export function deleteSession(id: string): boolean {
  if (!S.lifts[id]) return false;
  delete S.lifts[id];
  if (S.active === id) S.active = null;
  return true;
}

/**
 * The workout in progress, or null. A finished one opened again to fix it is on the Train screen too (`S.active`),
 * but it is not in progress.
 */
export function inProgress(): Session | null {
  const s = S.active ? S.lifts[S.active] : null;
  return s && !s.done ? s : null;
}

/**
 * Opens a finished gym workout again to fix its sets. It stays finished meanwhile, so it never leaves Progress or the
 * account, and every change is saved as it is made. Not while another workout is in progress.
 */
export function reopenSession(id: string): boolean {
  const s = S.lifts[id];
  if (!s?.done || !isGymSession(s) || inProgress()) return false;
  S.active = id;
  return true;
}

/** Moves a finished workout that was logged on the wrong day, with its clock. False for a day it is on already. */
export function moveSession(s: Session, date: string): boolean {
  if (!s.done || s.date === date) return false;
  const by = parseDate(date).getTime() - parseDate(s.date).getTime();
  s.date = date;
  s.t0 += by;
  if (s.t1 != null) s.t1 += by;
  return true;
}

/** Closes a finished workout that was opened to fix it (Train was left, or another workout starts). True when one was. */
export function leavePast(): boolean {
  if (!S.active || inProgress()) return false;
  S.active = null;
  return true;
}

/** Marks a workout finished, keeping the name and exercises it was done with so later edits never change it. */
export function finishSession(s: Session, now = Date.now()) {
  if (loggedBack(s)) {
    s.t0 = parseDate(s.date).getTime() + 12 * 3600e3; // nobody knows when that day it was, or for how long
    delete s.back;
  } else if (!s.done) s.t1 ??= now; // one opened to fix it ended when it ended, or nobody knows when
  s.done = 1;
  if (s.day !== 'other') {
    s.name ??= sessionName(s);
    s.plan ??= planOf(s).map((x): Prescription => [...x]);
  }
  if (S.active === s.id) S.active = null;
}

// ---------- editing the programme ----------
// Every change goes through editProgramme(), so the built-in PROG and ORDER are never touched. Each helper returns
// false, changing nothing, when it would leave the programme in a state the person cannot train from.

/**
 * Makes one change to the person's programme. The change runs on their copy, or on a fresh copy of the built-in
 * one that is kept only when the change worked, so reading or a refused change never freezes the default.
 */
function editProgramme(change: (p: Programme) => boolean): boolean {
  const p = S.prog ?? defaultProgramme();
  if (!change(p)) return false;
  S.prog = p;
  return true;
}

/** Renames a session of the programme. False when the name has nothing usable in it. */
export function progRename(k: string, name: string): boolean {
  const n = cleanName(name);
  return editProgramme((p) => {
    if (!p.s[k] || !n) return false;
    p.s[k].n = n;
    return true;
  });
}

/** Swaps one exercise of a session for another in the same place, keeping its sets, reps and rest. */
export function progSwapExercise(k: string, from: string, to: string): boolean {
  return editProgramme((p) => {
    const x = p.s[k]?.x;
    const i = x?.findIndex((r) => r[0] === from) ?? -1;
    if (!x || i < 0 || from === to || !to || x.some((r) => r[0] === to)) return false;
    x[i] = swapRow(x[i], to, exOf(to).n);
    return true;
  });
}

/** Adds an exercise at the end of a session with a row to start from (newRow()), to change there. */
export function progAddExercise(k: string, key: string): boolean {
  return editProgramme((p) => {
    const s = p.s[k];
    if (!s || !key || s.x.some((r) => r[0] === key)) return false;
    s.x = unblock([...blocks(s.x), [newRow(key, exOf(key).n)]]);
    return true;
  });
}

/** Takes an exercise out of a session. The last one stays, so a session always has something to do. */
export function progRemoveExercise(k: string, key: string): boolean {
  return editProgramme((p) => {
    const s = p.s[k];
    if (!s || s.x.length <= 1 || !s.x.some((r) => r[0] === key)) return false;
    s.x = dropRow(s.x, key);
    return true;
  });
}

/** Moves an exercise, with its superset, earlier (-1) or later (1) in a session. False at the ends and for an unknown exercise. */
export function progMoveExercise(k: string, key: string, dir: -1 | 1): boolean {
  return editProgramme((p) => {
    const s = p.s[k],
      x = s && moveRow(s.x, key, dir);
    if (!x) return false;
    s.x = x;
    return true;
  });
}

/** Pairs an exercise with the next one as a superset, or undoes it. False for the last exercise. */
export function progSuperset(k: string, key: string): boolean {
  return editProgramme((p) => {
    const x = p.s[k]?.x;
    const i = x?.findIndex((r) => r[0] === key) ?? -1;
    if (!x || i < 0 || i >= x.length - 1) return false;
    if (x[i][4] === 1) x[i].length = 4;
    else x[i][4] = 1;
    return true;
  });
}

/** Changes an exercise's sets, rep range and rest seconds. False for values a workout cannot use. */
export function progSetPrescription(k: string, key: string, sets: number, reps: string, rest: number): boolean {
  const range = cut(reps.trim(), 20);
  if (!Number.isInteger(sets) || sets < 1 || sets > 20 || !canDo(range)) return false;
  if (!Number.isInteger(rest) || rest < 0 || rest > 600) return false;
  return editProgramme((p) => {
    const row = p.s[k]?.x.find((r) => r[0] === key);
    if (!row) return false;
    row[1] = sets;
    row[2] = range;
    row[3] = rest;
    return true;
  });
}

/** Adds a session at the end of the rotation and returns its key. The name is typed or counted. */
export function progAddSession(name?: string): string {
  // A key that past workouts still carry is never given out again, so they never count as the new session.
  const used = new Set(Object.values(S.lifts).map((s) => s.day));
  let k = '';
  editProgramme((p) => {
    let n = 1;
    k = `S${n}`;
    while (p.s[k] || PROG[k] || used.has(k)) k = `S${++n}`;
    const names = new Set(Object.values(p.s).map((s) => s.n));
    let i = p.order.length + 1; // after one was removed, that number may be another workout's name
    while (names.has(`Workout ${i}`)) i++;
    p.s[k] = { n: cleanName(name ?? '') || `Workout ${i}`, t: 'Your own workout', x: [] };
    p.order.push(k);
    return true;
  });
  return k;
}

/** Removes a session from the programme. The last one stays, and not while one of its workouts is in progress. */
export function progRemoveSession(k: string): boolean {
  if (inProgress()?.day === k) return false;
  return editProgramme((p) => {
    if (p.order.length <= 1 || !p.order.includes(k)) return false;
    p.order.splice(p.order.indexOf(k), 1);
    delete p.s[k];
    return true;
  });
}

/**
 * Moves a session earlier (-1) or later (1) in the rotation. False at the ends and for an unknown session. One that was
 * next stays next when it trades places with the one done last: "Move earlier" sent it to the back of the order.
 */
export function progMoveSession(k: string, dir: -1 | 1): boolean {
  return editProgramme((p) => {
    const { order } = p;
    const i = order.indexOf(k);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return false;
    const done = lastDone(p),
      due = nextDay(),
      keep = !!done && (p.next?.after === done.id || order[i] === done.day || order[j] === done.day);
    [order[i], order[j]] = [order[j], order[i]];
    delete p.next;
    if (keep && inOrder(p, done) !== due) p.next = { k: due, after: done.id };
    return true;
  });
}

/** Goes back to the built-in programme, dropping every change. */
export function resetProgramme() {
  S.prog = undefined;
}

/**
 * Switches to a built-in plan. The 4-day gym plan is the default (no saved copy); any other is kept as the person's
 * programme, as if they had edited the default, so the rotation, editing and sync work as before.
 */
export function choosePlan(id: PlanId) {
  S.prog = id === 'gym4' ? undefined : planProgramme(id);
}

/**
 * When the person says how they like to move, a built-in plan follows: home workouts get the home plan, the gym the
 * 4-day plan. A programme they have changed themselves is never replaced, and walking leaves the plan as it is.
 */
export function planForMove(m: Move) {
  const now = planIdOf(S.prog);
  if (now === null || m === 'walk') return;
  if (m === 'home' && now !== 'home') choosePlan('home');
  if (m === 'gym' && now === 'home') choosePlan('gym4');
}

/**
 * After the way of moving changed: protein that comes from the profile follows it, with the calories as they are. The
 * person's own targets stay. The new grams, or 0 when nothing changed.
 */
export function followMove(): number {
  const { profile: p, targets: T } = S;
  if (!p || T.custom) return 0;
  const g = proteinTarget(p, T.kcal, moveOf(S.prefs) !== 'walk');
  if (g === T.protein) return 0;
  S.targets = withProtein(T, g);
  return g;
}

/** Whether a workout in progress has exercises that differ from its session in the programme. */
export function planChanged(s: Session): boolean {
  const ses = programme().s[s.day];
  return !!s.plan && !!ses && JSON.stringify(s.plan) !== JSON.stringify(ses.x);
}

/** Keeps a changed workout for next time: the programme's session gets the workout's own list of exercises. */
export function keepSessionPlan(s: Session): boolean {
  const plan = s.plan;
  return editProgramme((p) => {
    if (!p.s[s.day] || !plan) return false;
    p.s[s.day].x = plan.map((x): Prescription => [...x]);
    return true;
  });
}
