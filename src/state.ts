import type { RemindPrefs } from './reminders';
import type { Food } from './foods';
import type { NKey, NVec, Profile, Targets } from './nutrients';
import { SHOP_TEMPLATE, type ShopItem } from './data/shop';
import { PROG, sameAsDefault, type Prescription, type ProgSession, type Programme } from './data/workouts';
import type { Used } from './usage';
import { cleanEst, type Est } from './estimate';

export type Slot = 'b' | 'l' | 's' | 'd';
/** How the person likes to move, asked on the welcome's last step (product plan, 21 December 2026). Missing means gym: everyone had the gym programme before. */
export type Move = 'walk' | 'home' | 'gym';
export const MOVES: Move[] = ['walk', 'home', 'gym'];
/** How this person likes to move: gym for saves from before the question existed. */
export const moveOf = (p: { move?: Move } | undefined): Move => (p?.move && MOVES.includes(p.move) ? p.move : 'gym');
export const SLOTS: Slot[] = ['b', 'l', 's', 'd'];
export const SLOT_NAME: Record<Slot, string> = { b: 'Breakfast', l: 'Lunch', s: 'Snacks', d: 'Dinner' };

export interface Entry {
  id: string;
  slot: Slot;
  name: string;
  fid: number | string | null; // food id, null for plan meals and quick adds
  g: number | null; // grams eaten, null for quick add
  v: NVec; // nutrients for this amount
  x?: NKey[]; // nutrients only partly known (some foods in a plan meal had no data); v holds the known part
  plan?: string; // "day-slotIndex" when logged from the meal plan
  items?: [number | string, number][]; // what a plan meal was made of, as [plan food id, grams], so each item can be changed later
  est?: Est; // nutrients estimated from a similar database food (src/estimate.ts)
  t: number;
}
/** st: steps counted or typed for the day. steps: the old yes or no tick from before counts existed. w: water in ml. */
export interface DayLog { e: Entry[]; st?: number; steps?: 0 | 1; w?: number; hide?: Partial<Record<Slot, 1>> }
/** rir: reps the person could still have done (0 to 3, 3 meaning 3 or more), asked after a set is ticked; optional. */
export interface SetRow { kg: number | ''; r: number | ''; ok: 0 | 1; rir?: number }
/** plan: this workout's own exercises as [exercise, sets, reps, rest seconds], given when the workout starts so
 * later programme edits never change it, and replaced when an exercise is swapped, added or removed mid-workout.
 * name, min: another activity (day "other"): what it was and for how many minutes. */
export interface Session { id: string; day: string; date: string; ex: Record<string, SetRow[]>; plan?: Prescription[]; name?: string; min?: number; t0: number; t1?: number; done: 0 | 1 }

export interface State {
  v: 2;
  profile: Profile | null;
  targets: Targets;
  prefs: { plan: boolean; gymDays: number[]; haptics: boolean; currency: 'INR' | 'AUD'; crash?: boolean; adjusted?: string; ckSeen?: string; remind?: RemindPrefs; stepGoal?: number; waterGoal?: number; health?: boolean; heightUnit?: 'cm' | 'ftin'; lifts?: string[]; move?: Move }; // crash: undefined means on. adjusted: when the weekly check-in last changed the calorie target. health: steps are read from Health Connect. ckSeen: the week end (ISO date) of the check-in dismissed on Today
  days: Record<string, DayLog>;
  weights: Record<string, number>;
  myFoods: Food[];
  recent: Food[];
  shop: { items: ShopItem[]; have: Record<string, 1>; trim: boolean; checked: string };
  lifts: Record<string, Session>;
  active: string | null;
  prep: Record<string, Record<number, 1>>;
  used: Used; // how often each food was logged, the amount last time and when
  prog?: Programme; // the person's own training programme; undefined means the built-in one (PROG and ORDER)
}

export const defaultState = (): State => ({
  v: 2,
  profile: null,
  targets: { kcal: 2200, protein: 160, carbs: 220, fat: 60, fibre: 30 },
  prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR' },
  days: {},
  weights: {},
  myFoods: [],
  recent: [],
  shop: { items: [], have: {}, trim: false, checked: '2026-11-24' },
  lifts: {},
  active: null,
  prep: {},
  used: {},
});

/**
 * A saved programme made safe to use: a rotation of sessions that exist, each with a name, a focus line and
 * exercise rows of [key, sets, reps, rest seconds]. Odd rows are fixed where possible and dropped otherwise.
 * Undefined when there is no usable programme, so the built-in default applies.
 */
