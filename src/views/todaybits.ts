import { S } from '../app';
import { mealName } from '../dish';
import { entryName } from '../foods';
import { dayTotals, firstDay, inProgress, isGymSession, nextDay, peekDay, planDayFor, sessions, totals } from '../logic';
import { META, hasGap, microAmount, microTargets, shownAmount, val, type NKey, type NVec } from '../nutrients';
import { tookMinutes } from '../session';
import { SLOTS, workoutDays, type Entry, type Session, type Slot } from '../state';
import { DAYN, DAYS, MON, addDays, clamp, dowOf, fmt, grams, nice, parseDate } from '../util';

// Today's building blocks that need no page, kept apart from the view so tests can run them.

/**
 * How much of a logged food was eaten, as "60 g" (a plan meal: everything in it), or nothing for a quick add
 * with no amount. Shown on every food on Today and in the food log, so nobody has to open a food to check it.
 */
export const amountText = (e: Pick<Entry, 'g'>) => (e.g != null && e.g >= 0.05 ? grams(e.g) : '');

const MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Up to this width the longest dates have no room beside "6 of 7 days logged" in the header ("Wednesday, 23 September"). */
const NARROW = 480;
/** And up to this width not even "Wed, 23 September" fits: a phone with Android's display size made larger is 320 px wide. */
const NARROWEST = 355;
/**
 * The date under Today's title: "Tuesday, 22 December". On a narrow phone the weekday is short, on every day alike: one day
 * in four broke in two there and moved the whole screen down a line. On the narrowest the month is short too.
 */
export function headDate(d: string, width: number): string {
  const dt = parseDate(d);
  return `${(width > NARROW ? DAYN : DAYS)[dowOf(d)]}, ${dt.getDate()}\u00a0${(width > NARROWEST ? MON_LONG : MON)[dt.getMonth()]}`;
}

/** "Good morning" before noon, "Good afternoon" until 5 pm, then "Good evening". */
export const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** Ring offset for a circle of circumference `c` filled to `x / of`, clamped to empty and full. */
export const ringOff = (c: number, x: number, of: number) => (c * (1 - clamp(of > 0 ? x / of : 0, 0, 1))).toFixed(2);

/**
 * How wide a number is in the big figures of the app, in ems, letter-spacing included: a digit is at most .63 wide, a comma or
 * a point .22. The calorie card and the welcome make their number as large as this lets it be beside the ring.
 */
export const numEms = (n: string) => +[...n].reduce((w, c) => w + (c === ',' || c === '.' ? 0.22 : 0.63), 0).toFixed(2);

/** How wide each figure really is, in ems, measured in the font (Red Hat Display at 500), with letters .02 em closer. */
const FIG: Record<string, number> = { 0: 0.646, 1: 0.28, 4: 0.609, 9: 0.596, ',': 0.23, '.': 0.23, '–': 0.53 };
/** The width of a number as it is drawn, for a box that has its unit right behind the last figure: a 1 is half a 0. */
export const figEms = (n: string) => +[...n].reduce((w, c) => w + (FIG[c] ?? 0.58), 0).toFixed(3);

/** Circumference of the calorie card's ring (radius 46). */
export const CAL_C = +(2 * Math.PI * 46).toFixed(2);
/**
 * The calorie card's ring: an eaten arc from the top, and the rest of the circle as what is left. `turn` is how far round
 * the day is, in degrees, for the marker that stands there (`mark`: not before the first food, and not once the ring is
 * full). Over the target, the eaten arc closes the circle, and `more` is a second lap for what is over it: one tick of
 * the 48 at least. `light` is how strongly the card glows red: half at first, in full from a fifth over the target.
 */
