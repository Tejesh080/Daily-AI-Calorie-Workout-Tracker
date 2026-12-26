import { freshDishes } from './dish';
import type { Est } from './estimate';
import { S } from './app';
import { entryName } from './foods';
import { NIGHT_ENDS, SLOT_TIME, dayLog, findEntry, logTime, peekDay, scaledPlanDay } from './logic';
import { I, val, type NKey, type NVec } from './nutrients';
import type { Entry, Slot } from './state';
import { PLAN_FOODS, mealGaps, mealNutrients, shareGrams } from './data/plan';
import { noteUse } from './usage';
import { addDays, iso, pad, parseDate, sig, sum, uid } from './util';

// Editing a food after it was logged. The sheet works on a Draft, a copy of the entry, and nothing in the
// save changes until applyDraft(). No page needed, so all of it is tested.

export type PlanItem = [number | string, number];

export interface Draft {
  id: string;
  /** The day the entry is filed under now. */
  from: string;
  date: string;
  /** Clock time as HH:MM. */
  time: string;
  slot: Slot;
  name: string;
  g: number | null;
  /** How far a food with no grams (a quick add) has been scaled since the sheet opened. */
  serv: number;
  v: NVec;
  x?: NKey[];
  /** Nutrients estimated from a similar database food; one typed over is the person's own. */
  est?: Est;
  /** The items of a plan meal; the nutrients are always their sum. */
  items?: PlanItem[];
}

/** How far back a food can be moved: older logs are pruned (see prune() in logic.ts). */
export const EDIT_DAYS_BACK = 366;

export const clockOf = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** The timestamp for a date (YYYY-MM-DD) and a clock time (HH:MM), in the phone's time zone. NaN if either is malformed. */
export function stampOf(date: string, time: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!validDate(date) || !m || +m[1] > 23 || +m[2] > 59) return NaN;
  const d = parseDate(date);
  d.setHours(+m[1], +m[2], 0, 0);
  return d.getTime();
}
/** The same for a food as it stands: one eaten after midnight and counted to the day before stays after that day's evening. */
function stampFor(date: string, time: string, e: Entry, from: string): number {
  const late = date === from && iso(new Date(e.t)) === addDays(from, 1) && +time.slice(0, 2) < NIGHT_ENDS;
  return stampOf(late ? addDays(date, 1) : date, time);
}
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDate(s)) === s;

/** A clock time on a day, or the time now when it has not come yet. */
const passed = (date: string, time: string, now: number) => (stampOf(date, time) > now ? clockOf(now) : time);

const scaled = (v: NVec, f: number): NVec => v.map((x) => (x == null ? null : sig(x * f)));
const copyItems = (items: readonly PlanItem[]): PlanItem[] => items.map(([id, g]): PlanItem => [id, g]);

/**
 * What a logged plan meal was made of. Meals logged before items were kept get them worked back out
 * from the plan, but only while the plan still gives the same grams and calories for that meal.
 */
export function itemsOf(e: Entry): PlanItem[] | undefined {
  if (e.items?.length) return e.items.every(([id]) => PLAN_FOODS[String(id)]) ? copyItems(e.items) : undefined;
  if (!e.plan || !e.g) return undefined;
  const [day, idx] = e.plan.split('-').map(Number);
  const m = Number.isInteger(day) && Number.isInteger(idx) ? scaledPlanDay(day)?.[idx] : undefined;
  if (!m?.items.length || !m.items.every(([id]) => PLAN_FOODS[String(id)])) return undefined;
  if (sum(m.items, (x) => x[1]) !== e.g || Math.abs(val(m.v, 'kcal') - val(e.v, 'kcal')) > 1) return undefined;
  return copyItems(m.items);
}

export function draftOf(date: string, e: Entry): Draft {
  const d: Draft = { id: e.id, from: date, date, time: clockOf(e.t), slot: e.slot, name: entryName(e), g: e.g, serv: 1, v: [...e.v] };
  if (e.x?.length) d.x = [...e.x];
  if (e.est) d.est = { from: e.est.from, k: [...e.est.k] };
  const items = itemsOf(e);
  if (items) d.items = items;
  return d;
}

/** A copy of the draft to compare against later. */
export function snapshotDraft(d: Draft): Draft {
  return { ...d, v: [...d.v], x: d.x ? [...d.x] : undefined, items: d.items?.map(([id, g]): PlanItem => [id, g]) };
}