export function cleanProgramme(p: unknown): Programme | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const r = p as Partial<Programme>;
  if (!Array.isArray(r.order) || !r.s || typeof r.s !== 'object') return undefined;
  const s: Record<string, ProgSession> = {};
  for (const [k, v] of Object.entries(r.s)) {
    if (!k || !v || typeof v !== 'object') continue;
    const rows = Array.isArray(v.x) ? v.x : [];
    const x: Prescription[] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0]) continue;
      const rx: Prescription = [row[0], clampInt(row[1], 1, 20, 3), String(row[2] ?? '8-12').slice(0, 20) || '8-12', clampInt(row[3], 0, 600, 90)];
      if (row[4] === 1) rx.push(1);
      x.push(rx);
    }
    s[k] = { n: String(v.n ?? '').slice(0, 40) || 'Session', t: String(v.t ?? '').slice(0, 40), x };
  }
  const order = r.order.filter((k): k is string => typeof k === 'string' && !!s[k]);
  if (!order.length) return undefined;
  return { order, s: Object.fromEntries(order.map((k) => [k, s[k]])) };
}
/** A saved programme made safe, or undefined when it is exactly the built-in one, so a later default applies. */
const ownProgramme = (p: unknown): Programme | undefined => {
  const c = cleanProgramme(p);
  return sameAsDefault(c) ? undefined : c;
};
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** A number from a save, also when a hand-edited backup holds it as text. Undefined when it is not a usable number. */
const num = (x: unknown, min = 0): number | undefined => {
  const n = typeof x === 'string' && x.trim() ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) && n >= min ? n : undefined;
};
let fixId = 0;

/** A logged food made safe for every screen, or null when it is not one: a name, a meal, a time and a row of numbers (null where unknown). */
export function cleanEntry(x: unknown, date: string): Entry | null {
  if (!isObj(x)) return null;
  const v = Array.isArray(x.v) ? x.v : [];
  const e = {
    ...x,
    id: typeof x.id === 'string' && x.id ? x.id : `fix${date}${fixId++}`,
    slot: SLOTS.includes(x.slot) ? x.slot : 's',
    name: typeof x.name === 'string' ? x.name : 'Food',
    fid: x.fid ?? null,
    g: num(x.g) ?? null,
    // A value that is not a number becomes null (no data); a short row reads as 0 for what it lacks (val()).
    v: v.every((n) => n === null || typeof n === 'number') ? v : v.map((n) => num(n, -Infinity) ?? null),
    t: num(x.t) ?? 0,
  } as Entry;
  const est = cleanEst(x.est);
  if (est) e.est = est;
  else delete e.est;
  return e;
}

/**
 * A workout made safe, or null when it is not one. A finished gym workout from before a workout carried its own
 * list is frozen with the built-in programme it could only have come from, so editing the programme later never
 * changes what a past workout shows.
 */
export function cleanSession(id: string, x: unknown): Session | null {
  if (!isObj(x) || typeof x.day !== 'string') return null;
  const ex = isObj(x.ex) ? Object.fromEntries(Object.entries(x.ex).filter(([, sets]) => Array.isArray(sets))) : {};
  const s = { ...x, id: typeof x.id === 'string' ? x.id : id, ex } as Session;
  if (s.done && !s.plan && s.day !== 'other' && PROG[s.day]) {
    s.plan = PROG[s.day].x.map((p): Prescription => [...p]);
    s.name ??= PROG[s.day].n;
  }
  return s;
}

/**
 * Days made safe for every screen: each day an object with a list of foods, each food with a name, a meal, a time
 * and a full row of numbers, steps and water as numbers. Anything that cannot be read is left out; the rest is kept.
 */
function cleanDays(raw: unknown): Record<string, DayLog> {
  const out: Record<string, DayLog> = {};
  if (!isObj(raw)) return out;
  for (const [date, L] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isObj(L)) continue;
    const e = (Array.isArray(L.e) ? L.e : []).map((x) => cleanEntry(x, date)).filter((x): x is Entry => !!x);
    const day: DayLog = { ...L, e } as DayLog;
    const st = num(L.st);
    if (st != null) day.st = Math.round(st);
    else delete day.st;
    const w = num(L.w);
    if (w != null && w > 0) day.w = Math.round(w);
    else delete day.w;
    if (L.steps !== 0 && L.steps !== 1) delete day.steps;
    if (!isObj(L.hide)) delete day.hide;
    out[date] = day;
  }
  return out;
}

/** Workouts made safe; a workout that cannot be read is left out. */
function cleanLifts(raw: unknown): Record<string, Session> {
  const out: Record<string, Session> = {};
  if (!isObj(raw)) return out;
  for (const [id, x] of Object.entries(raw)) {
    const c = cleanSession(id, x);
    if (c) out[id] = c;
  }
  return out;
}

/** Most lifts the Strength card can show. */
export const MAX_LIFTS = 8;