export function calArcs(eaten: number, target: number) {
  const r = target > 0 ? clamp(eaten / target, 0, 1) : 0,
    e = r * CAL_C,
    l = (1 - r) * CAL_C,
    over = target > 0 && eaten > target,
    past = over ? eaten / target - 1 : 0;
  return {
    eaten: (CAL_C - e).toFixed(2),
    left: (l > 0 ? CAL_C - e - l : CAL_C).toFixed(2),
    over,
    turn: (r * 360).toFixed(1),
    mark: r > 0 && r < 1,
    more: (CAL_C * (1 - (over ? clamp(past, 1 / 48, 1) : 0))).toFixed(2),
    light: over ? String(+(0.5 + 0.5 * Math.min(1, past / 0.2)).toFixed(2)) : '0',
  };
}

export interface WeekDay {
  date: string;
  letter: string;
  day: number;
  kcal: number;
  protein: number;
  /** Any food at all, water with lemon too. */
  logged: boolean;
  isToday: boolean;
  /** A day before the person's first log, weigh-in or workout. */
  before: boolean;
}
/**
 * What a screen reader says for a day in the week strip. It starts with the date number shown on the button (the
 * weekday letter is hidden from it), so a voice user can say "tap 24".
 */
export function dayButtonLabel(w: WeekDay): string {
  if (w.before) return `${nice(w.date)}, before you started`;
  const missed = !w.isToday && !w.logged;
  return `${nice(w.date)}${w.isToday ? ', today' : ''}, ${missed ? 'nothing logged' : fmt(w.kcal) + ' calories'}`;
}
/** Seven days ending on `end` (today unless another day is being looked at), oldest first, with what was eaten on each. */
export function weekStrip(todayIso: string, end = todayIso): WeekDay[] {
  const first = firstDay(todayIso);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(end, i - 6);
    const t = dayTotals(d);
    return { date: d, letter: DAYS[planDayFor(d)][0], day: parseDate(d).getDate(), kcal: val(t, 'kcal'), protein: val(t, 'protein'), logged: !!peekDay(d)?.e.length, isToday: d === todayIso, before: d < first };
  });
}

/** The day Today shows: the one asked for, unless it is missing, malformed or in the future. */
export function clampDay(v: string | null, todayIso: string): string {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayIso ? v : todayIso;
}
/** Where the week strip ends for the day being looked at: today for the last week, else three days after that day. */
export function stripEnd(view: string, todayIso: string): string {
  if (view >= addDays(todayIso, -6)) return todayIso;
  const end = addDays(view, 3);
  return end > todayIso ? todayIso : end;
}

/** Plan meals still waiting today (not logged, not hidden), for the "Log both" nudge. */
export function pendingPlan(d: string): Slot[] {
  if (!S.prefs.plan) return [];
  const L = peekDay(d);
  return SLOTS.filter((s) => !L?.hide?.[s] && !(L?.e ?? []).some((e) => e.slot === s));
}

/** Brings back a plan meal hidden on a day. A day with nothing left hidden keeps no `hide` at all. */
export function unhidePlan(d: string, slot: Slot) {
  const L = peekDay(d);
  if (!L?.hide) return;
  delete L.hide[slot];
  if (!Object.keys(L.hide).length) delete L.hide;
}

const SMALL = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
/** The start of a sentence, for a spoken name: up to its first comma or full stop, at most `n` words, not ending on a small word. */
export function firstWords(s: string, n = 5): string {
  const w = s.split(/[,.](?:\s|$)/)[0].trim().split(/\s+/).slice(0, n);
  while (w.length > 1 && SMALL.has(w[w.length - 1].toLowerCase())) w.pop();
  return w.join(' ');
}

/** The meals the "Log both" card offers: only when exactly two are waiting. One alone already has its own Log it button. */
export function nudgeMeals(d: string): Slot[] {
  const pend = pendingPlan(d);
  return pend.length === 2 ? pend : [];
}

// ---------- training ----------

