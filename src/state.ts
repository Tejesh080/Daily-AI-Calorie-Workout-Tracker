import { validTime, type RemindPrefs } from './reminders';
import type { Food } from './foods';
import { ACTIVITY, DIETS, NKEYS, kcalFloor, type Diet, type NKey, type NVec, type Profile, type Targets } from './nutrients';
import { OLD_NAMES, OLD_WORDS, PROG, defaultProgramme, sameAsDefault, type Prescription, type ProgSession, type Programme } from './data/workouts';
import { cleanOut } from './leaveout';
import { cleanTape, type Tape } from './tape';
import type { Used } from './usage';
import { cleanEst, type Est } from './estimate';
import { mendServing, plainPortions } from './portions';
import { WAITING, noteFault } from './crash';
import { canName, cut, iso, parseDate, portionName, shortId, whole } from './util';

export type Slot = 'b' | 'l' | 's' | 'd';
/** How the person likes to move, asked on the welcome's last step (product plan, 21 December 2026). Missing means gym: everyone had the gym programme before. */
export type Move = 'walk' | 'home' | 'gym';
export const MOVES: Move[] = ['walk', 'home', 'gym'];
/** How this person likes to move: gym for saves from before the question existed. */
export const moveOf = (p: { move?: Move } | undefined): Move => (p?.move && MOVES.includes(p.move) ? p.move : 'gym');
/** The days picked for workouts (Monday 0). None for someone who walks: they were never asked for any. */
export const workoutDays = (p: { move?: Move; gymDays: number[] }): number[] => (moveOf(p) === 'walk' ? [] : p.gymDays);
export const SLOTS: Slot[] = ['b', 'l', 's', 'd'];
export const SLOT_NAME: Record<Slot, string> = { b: 'Breakfast', l: 'Lunch', s: 'Snacks', d: 'Dinner' };

/** The meal a food was part of, when several foods were read together: the same id and name on every one of them (src/dish.ts). */
export interface Dish {
  id: string;
  n: string;
}
/** The longest name of such a meal. */
export const DISH_NAME = 80;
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
  dish?: Dish; // the meal it was part of: "Mixed kebab with rice"
  pic?: string; // the name of the meal's photo on this phone (src/photos.ts)
  t: number;
}
/** A favourite: what was logged, without when. `t`: when it was made or last logged. */
export interface Fav {
  id: string;
  name: string;
  t: number;
  es: Omit<Entry, 'id' | 'slot' | 't' | 'dish'>[];
}
/** st: steps counted or typed for the day. typed: they were typed, so the phone's count leaves them. steps: the old yes or no tick from before counts existed. w: water in ml. */
export interface DayLog { e: Entry[]; st?: number; typed?: 1; steps?: 0 | 1; w?: number; hide?: Partial<Record<Slot, 1>> }
/** rir: reps the person could still have done (0 to 3, 3 meaning 3 or more), asked after a set is ticked; optional. */
/** id: on a set from a typed line, the line it came from, the same on every phone (src/setline.ts). */
export interface SetRow { kg: number | ''; r: number | ''; ok: 0 | 1; rir?: number; id?: string }
/** plan: this workout's own exercises as [exercise, sets, reps, rest seconds], given when the workout starts so
 * later programme edits never change it, and replaced when an exercise is swapped, added or removed mid-workout.
 * name, min: another activity (day "other"): what it was and for how many minutes. */
/** A workout somebody saved under My workouts. `of`: the ready one it was taken from (src/data/ideas.ts), for its picture. */
export interface Mine { id: string; n: string; x: Prescription[]; of?: string }
export const MAX_MINE = 40;
export interface Session { id: string; day: string; date: string; ex: Record<string, SetRow[]>; plan?: Prescription[]; name?: string; min?: number; t0: number; t1?: number; done: 0 | 1; /** Came from Health Connect, with how far it went and what it burned where that is known. */ hc?: 1; km?: number; kcal?: number; /** Typed in for an earlier day, until it is saved: nobody is doing it now, so it has no clock and no rest. */ back?: 1 }

/**
 * The meal plan the person started in an earlier version (see State.shop): since when, `own` for one that began empty, `off` for the day it was
 * paused. `days`: what they chose themselves for a date and a meal, a dish of the app by its name or '' for nothing.
 */
export interface MealPlan {
  from: string;
  own?: true;
  off?: string;
  days?: Record<string, Partial<Record<Slot, string>>>;
}