const same = (a: number | null, b: number | null) => (a == null || b == null ? a === b : Math.abs(a - b) < 1e-6);

/** Whether the person has changed anything since the sheet opened. A value typed and put back is not a change. */
export function draftChanged(start: Draft, now: Draft): boolean {
  if (start.name !== now.name || start.slot !== now.slot || start.date !== now.date || start.time !== now.time || start.serv !== now.serv) return true;
  if (!same(start.g, now.g) || start.v.length !== now.v.length || start.v.some((x, i) => !same(x, now.v[i]))) return true;
  const a = start.items ?? [],
    b = now.items ?? [];
  return a.length !== b.length || a.some(([id, g], i) => String(id) !== String(b[i][0]) || !same(g, b[i][1]));
}

function recount(d: Draft) {
  if (!d.items) return;
  d.v = mealNutrients(d.items);
  d.g = sum(d.items, (x) => x[1]);
  const x = mealGaps(d.items);
  if (x.length) d.x = x;
  else delete d.x;
}

/** Scale the whole food: the foods of a dish in whole grams, anything else exactly. */
export function scaleDraft(d: Draft, f: number) {
  if (!(f > 0) || !Number.isFinite(f)) return;
  if (d.items) {
    return setTotal(d, sum(d.items, (x) => x[1]) * f);
  }
  if (d.g) {
    // The numbers go with the amount as it is kept, to a tenth of a gram, or small amounts drift from their numbers.
    const g = Math.max(0.1, Math.round(d.g * f * 10) / 10);
    d.v = scaled(d.v, g / d.g);
    d.g = g;
  } else {
    d.v = scaled(d.v, f);
    d.serv = Math.round(d.serv * f * 100) / 100;
  }
}

/** Another weight for everything in a dish, each food keeping its share. `from`: the foods before the first figure was typed, or "2" on the way to "250" would round them away. */
export function setTotal(d: Draft, grams: number, from: readonly PlanItem[] = d.items ?? []) {
  if (!d.items || !(grams > 0)) return;
  d.items = shareGrams(from, grams);
  recount(d);
}

/** Change how many grams were eaten; nutrients follow. Ignored for foods logged without grams. */
export function setGrams(d: Draft, grams: number) {
  if (d.g && grams > 0) scaleDraft(d, grams / d.g);
}

/** Change one item of a plan meal. Zero grams takes the item out, except the last one. */
export function setItem(d: Draft, i: number, grams: number) {
  if (!d.items?.[i]) return;
  if (!(grams > 0)) {
    if (d.items.length < 2) return;
    d.items.splice(i, 1);
  } else d.items[i] = [d.items[i][0], Math.max(1, Math.round(grams))];
  recount(d);
}

/** Type over one nutrient (calories, protein and so on), or empty it: null is not known. Either way it is the person's own now, not an estimate or "at least". */
export function setValue(d: Draft, key: NKey, n: number | null) {
  if (n != null && !Number.isFinite(n)) return;
  d.v[I[key]] = n == null ? null : Math.max(0, n);
  if (d.est) {
    d.est.k = d.est.k.filter((k) => k !== key);
    if (!d.est.k.length) delete d.est;
  }
  if (d.x) {
    d.x = d.x.filter((k) => k !== key);
    if (!d.x.length) delete d.x;
  }
}

/**
 * The clock time a food moved into a meal should take: that of the earliest other food in the meal on that day,
 * or the meal's usual time when it is empty, never later than now on today. `skip` leaves out the foods being moved.
 */
export function slotClock(date: string, slot: Slot, skip: readonly string[] = [], now = Date.now()): string {
  const ts = (peekDay(date)?.e ?? []).filter((e) => e.slot === slot && !skip.includes(e.id)).map((e) => e.t);
  if (ts.length) return clockOf(Math.min(...ts));
  const [h, m] = SLOT_TIME[slot];
  return passed(date, `${pad(h)}:${pad(m)}`, now);
}
/** The time a meal at `time` takes when it goes to another day but stays the same meal: its own, never later than now. */
export const sameClock = (date: string, time: string, now = Date.now()): string => passed(date, time, now);

/**
 * Change the meal on the draft. The time follows the meal (see slotClock()), or goes back to the food's own time when
 * it goes back to its own meal and day, unless `keepTime` because a time was typed in.
 */