/** What Today's Training card is about. `next` is the key of the next session in the rotation. */
export type TrainToday = { kind: 'active'; s: Session } | { kind: 'done'; s: Session; next: string } | { kind: 'gym'; next: string } | { kind: 'rest'; next: string };
/**
 * What there is to say about training on the day `t`: a workout in progress, a workout or activity finished that
 * day, or else the next session on a gym day or a rest day. With several things finished, a gym workout comes
 * before a walk or a sport, and the latest before an earlier one.
 */
export function trainToday(t: string): TrainToday {
  const a = inProgress();
  if (a) return { kind: 'active', s: a };
  const done = sessions().filter((s) => s.done && s.date === t);
  const s = done.find(isGymSession) ?? done[0];
  const next = nextDay();
  if (s) return { kind: 'done', s, next };
  return { kind: workoutDays(S.prefs).includes(planDayFor(t)) ? 'gym' : 'rest', next };
}

/**
 * The line under "Done today": "52 min, 18 sets. Next time: Upper B" for a gym workout, "30 min. Next: Upper A" for a walk or a sport. Minutes that are not known, or of a workout left open for hours, are left out.
 * With no `next` (someone who walks has no plan) only what was done: "30 min".
 */
export function doneNote(s: Session, next?: string): string {
  const gym = isGymSession(s),
    sets = Object.values(s.ex).flat().filter((x) => x?.ok).length,
    min = gym ? tookMinutes(s) : typeof s.min === 'number' && s.min > 0 ? s.min : null,
    did = [min != null ? `${fmt(min)} min` : '', gym ? `${sets} set${sets === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
  return [did, next == null ? '' : `${gym ? 'Next time' : 'Next'}: ${next}`].filter(Boolean).join('. ');
}

// ---------- dashboard tiles ----------

/**
 * Whether a macro is past its target in a way worth a warning. Never for protein, which is a minimum: more than
 * the target is the aim. Carbs and fat go by the whole grams on screen, so "62 / 62 g" is not over.
 */
export const macroOver = (key: NKey, x: number, max: number) => key !== 'protein' && Math.round(x) > max;

export interface Ring {
  key: 'fibre' | 'satfat' | 'sodium' | 'vitamins';
  label: string;
  /** The name written out, for rows with room for it. */
  name: string;
  /** What sits inside the ring. */
  text: string;
  unit: string;
  /** How full the ring is, 0 to 1. */
  frac: number;
  /** Past a limit (saturated fat and sodium have one; fibre and vitamins are targets to reach). */
  over: boolean;
  /** Some foods had no data for this, so the real amount is likely higher. */
  gap: boolean;
  /** Vitamins only: how many are at target, out of how many with one. */
  on?: number;
  of?: number;
  /** The target to reach, or the limit to stay under (a count for vitamins). */
  target: number;
  /** A limit to stay under (saturated fat, sodium), not a target to reach. */
  limit: boolean;
}
/**
 * How a nutrient cell is coloured: met (a target reached), near (within 10% of a limit), over (past a limit), or
 * plain. The words beside the number say the same, so the colour never carries the meaning alone.
 */
export function ringState(r: Ring): 'met' | 'near' | 'over' | '' {
  if (r.limit) return r.over ? 'over' : r.frac >= 0.9 ? 'near' : '';
  return r.frac >= 1 ? 'met' : '';
}
/** The Nutrients tile: fibre against its target, saturated fat and sodium against their limits, and how many vitamins and minerals are at target. */
export function nutrientRings(tot: NVec, gaps: ReadonlySet<NKey> = new Set()): Ring[] {
  const p = S.profile;
  if (!p) return [];
  const list = microTargets(p, S.targets);
  const ring = (key: 'fibre' | 'satfat' | 'sodium', label: string, name: string, unit: string, limit: boolean): Ring => {
    const x = val(tot, key),
      t = list.find((m) => m.key === key)?.v ?? 0;
    // Met and past a limit go by the rounded numbers on screen, as the list does.
    const shown = t ? shownAmount(x, unit) / shownAmount(t, unit) : 0;
    return { key, label, name, text: fmt(x), unit, frac: clamp(shown, 0, 1), over: limit && shownAmount(x, unit) > shownAmount(t, unit), gap: hasGap(gaps, key), target: t, limit };
  };
  const mins = list.filter((m) => m.kind === 'min');
  // At target by the rounded numbers the list shows, so this count and the list's (microRows()) are the same.
  const on = mins.filter((m) => shownAmount(microAmount(tot, m.key), META[m.key].unit) >= shownAmount(m.v, META[m.key].unit)).length;
  return [
    ring('fibre', 'Fibre', 'Fibre', 'g', false),
    ring('satfat', 'Sat fat', 'Saturated fat', 'g', true),
    ring('sodium', 'Sodium', 'Sodium', 'mg', true),
    { key: 'vitamins', label: 'Vitamins', name: 'Vitamins and minerals', text: `${on}/${mins.length}`, unit: '', frac: mins.length ? on / mins.length : 0, over: false, gap: false, on, of: mins.length, target: mins.length, limit: false },
  ];
}

/** How near the goal has to be, in kg, to stand in the small weight line; or as near as the line itself is high. */
const GOAL_NEAR = 1.5;
/**
 * The last weigh-ins as a small line in a box of 100 by 36: the line, the area under it, where it ends and the height of
 * the goal, both in per cent of the box. The goal joins only when it is near: far off, it would either press the line
 * flat or stand at a height that is not true. Null with fewer than two weigh-ins.
 */
export function weightSpark(vals: number[], goal: number): { line: string; area: string; end: [number, number]; goal: number | null } | null {
  if (vals.length < 2) return null;
  const min = Math.min(...vals),
    max = Math.max(...vals),
    off = goal < min ? min - goal : goal > max ? goal - max : 0,
    near = off <= Math.max(GOAL_NEAR, max - min),
    lo = near ? Math.min(min, goal) : min,
    hi = near ? Math.max(max, goal) : max;
  const n1 = (x: number) => +x.toFixed(1),
    y = (v: number) => (hi > lo ? 4 + ((hi - v) / (hi - lo)) * 28 : 18);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${n1((i / (vals.length - 1)) * 100)} ${n1(y(v))}`).join('');
  return { line, area: `${line}L100 36L0 36Z`, end: [100, n1((y(vals[vals.length - 1]) / 36) * 100)], goal: near ? n1((y(goal) / 36) * 100) : null };
}