/** A line of the shopping list (State.shop), which no screen shows any more. */
export interface ShopItem { id: string; name: string; qty: string; store: string; product: string; pack: number | null; use: number; weekly?: number; unit?: string; checked?: string } // prettier-ignore
export interface State {
  v: 2;
  profile: Profile | null;
  targets: Targets;
  prefs: { plan: boolean; gymDays: number[]; haptics: boolean; currency: 'INR' | 'AUD'; crash?: boolean; photos?: false; adjusted?: string; ckSeen?: string; remind?: RemindPrefs; stepGoal?: number; waterGoal?: number; health?: boolean; heightUnit?: 'cm' | 'ftin'; lifts?: string[]; move?: Move; meals?: 'explore' | 'plan' | 'saved'; out?: string[]; tape?: 'cm' | 'in'; coach?: 'f' | 'm'; mine?: Mine[]; notes?: Record<string, string> }; // coach: who shows the exercises, when it is not the one that fits the profile (src/coach.ts). notes: one for each exercise, on its page. tape: the unit of the measurements. out: foods left out of the app's dishes (src/leaveout.ts). crash: whether this phone sends error reports; undefined means not asked yet, and nothing is sent. adjusted: when the weekly check-in last changed the calorie target. health: steps are read from Health Connect. ckSeen: the week end (ISO date) of the check-in dismissed on Today
  days: Record<string, DayLog>;
  weights: Record<string, number>;
  tape?: Record<string, Tape>; // body measurements in cm, by the day (src/tape.ts); undefined means none
  myFoods: Food[];
  recent: Food[];
  /** `plan`: the week (its Monday), diet and calories the plan's lines are for, and `own` for what the person had changed in it. `kept`: plan lines the person filled in that are not in this week's plan. */
  /** From an earlier version: Groceries and My plan went on 27 December 2026. Kept, synced and backed up as they are, shown nowhere, so nothing anybody saved is lost. */
  shop: { items: ShopItem[]; have: Record<string, 1>; trim: boolean; checked: string; plan?: { week: string; diet: Diet; kcal: number; dishes?: string }; kept?: ShopItem[] };
  lifts: Record<string, Session>;
  active: string | null;
  prep: Record<string, Record<number, 1>>;
  used: Used; // how often each food was logged, the amount last time and when
  prog?: Programme; // the person's own training programme; undefined means the built-in one (PROG and ORDER)
  mealplan?: MealPlan; // kept from an earlier version, as `shop` is; undefined means none
  /** A mark of its own each time everything on this phone is deleted, so another window of the website knows and puts nothing back (persist() in src/app.ts). */
  wiped?: string;
  favs?: Fav[]; // foods and meals kept to log again (src/favs.ts); undefined means none
  /** What Health Connect has offered already, on this phone only: the days of weigh-ins, workouts by their id there, and the day they were last read (src/healthin.ts). */
  hc?: { w: string[]; a: Record<string, string>; at?: string };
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

/** Exercise rows of [key, sets, reps, rest seconds, superset flag] made safe; a row without an exercise is left out. */
function cleanRows(rows: unknown, maxSets: number): Prescription[] {
  const out: Prescription[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !canName(row[0])) continue;
    const reps = typeof row[2] === 'string' || typeof row[2] === 'number' ? cut(String(row[2]), 20) : '';
    const rx: Prescription = [row[0], clampInt(row[1], 1, maxSets, 3), reps || '8-12', clampInt(row[3], 0, 600, 90)];
    if (row[4] === 1) rx.push(1);
    out.push(rx);
  }
  return out;
}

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
    if (!canName(k) || !v || typeof v !== 'object') continue;
    const t = cut(text(v.t) ?? '', 40),
      n = cut(text(v.n) ?? '', 40) || 'Workout';
    s[k] = { n: (OLD_WORDS.has(t) && OLD_NAMES.get(n)) || n, t: OLD_WORDS.get(t) ?? t, x: cleanRows(v.x, 20) };
  }
  const order = r.order.filter((k): k is string => typeof k === 'string' && canName(k) && !!s[k]);
  if (!order.length) return undefined;
  const next = isObj(r.next) && typeof r.next.after === 'string' && order.includes(r.next.k as string) ? { k: r.next.k as string, after: r.next.after } : null;
  return { order, s: Object.fromEntries(order.map((k) => [k, s[k]])), ...(next && { next }) };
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

