import { S } from '../app';
import { mealName } from '../dish';
import { entryName } from '../foods';
import { dayKcal, dayTotals, firstDay, peekDay, planDayFor } from '../logic';
import { val, type NKey } from '../nutrients';
import { SLOTS, type Entry, type Slot } from '../state';
import { DAYN, DAYS, MON, addDays, clamp, dowOf, fmt, grams, nice, parseDate, today } from '../util';
import { dial, tube } from './things';

// Today's building blocks that need no page, kept apart from the view so tests can run them.

/**
 * How much of a logged food was eaten, as "60 g" (a plan meal: everything in it), or nothing for a quick add
 * with no amount. Shown on every food on Today and in the food log, so nobody has to open a food to check it.
 */
export const amountText = (e: Pick<Entry, 'g'>) => (e.g != null && e.g >= 0.05 ? grams(e.g) : '');

const MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Up to this width the longest dates have no room beside "6 of 7 days logged" in the header ("Wednesday, 23 September"). */
const NARROW = 480;
/** And up to this width not even "Mon, 20 September" does, which is most phones: they say "Mon, 20 Sep". */
const NARROWEST = 430;
/**
 * The date under Today's title: "Tuesday, 22 December". On a phone the weekday is short, on every day alike: one day in four
 * broke in two there and moved the whole screen down a line. On all but the widest the month is short too.
 */
export function headDate(d: string, width: number): string {
  const dt = parseDate(d);
  return `${(width > NARROW ? DAYN : DAYS)[dowOf(d)]}, ${dt.getDate()}\u00a0${(width > NARROWEST ? MON_LONG : MON)[dt.getMonth()]}`;
}

/**
 * A day once something of `kcal` calories is in it: how full its tube is then, how much of that was eaten before, and what that leaves. Over the target the
 * tube is full and `mark` is the part of it where the target was.
 */
export function dayAfter(kcal: number, d: string) {
  const when = d === today() ? 'today' : 'that day',
    T = S.targets.kcal || 1,
    before = val(dayTotals(d), 'kcal'),
    left = T - dayKcal(d, kcal),
    over = left < 0,
    all = before + kcal,
    whole = over ? all : T;
  return { over, part: over ? 1 : all / T, was: before / whole, mark: over ? T / all : 0, text: over ? `Puts ${when} ${fmt(-left)} calories over target` : `Leaves ${fmt(left)} calories for ${when}` };
}

/** "Good morning" before noon, "Good afternoon" until 5 pm, then "Good evening". */
export const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** Ring offset for a circle of circumference `c` filled to `x / of`, clamped to empty and full. */
export const ringOff = (c: number, x: number, of: number) => (c * (1 - clamp(of > 0 ? x / of : 0, 0, 1))).toFixed(2);

/** How wide each sign of a number is in the typeface of the big figures (src/fonts/text.woff2 at width 112), in ems. */
const WIDE: Record<string, number> = { '0': 0.693, '1': 0.415, '2': 0.603, '3': 0.633, '4': 0.678, '5': 0.642, '6': 0.667, '7': 0.599, '8': 0.644, '9': 0.667, ',': 0.225, '.': 0.218 };
/** How much closer than drawn the signs of a big number stand, in ems (letter-spacing). */
export const TIGHT = 0.04;
/**
 * How wide a number is in the big figures of the app, in ems, letter-spacing included. The calorie card and the welcome make
 * their number as large as this lets it be beside what stands next to it.
 */
export const numEms = (n: string) => +([...n].reduce((w, c) => w + (WIDE[c] ?? 0.7) - TIGHT, 0) + 0.04).toFixed(2);

/** Circumference of the ring of the daily targets (radius 46). */
export const CAL_C = +(2 * Math.PI * 46).toFixed(2);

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

// ---------- dashboard tiles ----------

/**
 * Whether a macro is past its target in a way worth a warning. Never for protein, which is a minimum: more than
 * the target is the aim. Carbs and fat go by the whole grams on screen, so "62 / 62 g" is not over.
 */
export const macroOver = (key: NKey, x: number, max: number) => key !== 'protein' && Math.round(x) > max;
/**
 * One of the three columns at the foot of a calorie card: a dial with the grams in it, its name, and the day's target. `id`: it fills from where it was.
 * `brief`: the target is only said to a screen reader, and the grams have their unit. An `x` that is no number is not known yet: a dash.
 */
export function macroCol(label: string, key: NKey, x: number, max: number, c: string, id = '', brief = false) {
  const ov = macroOver(key, x, max),
    hit = key === 'protein' && max > 0 && Math.round(x) >= max,
    col = ov ? 'var(--over)' : c;
  return `<span class="mc"><em>${label}${hit ? '<svg class="ptick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span class="sr"> target reached</span>' : ''}</em> ${dial(id, (x || 0) / (max || 1), col, `<b class="num${ov ? ' ov' : ''}">${Number.isNaN(x) ? '–' : `${Math.round(x)}${brief ? '<small>g</small>' : ''}`}</b>`)} <span class="${brief ? 'sr' : 'of num'}">of ${max}&nbsp;g</span></span>`;
}

/** The liquid of each of the three. */
const LIQUID: Partial<Record<NKey, string>> = { protein: 'pro', carbs: 'carb', fat: 'fat' };
/** One of the three under the calories on Today: its tube, its name, and the grams of the day's target. `id`: it fills from where it was. */
export function macroTube(label: string, key: NKey, x: number, max: number, id: string): string {
  const over = macroOver(key, x, max),
    hit = key === 'protein' && max > 0 && Math.round(x) >= max;
  return `<span class="mtr">${tube(id, x / (max || 1), LIQUID[key]!, { over, mark: over ? max / x : 0 })}<span class="mtrn">${label}${hit ? '<svg class="ptick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span class="sr"> target reached</span>' : ''}</span> <span class="mtra num"><b>${Math.round(x)}</b> <span>of ${fmt(max)}&nbsp;g</span></span></span> `;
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

export interface MealIdea {
  /** The day it was eaten, and the meal: one tap copies it to the day on screen (copyEntries() in src/logic.ts). */
  date: string;
  slot: Slot;
  /** Its foods, and what the meal is called: the name it was given, or its foods in one line. */
  names: string[];
  name: string;
  kcal: number;
  protein: number;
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
    out.push({ date, slot, names, name: mealName(es), kcal, protein });
  }
  // A meal that uses at least half of what is left comes before a light one: with 1,470 calories to go, 209 is no dinner.
  // Then the most protein for the calories; between equals, the most recent (the order they were found in).
  const fills = (m: MealIdea) => +(m.kcal >= budget.kcal / 2);
  return out
    .map((m, i) => ({ m, i }))
    .sort((a, b) => fills(b.m) - fills(a.m) || b.m.protein / b.m.kcal - a.m.protein / a.m.kcal || a.i - b.i)
    .slice(0, max)
    .map(({ m }) => m);
}