/** The most recent weigh-in on or before a day. */
export function latestWeight(d: string): { date: string; kg: number } | null {
  const date = Object.keys(S.weights)
    .filter((k) => k <= d && Number.isFinite(S.weights[k]))
    .sort()
    .pop();
  return date ? { date, kg: S.weights[date] } : null;
}


/**
 * What tapping a tab link does. Tapping the tab you are on scrolls to the top; on Today with another day shown it
 * also goes back to today. A tap on any other tab is a normal move (the hash changes) and needs nothing here.
 */
export function tabTapPlan(k: string, current: string, pickedDay: string, todayDate: string): { scroll: boolean; resetDay: boolean } {
  if (k !== current) return { scroll: false, resetDay: false };
  return { scroll: true, resetDay: k === 'today' && pickedDay !== todayDate };
}

// ---------- the next meal card ----------

/** The share of a day's calories each meal usually takes, to split what is left over the meals still to eat. */
export const SLOT_SHARE: Record<Slot, number> = { b: 0.25, l: 0.35, s: 0.1, d: 0.3 };

/**
 * What the next meal has to work with: its usual share of the calories and protein left today, among the meals
 * still to eat from it on (dinner alone gets all of it). Calories rounded to 10, never below zero.
 */
export function nextMealBudget(d: string, slot: Slot): { kcal: number; protein: number } {
  const T = S.targets,
    tot = dayTotals(d),
    logged = new Set((peekDay(d)?.e ?? []).map((e) => e.slot));
  const ahead = SLOTS.filter((s) => SLOTS.indexOf(s) >= SLOTS.indexOf(slot) && (s === slot || !logged.has(s)));
  const share = SLOT_SHARE[slot] / ahead.reduce((a, s) => a + SLOT_SHARE[s], 0);
  const kcal = Math.max(0, T.kcal - val(tot, 'kcal')),
    protein = Math.max(0, T.protein - val(tot, 'protein'));
  return { kcal: Math.round((kcal * share) / 10) * 10, protein: Math.round(protein * share) };
}