/** Settings a screen reads as numbers or lists, put back to their defaults when a backup holds something else. */
function cleanPrefs(p: State['prefs'], dflt: State['prefs']): State['prefs'] {
  const out = { ...p };
  if (!Array.isArray(out.gymDays) || !out.gymDays.every((n) => Number.isInteger(n) && n >= 0 && n <= 6)) out.gymDays = [...dflt.gymDays];
  for (const k of ['stepGoal', 'waterGoal'] as const) {
    const n = num(out[k], 1);
    if (n == null) delete out[k];
    else out[k] = n;
  }
  // The lifts shown under Strength: exercise keys, at most 8 (missing means the built-in lifts that have data).
  if (Array.isArray(out.lifts)) out.lifts = [...new Set(out.lifts.filter((k): k is string => typeof k === 'string' && k !== ''))].slice(0, MAX_LIFTS);
  else delete out.lifts;
  if (typeof out.ckSeen !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(out.ckSeen)) delete out.ckSeen;
  if (out.heightUnit !== 'cm' && out.heightUnit !== 'ftin') delete out.heightUnit;
  if (!MOVES.includes(out.move as Move)) delete out.move;
  return out;
}

/** Fill any missing keys so older or partial saves keep working. */
export function migrate(raw: unknown): State {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<State>;
  // Saves from before version 3 came from the Adelaide app: keep them in dollars with the Adelaide starter list.
  const legacy = r.prefs?.currency == null;
  const items = Array.isArray(r.shop?.items) ? r.shop!.items : legacy ? SHOP_TEMPLATE.map((i) => ({ ...i })) : d.shop.items;
  const lifts = cleanLifts(r.lifts);
  return {
    ...d,
    ...r,
    v: 2,
    targets: { ...d.targets, ...(r.targets ?? {}) },
    prefs: cleanPrefs({ ...d.prefs, ...(isObj(r.prefs) ? r.prefs : {}), currency: r.prefs?.currency ?? (legacy ? 'AUD' : 'INR') }, d.prefs),
    shop: { ...d.shop, ...(r.shop ?? {}), items },
    days: cleanDays(r.days),
    weights: Object.fromEntries(Object.entries(isObj(r.weights) ? r.weights : {}).flatMap(([k, kg]) => (num(kg, 1) != null ? [[k, num(kg, 1)!]] : []))),
    myFoods: Array.isArray(r.myFoods) ? r.myFoods : [],
    recent: Array.isArray(r.recent) ? r.recent : [],
    lifts,
    prep: r.prep && typeof r.prep === 'object' ? r.prep : {},
    used: isObj(r.used) ? r.used : {},
    // The workout in progress must exist and not be finished, or Train would show a workout that is not there.
    active: typeof r.active === 'string' && lifts[r.active] && !lifts[r.active].done ? r.active : null,
    prog: ownProgramme(r.prog),
  };
}

// ---------- storage: IndexedDB with a localStorage fallback ----------
const DB_NAME = 'cutto90';
const KEY = 'state';
/** Where versions before 21 December 2026 put a save the database refused. It says nothing about its age. */
const LS_KEY = 'cutto90.state';
/**
 * Every save is numbered, beside the data. A save goes to localStorage only when the database refuses it (a full
 * phone), so when both hold a copy the one with the higher number is the newest.
 */
const REV = 'stateRev';
const LS_FALLBACK = 'cutto90.fallback';
let rev = 0;

/**
 * The phone's database would not open or could not be read. The data is most likely still in it, so the app must not
 * go on with an empty state: the next save would write that over it.
 */