export function setSlot(d: Draft, slot: Slot, keepTime = false, now = Date.now()) {
  d.slot = slot;
  if (keepTime) return;
  const hit = findEntry(d.id);
  d.time = hit && hit.date === d.date && hit.e.slot === slot ? clockOf(hit.e.t) : slotClock(d.date, slot, [d.id], now);
}

/**
 * Change the day on the draft. A food put in another meal takes that meal's time on the new day (see setSlot()),
 * and one in its own meal keeps its own time, which on today is never later than now. Nothing changes the time when
 * `keepTime`, because a time was typed in.
 */
export function setDate(d: Draft, date: string, keepTime = false, now = Date.now()) {
  d.date = date;
  if (keepTime || !validDate(date)) return;
  const hit = findEntry(d.id);
  if (!hit) return;
  if (hit.e.slot !== d.slot || hit.date === date) setSlot(d, d.slot, false, now);
  else d.time = passed(date, clockOf(hit.e.t), now);
}

/** The name to keep: the saved one while the name on screen is still what it is shown as, else what was typed, cut only when it got longer. */
const nameOf = (d: Draft, e: Entry) => {
  const name = d.name.trim();
  return !name || name === e.name || name === entryName(e) ? e.name : name.slice(0, Math.max(80, e.name.length));
};
/** What is wrong with putting food from one day on another, or null. The day it is on already is always fine. */
const dayIssue = (from: string, to: string, todayIso: string): string | null =>
  !validDate(to) ? 'Pick a valid date' : from === to ? null : to > todayIso ? 'You can’t log food for a future day' : to < addDays(todayIso, -EDIT_DAYS_BACK) ? 'Pick a day in the last year' : null;

/**
 * Logs the food as it is on screen as a new entry today, in the draft's meal, at the time logTime() gives. The saved
 * food is left as it was: it only changes through applyDraft(). Null when the food no longer exists.
 */
export function againFrom(d: Draft, todayIso: string, now = Date.now()): Entry | null {
  const hit = findEntry(d.id);
  if (!hit) return null;
  const e: Entry = { id: uid(), slot: d.slot, name: nameOf(d, hit.e), fid: hit.e.fid, g: d.g, v: [...d.v], t: logTime(todayIso, d.slot, now) };
  if (hit.e.plan) e.plan = hit.e.plan;
  if (d.x?.length) e.x = [...d.x];
  if (d.est?.k.length) e.est = { from: d.est.from, k: [...d.est.k] };
  if (d.items) e.items = copyItems(d.items);
  if (hit.e.pic) e.pic = hit.e.pic;
  dayLog(todayIso).e.push(e);
  dayLog(todayIso).e.sort((a, b) => a.t - b.t);
  if (e.fid != null && e.g) noteUse(S.used, e.fid, e.g, now);
  return e;
}

/** A food given a new time sits after the foods already eaten at that minute, so it joins the end of a meal. */
export function afterOthers(date: string, t: number, skip: ReadonlySet<string>): number {
  const same = (peekDay(date)?.e ?? []).filter((e) => !skip.has(e.id) && e.t >= t && e.t < t + 60000).map((e) => e.t);
  return same.length ? Math.max(...same) + 1 : t;
}

/** Save the draft into the food log. Returns what is wrong, or null when it is saved. */
export function applyDraft(d: Draft, todayIso: string): string | null {
  const hit = findEntry(d.id);
  if (!hit) return 'This food no longer exists';
  const err = dayIssue(hit.date, d.date, todayIso);
  if (err) return err;
  const e = hit.e;
  const t = stampFor(d.date, d.time, e, hit.date);
  // The amount offered next time is the one eaten last: correcting that one corrects the offer.
  const used = e.fid != null && d.g && d.g !== e.g ? S.used[String(e.fid)] : undefined;
  if (used && !Object.values(S.days).some((L) => L.e.some((o) => o.fid === e.fid && o.t > e.t))) used[1] = d.g!;
  e.name = nameOf(d, e);
  e.slot = d.slot;
  e.g = d.g;
  e.v = [...d.v];
  if (d.x?.length) e.x = [...d.x];
  else delete e.x;
  if (d.est?.k.length) e.est = { from: d.est.from, k: [...d.est.k] };
  else delete e.est;
  if (d.items) e.items = copyItems(d.items);
  // Only a new day or clock time changes the timestamp. Kept as it is otherwise, seconds included, so saving
  // a food again never moves it past another food eaten in the same minute.
  const at = Number.isNaN(t) ? stampOf(d.date, clockOf(e.t)) : t;
  if (hit.date !== d.date || clockOf(at) !== clockOf(e.t)) e.t = afterOthers(d.date, at, new Set([e.id]));
  if (hit.date !== d.date) {
    const old = dayLog(hit.date).e;
    old.splice(old.indexOf(e), 1);
    dayLog(d.date).e.push(e);
  }
  dayLog(d.date).e.sort((a, b) => a.t - b.t);
  return null;
}