/**
 * The limits of the day `d` (saturated fat, sodium) that a meal would take it past, by the rounded numbers on screen. A day
 * that is past one already goes further past it only with a meal that brings a tenth of the limit or more: dal with a
 * spoon of oil is a good dinner then, not one more thing that is too much.
 */
export function pastLimits(d: string, v: NVec): NKey[] {
  if (!S.profile) return [];
  const tot = dayTotals(d),
    list = microTargets(S.profile, S.targets);
  return (['satfat', 'sodium'] as const).filter((k) => {
    const max = list.find((m) => m.key === k)?.v ?? Infinity,
      had = val(tot, k),
      adds = val(v, k),
      shown = (x: number) => shownAmount(x, META[k].unit);
    return shown(had + adds) > shown(max) && (shown(had) <= shown(max) || adds >= max / 10);
  });
}
/** Those limits in words: "your saturated fat limit", "your saturated fat and sodium limits". */
export const limitWords = (past: NKey[]) => `your ${past.map((k) => META[k].label.toLowerCase()).join(' and ')} limit${past.length > 1 ? 's' : ''}`;

export interface MealIdea {
  /** The day it was eaten, and the meal: one tap copies it to the day on screen (copyEntries() in src/logic.ts). */
  date: string;
  slot: Slot;
  /** Its foods, and what the meal is called: the name it was given, or its foods in one line. */
  names: string[];
  name: string;
  kcal: number;
  protein: number;
  /** The limits of the day it would go past (pastLimits()). */
  past: NKey[];
}

/**
 * Meals the person really ate in this slot in the last `days` days that fit the budget (calories at most a tenth
 * over), the most protein for their calories first, each meal once (the same foods on two days count as one), at
 * most `max`. Never the day on screen itself; `from` 2 leaves out what was eaten the day before too, on any day.
 */
export function mealIdeas(d: string, slot: Slot, budget: { kcal: number; protein?: number }, days = 28, max = 2, from = 1): MealIdea[] {
  const seen = new Set<string>();
  const out: MealIdea[] = [];
  for (let i = 1; i <= days; i++) {
    const date = addDays(d, -i);
    const es = (peekDay(date)?.e ?? []).filter((e) => e.slot === slot);
    if (!es.length) continue;
    const names = es.map(entryName);
    const key = [...names].sort().join('|').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (i < from) continue;
    const kcal = Math.round(es.reduce((a, e) => a + val(e.v, 'kcal'), 0)),
      protein = Math.round(es.reduce((a, e) => a + val(e.v, 'protein'), 0));
    if (kcal <= 0 || kcal > budget.kcal * 1.1) continue;
    out.push({ date, slot, names, name: mealName(es), kcal, protein, past: pastLimits(d, totals(es)) });
  }
  // A meal that uses at least half of what is left comes before a light one: with 1,470 calories to go, 209 is no dinner.
  // Then one that keeps the day within its limits, then the most protein for the calories; between equals, the most
  // recent (the order they were found in).
  const fills = (m: MealIdea) => +(m.kcal >= budget.kcal / 2);
  return out
    .map((m, i) => ({ m, i }))
    .sort((a, b) => fills(b.m) - fills(a.m) || a.m.past.length - b.m.past.length || b.m.protein / b.m.kcal - a.m.protein / a.m.kcal || a.i - b.i)
    .slice(0, max)
    .map(({ m }) => m);
}