export class StoreError extends Error {
  override name = 'StoreError';
}

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const q = indexedDB.open(DB_NAME, 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

/** Runs one transaction on the app's store and closes the connection after it. `run` gives back how to read the result. */
async function withStore<T>(mode: IDBTransactionMode, run: (kv: IDBObjectStore) => () => T): Promise<T> {
  const db = await idb();
  try {
    return await new Promise<T>((res, rej) => {
      const tx = db.transaction('kv', mode);
      const out = run(tx.objectStore('kv'));
      tx.oncomplete = () => res(out());
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Read one value from the app's IndexedDB store (undefined when absent). */
export const kvGet = (key: string): Promise<unknown> =>
  withStore('readonly', (kv) => {
    const q = kv.get(key);
    return () => q.result as unknown;
  });

/** Write one value to the app's IndexedDB store; resolves once it is stored. */
export const kvPut = (key: string, value: unknown): Promise<void> =>
  withStore('readwrite', (kv) => {
    kv.put(value, key);
    return () => undefined;
  });

type Copy = { v: unknown; rev: number };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** What the database holds; `none` in a browser that has no database to use, `failed` or `stuck` when it has one that would not answer. */
async function readDb(timeout: number): Promise<Copy | 'none' | 'failed' | 'stuck'> {
  try {
    const read = withStore('readonly', (kv): (() => Copy) => {
      const v = kv.get(KEY),
        n = kv.get(REV);
      return () => ({ v: v.result as unknown, rev: Number(n.result) || 0 });
    });
    return await Promise.race([read, wait(timeout).then(() => 'stuck' as const)]);
  } catch (e) {
    // No database here, or the browser's settings block it: localStorage is the only store there is.
    return typeof indexedDB === 'undefined' || !indexedDB || /^(SecurityError|NotSupportedError)$/.test((e as Error | null)?.name ?? '') ? 'none' : 'failed';
  }
}

function readLocal(): { fallback: Copy | null; old: unknown } {
  const read = (k: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch {
      return null;
    }
  };
  const f = read(LS_FALLBACK);
  return { fallback: isObj(f) && isObj(f.v) && typeof f.rev === 'number' ? { v: f.v, rev: f.rev } : null, old: read(LS_KEY) };
}

/**
 * The person's data: the newest copy there is. A database that fails is tried again after each wait in `retries`,
 * because one that will not open at this moment usually opens the next. Throws StoreError when it still cannot be
 * read and no newer copy is at hand: then nothing may be shown as empty, and nothing saved.
 */
export async function loadState(retries = [150, 500, 1500], timeout = 8000): Promise<State> {
  let db = await readDb(timeout);
  for (const ms of retries) {
    if (db !== 'failed') break;
    await wait(ms);
    db = await readDb(timeout);
  }
  const { fallback, old } = readLocal();
  const inDb = typeof db === 'object' && db.v ? db : null;
  if (fallback && fallback.rev > (inDb?.rev ?? 0)) {
    rev = fallback.rev;
    return migrate(fallback.v);
  }
  if (inDb) {
    rev = inDb.rev;
    return migrate(inDb.v);
  }
  if (db === 'failed' || db === 'stuck') throw new StoreError(`The database ${db === 'stuck' ? 'did not answer' : 'could not be read'}`);
  return migrate(old);
}

/** Saves the state. Resolves false only when neither IndexedDB nor localStorage could store it. */
export async function writeState(s: State, json = JSON.stringify(s)): Promise<boolean> {
  const n = ++rev;
  try {
    await withStore('readwrite', (kv) => {
      kv.put(JSON.parse(json), KEY);
      kv.put(n, REV);
      return () => undefined;
    });
    // The database holds the newest data again, so no other copy is needed.
    try {
      localStorage.removeItem(LS_FALLBACK);
      localStorage.removeItem(LS_KEY);
    } catch {
      /* no localStorage */
    }
    return true;
  } catch {
    /* fall back */
  }
  try {
    localStorage.setItem(LS_FALLBACK, `{"rev":${n},"v":${json}}`);
    return true;
  } catch {
    return false; // storage unavailable: data lives for this session only
  }
}

/** Whether something else, another tab of the website, has saved since this page last read or wrote the data. */
export async function savedElsewhere(): Promise<boolean> {
  try {
    return (Number(await kvGet(REV)) || 0) > rev;
  } catch {
    return false;
  }
}

/** Ask the browser not to evict our data under storage pressure (installed PWAs usually get this). */
export function requestPersist() {
  try {
    navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
}

export function isValidBackup(d: unknown): d is State {
  if (!d || typeof d !== 'object') return false;
  const x = d as Record<string, unknown>;
  return typeof x.days === 'object' && typeof x.weights === 'object' && 'targets' in x;
}

export interface BackupSummary { foodDays: number; lastDay: string | null; workouts: number; weighIns: number }
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * What a backup holds, said before it replaces this phone's data: days with food, finished workouts and activities,
 * weigh-ins, and the last day any of them was logged (null when there is none). Read from the backup after
 * migrate(), so it counts what the restore will bring. Only reads; zeros for anything it cannot read.
 */
export function backupSummary(s: Pick<State, 'days' | 'weights' | 'lifts'>): BackupSummary {
  const food = Object.entries(isObj(s.days) ? s.days : {})
    .filter(([d, L]) => DATE.test(d) && Array.isArray(L?.e) && L.e.length > 0)
    .map(([d]) => d);
  const weighIns = Object.keys(isObj(s.weights) ? s.weights : {}).filter((d) => DATE.test(d));
  const done = Object.values(isObj(s.lifts) ? s.lifts : {}).filter((w) => isObj(w) && w.done);
  const dates = [...food, ...weighIns, ...done.map((w) => w.date).filter((d) => typeof d === 'string' && DATE.test(d))].sort();
  return { foodDays: food.length, lastDay: dates[dates.length - 1] ?? null, workouts: done.length, weighIns: weighIns.length };
}