/** The foods of one meal in the order they were eaten, or only those of `only`: the foods of one dish (src/dish.ts). */
const foodsOf = (from: { date: string; slot: Slot }, only?: ReadonlySet<string>) => (peekDay(from.date)?.e ?? []).filter((e) => e.slot === from.slot && (!only || only.has(e.id))).sort((a, b) => a.t - b.t);

/**
 * Moves every food of one meal on one day to another meal, another day or another time in one go (`only`: just these of
 * its foods). Each food goes through a draft, so the same rules apply as when one food is changed. With a time, every
 * food takes it and they keep their order; without one, each keeps its own clock time, never later than now. Returns how
 * many foods moved, or a message when nothing could be moved.
 */
export function moveMeal(from: { date: string; slot: Slot }, to: { date: string; slot: Slot; time?: string }, todayIso: string, now = Date.now(), only?: ReadonlySet<string>): number | string {
  const es = foodsOf(from, only);
  if (!es.length) return 'There is nothing in that meal to move';
  const was = { ...es[0] };
  for (const e of es) {
    const d = draftOf(from.date, e);
    d.date = to.date;
    d.slot = to.slot;
    if (to.time) d.time = to.time;
    else if (from.date !== to.date) d.time = passed(to.date, d.time, now);
    // The day is the only thing that can be refused, and it is the same for every food: the first one decides.
    const err = applyDraft(d, todayIso);
    if (err) return err;
  }
  // Foods given the same time would lose their order when sorted, so each sits a millisecond after the last,
  // all of them after any food already eaten at that minute.
  const at = to.time ? stampFor(to.date, to.time, was, from.date) : NaN;
  if (!Number.isNaN(at)) {
    const base = afterOthers(to.date, at, new Set(es.map((e) => e.id)));
    es.forEach((e, i) => (e.t = base + i));
    dayLog(to.date).e.sort((a, b) => a.t - b.t);
  }
  return es.length;
}

/**
 * Copies every food of one meal on one day to another meal, day or time, leaving the originals where they are (`only`:
 * just these of its foods). The copies are new entries (new ids) with the same amounts, nutrients, plan items and
 * estimates, and foods that shared a name still do. With a time,
 * every copy takes it and they keep their order; without one, each keeps its own clock time, never later than now.
 * Copying onto the same day, meal and time doubles the meal. Returns how many foods were copied, or a message when
 * none could be.
 */
export function copyMeal(from: { date: string; slot: Slot }, to: { date: string; slot: Slot; time?: string }, todayIso: string, now = Date.now(), only?: ReadonlySet<string>): number | string {
  const es = foodsOf(from, only),
    dish = freshDishes();
  if (!es.length) return 'There is nothing in that meal to copy';
  const err = dayIssue(from.date, to.date, todayIso);
  if (err) return err;
  const at = to.time ? stampOf(to.date, to.time) : NaN;
  const copies = es.map((e): Entry => {
    const c: Entry = { ...e, id: uid(), slot: to.slot, v: [...e.v], t: Number.isNaN(at) ? stampOf(to.date, passed(to.date, clockOf(e.t), now)) : at };
    if (e.x) c.x = [...e.x];
    if (e.est) c.est = { from: e.est.from, k: [...e.est.k] };
    if (e.items) c.items = copyItems(e.items);
    if (e.dish) c.dish = dish(e.dish);
    return c;
  });
  // Each copy sits at least a millisecond after the last, all after any food already eaten at that minute, so they keep their order.
  const first = Math.min(...copies.map((c) => c.t)),
    base = afterOthers(to.date, first, new Set());
  let last = -Infinity;
  for (const c of copies) {
    last = c.t = Math.max(c.t - first + base, last + 1);
    if (c.fid != null && c.g) noteUse(S.used, c.fid, c.g, now);
  }
  dayLog(to.date).e.push(...copies);
  dayLog(to.date).e.sort((a, b) => a.t - b.t);
  return copies.length;
}