export const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** A number from a save, also when a hand-edited backup holds it as text. Undefined when it is not a usable number. */
const num = (x: unknown, min = 0, max = Infinity): number | undefined => {
  const n = typeof x === 'string' && x.trim() ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A day of the calendar as it is saved. 30 February is none, though JavaScript reads it as 2 March. */
export const isDate = (x: unknown): x is string => typeof x === 'string' && DATE.test(x) && iso(parseDate(x)) === x;
/** A row of nutrient numbers: a value that is not a number becomes null (no data); a short row reads as 0 for what it lacks (val()). */
const cleanVec = (v: unknown): NVec => {
  const a = Array.isArray(v) ? v : [];
  return a.every((n) => n === null || Number.isFinite(n)) ? a : a.map((n) => num(n, -Infinity) ?? null);
};
/** Nutrient names a list may hold; undefined when there is none, so the key can be left out. */
const cleanKeys = (x: unknown): NKey[] | undefined => {
  const k = (Array.isArray(x) ? x : []).filter((n): n is NKey => NKEYS.includes(n as NKey));
  return k.length ? k : undefined;
};
/** Sets `key` on `o` when `v` is a usable value, and removes it otherwise. */
const put = <T extends object, K extends keyof T>(o: T, key: K, v: T[K] | undefined) => {
  if (v === undefined) delete o[key];
  else o[key] = v;
};
const text = (x: unknown): string | undefined => (typeof x === 'string' ? whole(x) : undefined);
const foodId = (x: unknown): number | string | undefined => (Number.isFinite(x) || (typeof x === 'string' && x) ? (x as number | string) : undefined);
let fixId = 0;

/** A logged food made safe for every screen, or null when it is not one: a name, a meal, a time and a row of numbers (null where unknown). */
export function cleanEntry(x: unknown, date: string): Entry | null {
  if (!isObj(x)) return null;
  const e = {
    ...x,
    id: typeof x.id === 'string' && x.id ? shortId(x.id) : `fix${date}${fixId++}`,
    slot: SLOTS.includes(x.slot) ? x.slot : 's',
    name: text(x.name) ?? 'Food',
    fid: foodId(x.fid) ?? null,
    g: num(x.g) ?? null,
    v: cleanVec(x.v),
    t: num(x.t) ?? 0,
  } as Entry;
  put(e, 'est', cleanEst(x.est));
  put(e, 'x', cleanKeys(x.x));
  put(e, 'plan', text(x.plan));
  // What a plan meal was made of: usable only when every item is, because the meal's numbers are their sum.
  const items = Array.isArray(x.items) ? x.items : [];
  const whole = items.length > 0 && items.every((i) => Array.isArray(i) && foodId(i[0]) !== undefined && canName(String(i[0])) && num(i[1]) !== undefined);
  put(e, 'items', whole ? items.map((i): [number | string, number] => [i[0], num(i[1])!]) : undefined);
  put(e, 'dish', cleanDish(x.dish));
  put(e, 'pic', typeof x.pic === 'string' && /^[a-z0-9]{9,20}$/.test(x.pic) ? x.pic : undefined);
  return e;
}
/** The meal a food says it was part of; undefined without an id or a name, and the food then stands by itself. */
function cleanDish(x: unknown): Dish | undefined {
  if (!isObj(x)) return undefined;
  const id = shortId(text(x.id) ?? ''),
    n = cut((text(x.n) ?? '').trim(), DISH_NAME);
  return id && n ? { id, n } : undefined;
}

/** A food of the person's own, or a recent one, made safe for the lists and the amount screen; null when it has no id or no numbers. */
export function cleanFood(x: unknown): Food | null {
  if (!isObj(x) || foodId(x.id) === undefined || !Array.isArray(x.v)) return null;
  const f = {
    ...x,
    id: x.id,
    name: text(x.name) || 'Food',
    src: ['s', 'f', 'r', 'i', 'n', 'u', 'o'].includes(x.src) ? x.src : 'u',
    v: cleanVec(x.v),
    portions: (Array.isArray(x.portions) ? x.portions : []).flatMap((p): [string, number][] => (Array.isArray(p) && typeof p[0] === 'string' && num(p[1], 0.001) !== undefined ? [[portionName(p[0]), num(p[1])!]] : [])),
  } as Food;
  // A copy of a US food saved before its amounts were put into everyday words ("3 oz").
  f.portions = plainPortions(f).map(([l, g]) => [mendServing(l), g]);
  put(f, 'brand', text(x.brand) || undefined);
  put(f, 'diet', x.diet === 'v' || x.diet === 'e' || x.diet === 'n' ? x.diet : undefined);
  put(f, 'jain', x.jain === true ? true : undefined);
  put(f, 'x', cleanKeys(x.x));
  put(f, 'est', cleanEst(x.est));
  const r = isObj(x.recipe) && Array.isArray(x.recipe.items) ? x.recipe : null;
  const items = (r?.items ?? []).flatMap((i: unknown) => {
    const of = isObj(i) ? cleanFood(i.f) : null;
    const g = isObj(i) ? num(i.g) : undefined;
    return of && g !== undefined ? [{ f: of, g }] : [];
  });
  const dish = text(r?.dish);
  put(f, 'recipe', r && items.length ? { items, servings: num(r.servings, 0.01) ?? 1, cooked: num(r.cooked, 0.01) ?? null, ...(dish && { dish }) } : undefined);
  return f;
}
export const cleanFoods = (x: unknown): Food[] => (Array.isArray(x) ? x : []).map(cleanFood).filter((f): f is Food => !!f);

/**
 * The person's details, or null when what the targets are worked out from cannot be read: then the app asks again and
 * keeps everything that was logged.
 */
export function cleanProfile(x: unknown): Profile | null {
  if (!isObj(x) || (x.sex !== 'm' && x.sex !== 'f')) return null;
  const within = (v: unknown, lo: number, hi: number) => {
    const n = num(v, lo);
    return n !== undefined && n <= hi ? n : undefined;
  };
  const age = within(x.age, 5, 130),
    heightCm = within(x.heightCm, 60, 280),
    startKg = within(x.startKg, 15, 700),
    goalKg = within(x.goalKg, 15, 700);
  if (age === undefined || heightCm === undefined || startKg === undefined || goalKg === undefined) return null;
  const p = { ...x, sex: x.sex, age, heightCm, startKg, goalKg, activity: within(x.activity, 1, 3) ?? ACTIVITY[1].v, pace: within(x.pace, 0, 3) ?? 0.5 } as Profile;
  // A diet this version does not know, from a newer one, is read as veg: never meat for someone who does not eat it.
  put(p, 'diet', x.diet == null ? undefined : DIETS.some((d) => d.v === x.diet) ? (x.diet as Diet) : 'veg');
  return p;
}

/** Daily targets as numbers, never under the lowest calories the app accepts. */
export function cleanTargets(x: unknown, sex: Profile['sex'] = 'f'): Targets {
  const d = defaultState().targets,
    r = isObj(x) ? x : {};
  const n = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fibre') => num(r[k]) ?? d[k];
  const t: Targets = { kcal: Math.min(20000, Math.max(kcalFloor(sex), n('kcal'))), protein: n('protein'), carbs: n('carbs'), fat: n('fat'), fibre: n('fibre') };
  if (r.custom === true) t.custom = true;
  return t;
}

/** The shopping list of an earlier version (State.shop): items with an id and a name, ticks, and prices as numbers. */
export function cleanShop(x: unknown, dflt: State['shop'] = defaultState().shop): State['shop'] {
  const r = isObj(x) ? x : {};
  const line = (i: unknown): ShopItem[] => {
    if (!isObj(i) || typeof i.id !== 'string' || !i.id) return [];
    const it = { ...i, id: i.id, name: text(i.name) ?? 'Item', qty: text(i.qty) ?? '', store: text(i.store) ?? '', product: text(i.product) ?? '', pack: num(i.pack) ?? null, use: num(i.use) ?? 1 } as ShopItem;
    put(it, 'weekly', num(i.weekly));
    put(it, 'unit', text(i.unit));
    put(it, 'checked', text(i.checked));
    return [it];
  };
  const items = (Array.isArray(r.items) ? r.items : dflt.items).flatMap(line);
  const have = Object.fromEntries(Object.entries(isObj(r.have) ? r.have : {}).filter(([id, on]) => on && canName(id))) as Record<string, 1>;
  const out: State['shop'] = { ...dflt, ...r, items, have, trim: r.trim === true, checked: isDate(r.checked) ? r.checked : dflt.checked };
  const p = isObj(r.plan) ? r.plan : {},
    diet = DIETS.find((d) => d.v === p.diet)?.v,
    kcal = num(p.kcal),
    dishes = text(p.dishes);
  put(out, 'plan', isDate(p.week) && diet && kcal ? { week: p.week, diet, kcal, ...(dishes && { dishes }) } : undefined);
  const kept = Array.isArray(r.kept) ? r.kept.flatMap(line) : [];
  put(out, 'kept', kept.length ? kept : undefined);
  return out;
}

/**
 * A workout made safe, or null when it is not one, or its day cannot be told. A finished gym workout from before a
 * workout carried its own list is frozen with the built-in programme it could only have come from, so editing the
 * programme later never changes what a past workout shows.
 */
export function cleanSession(id: string, x: unknown): Session | null {
  if (!canName(id) || !isObj(x) || typeof x.day !== 'string') return null;
  const t0 = num(x.t0);
  // A start time from this century says which day it was when the date itself cannot be read.
  const date = isDate(x.date) ? x.date : t0 && t0 > 946684800000 ? iso(new Date(t0)) : null;
  if (!date) return null;
  const ex: Record<string, SetRow[]> = {};
  for (const [k, sets] of Object.entries(isObj(x.ex) ? x.ex : {}))
    if (canName(k) && Array.isArray(sets)) ex[k] = sets.filter(isObj).map((r) => ({ ...r, kg: num(r.kg) ?? '', r: num(r.r) ?? '', ok: r.ok ? 1 : 0 }) as SetRow);
  // One with an end was finished. Until 22 December 2026 opening it to fix it took that away until it was saved again.
  const s = { ...x, id, date, ex, day: canName(x.day) ? x.day : 'import', t0: t0 ?? parseDate(date).getTime(), done: x.done || num(x.t1) != null ? 1 : 0 } as Session;
  put(s, 'plan', Array.isArray(x.plan) ? cleanRows(x.plan, 99) : undefined);
  put(s, 'name', text(x.name));
  put(s, 'min', num(x.min));
  put(s, 't1', num(x.t1));
  put(s, 'hc', x.hc === 1 ? 1 : undefined);
  put(s, 'back', x.back === 1 && !s.done ? 1 : undefined);
  put(s, 'km', num(x.km, 0.1, 1000));
  put(s, 'kcal', num(x.kcal, 1, 20_000));
  if (s.done && !s.plan && s.day !== 'other' && PROG[s.day]) {
    s.plan = PROG[s.day].x.map((p): Prescription => [...p]);
    s.name ??= PROG[s.day].n;
  }
  return s;
}

/** The longest name of a planned dish that is read. The app's own have 84 letters at most. */
const PLANNED_NAME = 160;
/** The meal plan made safe, or undefined when there is none. A choice that cannot be read is left out, the rest is kept. */
export function cleanMealPlan(x: unknown): MealPlan | undefined {
  if (!isObj(x)) return undefined;
  const days: NonNullable<MealPlan['days']> = {};
  for (const [date, meals] of Object.entries(isObj(x.days) ? x.days : {})) {
    if (!isDate(date) || !isObj(meals)) continue;
    const day = Object.fromEntries(SLOTS.flatMap((s) => (typeof meals[s] === 'string' ? [[s, cut(meals[s], PLANNED_NAME)]] : [])));
    if (Object.keys(day).length) days[date] = day;
  }
  const chosen = Object.keys(days).sort();
  // Nobody is given a plan by a damaged save: something in it must say that there was one.
  if (!isDate(x.from) && !isDate(x.off) && x.own !== true && !chosen.length) return undefined;
  const p: MealPlan = { from: isDate(x.from) ? x.from : (chosen[0] ?? iso(new Date())) };
  put(p, 'own', x.own === true ? true : undefined);
  put(p, 'off', isDate(x.off) ? x.off : undefined);
  put(p, 'days', chosen.length ? days : undefined);
  return p;
}

/** How often each food was logged: [times, grams last time, when], numbers only. */
const cleanUsed = (x: unknown): Used =>
  Object.fromEntries(Object.entries(isObj(x) ? x : {}).filter(([, u]) => Array.isArray(u) && u.length >= 3 && u.slice(0, 3).every((n) => typeof n === 'number' && Number.isFinite(n)))) as Used;

/**
 * Days made safe for every screen: each day an object with a list of foods, each food with a name, a meal, a time
 * and a full row of numbers, steps and water as numbers. Anything that cannot be read is left out; the rest is kept.
 */
function cleanDays(raw: unknown): Record<string, DayLog> {
  const out: Record<string, DayLog> = {};
  if (!isObj(raw)) return out;
  for (const [date, L] of Object.entries(raw)) {
    if (!isDate(date) || !isObj(L)) continue;
    out[date] = cleanDay(L, (Array.isArray(L.e) ? L.e : []).map((x) => cleanEntry(x, date)).filter((x): x is Entry => !!x));
  }
  return out;
}
/** A day with these foods, and its steps, water and hidden meals made safe. */
export function cleanDay(L: Record<string, unknown>, e: Entry[]): DayLog {
  const day = { ...L, e } as DayLog,
    st = num(L.st),
    w = num(L.w);
  put(day, 'st', st === undefined ? undefined : Math.round(st));
  put(day, 'typed', st !== undefined && L.typed === 1 ? 1 : undefined);
  put(day, 'steps', L.steps === 0 || L.steps === 1 ? L.steps : undefined);
  put(day, 'w', w ? Math.round(w) : undefined);
  const hide = Object.fromEntries(SLOTS.filter((s) => isObj(L.hide) && Object.hasOwnProperty.call(L.hide, s) && L.hide[s]).map((s) => [s, 1 as const]));
  put(day, 'hide', Object.keys(hide).length ? hide : undefined);
  return day;
}

/** Workouts made safe; a workout that cannot be read is left out. */
function cleanLifts(raw: unknown): Record<string, Session> {
  const out: Record<string, Session> = {};
  if (!isObj(raw)) return out;
  for (const [key, x] of Object.entries(raw)) {
    const id = shortId(key); // workouts imported before 22 December 2026 could have an id the account refuses
    const c = cleanSession(id, x);
    if (c) out[id] = c;
  }
  return out;
}

/** Most lifts the Strength card can show. */
export const MAX_LIFTS = 8;

/** The letters a note on an exercise can have, and how many exercises can have one. */
export const NOTE_MAX = 200;
export const NOTES_MAX = 200;
/** A note on an exercise as it is kept, '' for none. */
export const cleanNote = (x: unknown): string => (typeof x === 'string' ? cut(x.trim(), NOTE_MAX).trim() : '');

/** Settings, put back to their defaults where a backup holds something a screen cannot read. */
export function cleanPrefs(p: State['prefs'], dflt: State['prefs'] = defaultState().prefs): State['prefs'] {
  const out = { ...dflt, ...p };
  if (!Array.isArray(out.gymDays) || !out.gymDays.every((n) => Number.isInteger(n) && n >= 0 && n <= 6)) out.gymDays = [...dflt.gymDays];
  if (typeof out.plan !== 'boolean') out.plan = dflt.plan;
  if (typeof out.haptics !== 'boolean') out.haptics = dflt.haptics;
  if (out.currency !== 'INR' && out.currency !== 'AUD') out.currency = dflt.currency;
  if (typeof out.crash !== 'boolean') delete out.crash;
  if (out.health !== true) delete out.health;
  if (out.photos !== false) delete out.photos; // meal photos are kept unless the person said no
  for (const k of ['stepGoal', 'waterGoal'] as const) put(out, k, num(out[k], 1));
  // The lifts shown under Strength: exercise keys, at most 8 (missing means the built-in lifts that have data).
  if (Array.isArray(out.lifts)) out.lifts = [...new Set(out.lifts.filter((k): k is string => typeof k === 'string' && canName(k)))].slice(0, MAX_LIFTS);
  else delete out.lifts;
  for (const k of ['ckSeen', 'adjusted'] as const) if (!isDate(out[k])) delete out[k];
  if (out.heightUnit !== 'cm' && out.heightUnit !== 'ftin') delete out.heightUnit;
  if (!MOVES.includes(out.move as Move)) delete out.move;
  if (!['explore', 'plan', 'saved'].includes(out.meals!)) delete out.meals; // the part of Meals used last
  put(out, 'out', cleanOut(out.out));
  if (out.tape !== 'cm' && out.tape !== 'in') delete out.tape;
  if (out.coach !== 'f' && out.coach !== 'm') delete out.coach;
  const saved = (Array.isArray(out.mine) ? out.mine : []).flatMap((m): Mine[] => {
    if (!isObj(m) || typeof m.id !== 'string' || !/^my\w{1,40}$/.test(m.id)) return [];
    const x = cleanRows(m.x, 20);
    return x.length ? [{ id: m.id, n: cut(text(m.n) ?? '', 40).trim() || 'Workout', x, ...(typeof m.of === 'string' && canName(m.of) && { of: m.of }) }] : [];
  });
  // Two phones can each have saved up to the limit before they saw each other's: all of those stay, and only no more are saved.
  put(out, 'mine', saved.length ? [...new Map(saved.map((m) => [m.id, m])).values()].slice(0, 2 * MAX_MINE) : undefined);
  const notes = isObj(out.notes) ? Object.entries(out.notes).map(([k, t]) => [canName(k) ? k : '', cleanNote(t)]).filter(([k, t]) => k && t) : [];
  put(out, 'notes', notes.length ? Object.fromEntries(notes.slice(0, NOTES_MAX)) : undefined);
  // Reminder times: "HH:MM" each; anything else is off.
  if (isObj(out.remind)) out.remind = Object.fromEntries(Object.entries(out.remind).filter(([, t]) => typeof t === 'string' && validTime(t))) as RemindPrefs;
  else delete out.remind;
  return out;
}

/** A favourite made safe, food by food as the log is; null without a food or a name. */
export function cleanFav(x: unknown): Fav | null {
  if (!isObj(x) || !Array.isArray(x.es)) return null;
  const name = cut((text(x.name) ?? '').trim(), DISH_NAME),
    // Its record in the account is called fav- and this, which together stay within the 64 letters of a name there.
    id = text(x.id) ? shortId(`fav-${text(x.id)}`).slice(4) : '';
  const es = x.es.slice(0, 60).flatMap((e) => {
    const c = isObj(e) && text(e.name) ? cleanEntry(e, '') : null;
    if (!c) return [];
    const { id: _id, slot: _slot, t: _t, dish: _dish, ...food } = c;
    return [food];
  });
  return id && name && es.length ? { id, name, t: num(x.t) ?? 0, es } : null;
}
/** What Health Connect has offered, made safe; undefined when nothing was. */
function cleanHc(x: unknown): State['hc'] {
  if (!isObj(x)) return undefined;
  const out: NonNullable<State['hc']> = { w: Array.isArray(x.w) ? x.w.filter(isDate) : [], a: Object.fromEntries(Object.entries(isObj(x.a) ? x.a : {}).filter((e): e is [string, string] => canName(e[0]) && isDate(e[1]))) };
  put(out, 'at', isDate(x.at) ? x.at : undefined);
  return out;
}
function cleanFavs(raw: unknown): Fav[] | undefined {
  const seen = new Set<string>(),
    out = (Array.isArray(raw) ? raw : []).flatMap((x) => cleanFav(x) ?? []).filter((f) => !seen.has(f.id) && !!seen.add(f.id));
  return out.length ? out : undefined;
}

/** The measurements of every day, without what cannot be read; undefined for none. */
function cleanTapes(raw: unknown): State['tape'] {
  const days = Object.entries(isObj(raw) ? raw : {}).flatMap(([d, x]) => (isDate(d) && cleanTape(x) ? [[d, cleanTape(x)!] as const] : []));
  return days.length ? Object.fromEntries(days) : undefined;
}

/** Fill any missing keys so older or partial saves keep working. */
export function migrate(raw: unknown): State {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<State>;
  const lifts = cleanLifts(r.lifts);
  const profile = cleanProfile(r.profile);
  const prog = ownProgramme(r.prog);
  // The workout in progress must exist and not be finished, or Train would show a workout that is not there. One from
  // before a workout carried its own list gets it now, so choosing another plan never empties it.
  const active = typeof r.active === 'string' && canName(r.active) && lifts[r.active] && !lifts[r.active].done ? r.active : null;
  if (active) put(lifts[active], 'plan', lifts[active].plan ?? (prog ?? defaultProgramme()).s[lifts[active].day]?.x.map((x): Prescription => [...x]));
  return {
    ...d,
    ...r,
    v: 2,
    profile,
    targets: cleanTargets(r.targets, profile?.sex),
    prefs: cleanPrefs({ ...d.prefs, ...(isObj(r.prefs) ? r.prefs : {}), currency: r.prefs?.currency ?? 'INR' }, d.prefs),
    shop: cleanShop(r.shop),
    days: cleanDays(r.days),
    weights: Object.fromEntries(Object.entries(isObj(r.weights) ? r.weights : {}).flatMap(([k, kg]) => (isDate(k) && num(kg, 1) != null ? [[k, num(kg, 1)!]] : []))),
    tape: cleanTapes(r.tape),
    myFoods: cleanFoods(r.myFoods),
    recent: cleanFoods(r.recent),
    lifts,
    prep: Object.fromEntries(Object.entries(isObj(r.prep) ? r.prep : {}).filter(([k, ticks]) => canName(k) && isObj(ticks))) as State['prep'],
    used: cleanUsed(r.used),
    active,
    prog,
    mealplan: cleanMealPlan(r.mealplan),
    favs: cleanFavs(r.favs),
    hc: cleanHc(r.hc),
    wiped: text(r.wiped) || undefined,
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
/**
 * Days written to since the numbers were last looked through (src/datacheck.ts), so that a look after a save reads
 * only those. Every place that writes to a day adds it here.
 */
export const touched = new Set<string>();

const REV = 'stateRev';
const LS_FALLBACK = 'cutto90.fallback';
let rev = 0;
/** The number this window last read or wrote in the database. A higher one there is another window's save. */
let seen = 0;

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

/** Empties the app's IndexedDB store but for the saved data itself and the keys given; one that ends in / stands for all that begin with it. */
export const kvClear = (keep: string[] = []): Promise<void> =>
  withStore('readwrite', (kv) => {
    const q = kv.getAllKeys();
    q.onsuccess = () => q.result.forEach((k) => [KEY, REV, ...keep].includes(String(k)) || keep.some((x) => x.endsWith('/') && String(k).startsWith(x)) || kv.delete(k));
    return () => undefined;
  });

type Copy = { v: unknown; rev: number };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** What `p` comes to, or a StoreError when that takes longer than `ms`: a database that never answers must not hold up the app. */
export const within = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    p,
    wait(ms).then((): never => {
      throw new StoreError('The database did not answer');
    }),
  ]);

/** No database here, or the browser's settings block it: localStorage is the only store there is, and that is no fault. */
const noDb = (e: unknown) => typeof indexedDB === 'undefined' || !indexedDB || /^(SecurityError|NotSupportedError)$/.test((e as Error | null)?.name ?? '');
/** Why the database last failed to be read, for an error report. */
let why: unknown;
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
    why = e;
    return noDb(e) ? 'none' : 'failed';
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
  if (typeof db === 'object') rev = Math.max(rev, (seen = db.rev));
  if (fallback && fallback.rev > (inDb?.rev ?? 0)) {
    rev = Math.max(rev, fallback.rev);
    return migrate(fallback.v);
  }
  if (inDb) return migrate(inDb.v);
  if (db === 'stuck') throw new StoreError('The database did not answer');
  if (db === 'failed') throw Object.assign(new StoreError('The database could not be read'), { cause: why });
  return migrate(old);
}

/**
 * Saves the state. Resolves false only when neither IndexedDB nor localStorage could store it. A database that has not
 * answered within `timeout` counts as one that could not; should it still finish later, both copies are the same.
 * 'newer', with nothing written: another window of the website has saved since this one last read the data.
 */
export async function writeState(s: State, json = JSON.stringify(s), timeout = 8000): Promise<boolean | 'newer'> {
  const n = ++rev,
    before = seen,
    v = JSON.parse(json) as State;
  let newer = false;
  try {
    const write = withStore('readwrite', (kv) => {
      const at = kv.get(REV);
      at.onsuccess = () => {
        newer = (Number(at.result) || 0) > seen;
        if (newer) return;
        seen = n;
        kv.put(v, KEY);
        kv.put(n, REV);
      };
      return () => undefined;
    });
    await within(write, timeout);
    if (newer) return 'newer';
    // The database holds the newest data again, so no other copy is needed.
    try {
      localStorage.removeItem(LS_FALLBACK);
      localStorage.removeItem(LS_KEY);
    } catch {
      /* no localStorage */
    }
    return true;
  } catch (e) {
    if (seen === n) seen = before; // it was refused after all
    why = e;
  }
  const spare = () => localStorage.setItem(LS_FALLBACK, `{"rev":${n},"v":${json}}`);
  try {
    try {
      spare();
    } catch {
      // The person's data goes before the error reports that wait for a connection.
      localStorage.removeItem(WAITING);
      spare();
    }
    localStorage.removeItem(LS_KEY); // where the first versions kept it: older than this, and still there after "Delete all my data"
    if (!noDb(why)) noteFault('save-spare', why);
    return true;
  } catch {
    noteFault('save-lost', why);
    return false; // storage unavailable: data lives for this session only
  }
}

/** Whether something else, another tab of the website, has saved since this page last read or wrote the data. */
export async function savedElsewhere(): Promise<boolean> {
  try {
    return (Number(await kvGet(REV)) || 0) > seen;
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
