import { S } from './app';
import { entryName } from './foods';
import { listNames } from './names';
import { ateOn, findEntry, totals } from './logic';
import { EDIT_DAYS_BACK } from './entryedit';
import { I, val, type NKey, type NVec, omega3mg } from './nutrients';
import { SLOT_NAME, type DayLog, type Entry, type Slot } from './state';
import { addDays, dayLabel, dayWord, fmt, num, today } from './util';

// The food log: every day with food on it, for looking back and fixing what was logged.

export interface LogDay {
  date: string;
  entries: Entry[];
  kcal: number;
  protein: number;
}

/** Days with food logged, newest first, each with its foods in the order they were eaten. */
export function logDays(limit = Infinity, days: Record<string, DayLog> = S.days): LogDay[] {
  return Object.keys(days)
    .filter((d) => days[d].e.length)
    .sort()
    .reverse()
    .slice(0, limit)
    .map((date) => {
      const entries = [...days[date].e].sort((a, b) => a.t - b.t);
      const t = totals(entries);
      return { date, entries, kcal: val(t, 'kcal'), protein: val(t, 'protein') };
    });
}

/** Average calories and protein over the days with food logged in the seven days ending yesterday. Today is still being eaten, so it is left out. */
export function weekSummary(todayIso: string, days: Record<string, DayLog> = S.days) {
  const to = addDays(todayIso, -1),
    from = addDays(to, -6);
  const week = logDays(Infinity, days).filter((d) => d.date >= from && d.date <= to && ateOn(days[d.date]));
  const n = week.length;
  const avg = (f: (d: LogDay) => number) => (n ? Math.round(week.reduce((a, d) => a + f(d), 0) / n) : 0);
  return { days: n, kcal: avg((d) => d.kcal), protein: avg((d) => d.protein) };
}

/** What has been added since the food sheet opened, for the "added so far" card. Foods deleted since are left out. */
export function addedSummary(ids: readonly string[]) {
  const es = ids.map((id) => findEntry(id)?.e).filter((e): e is Entry => !!e);
  const t = totals(es);
  return { n: es.length, kcal: Math.round(val(t, 'kcal')), protein: Math.round(val(t, 'protein')), names: listNames(es.map(entryName)) };
}

// ---------- choosing the day inside the log sheet ----------

/** Which of the day chips in the log sheet is on. */
export function dayChoice(date: string, todayIso: string): 'today' | 'yesterday' | 'other' {
  return date === todayIso ? 'today' : date === addDays(todayIso, -1) ? 'yesterday' : 'other';
}

/** The day a picked date means for logging: any day in the last year up to today. Anything else is refused. */
export function pickedDay(value: string, todayIso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value <= todayIso && value >= addDays(todayIso, -EDIT_DAYS_BACK) ? value : null;
}

/** The line that says which day a sheet is logging to: empty for today, else "For yesterday" or "For Mon 23 Nov". */
export function forDayLabel(date: string, todayIso: string): string {
  const c = dayChoice(date, todayIso);
  return c === 'today' ? '' : `For ${dayWord(date, todayIso)}`;
}

/** The amount typed for a food, in grams. Nothing (0) while the box is empty, not a number, or so little it reads as 0. */
export function typedGrams(text: string): number {
  const g = num(text);
  return g != null && g >= 0.05 ? g : 0;
}
/** The most of one food that is taken as meant: 5 kg. A bigger number is a slip of the finger. */
export const MOST_GRAMS = 5000;
/** The same for the calories of one food typed by hand. */
export const MOST_KCAL = 10000;
/** What is wrong with an amount, or '' when it can be logged. `of` names the food where it is one of several. */
export const gramsIssue = (g: number | null, of = ''): string => (!(g && g > 0) ? 'Enter an amount' : g > MOST_GRAMS ? `That is more than 5 kg${of && ` of ${of}`}. Check the amount.` : '');
/** What is wrong with calories typed by hand, or ''. */
export const kcalIssue = (x: number | null, of = ''): string => (x == null || x < 0 ? 'Enter the calories' : x > MOST_KCAL ? `That is more than 10,000 calories${of && ` of ${of}`}. Check the number.` : '');

/** Where a food went, for the message after logging: "lunch", "yesterday's lunch" or "lunch on Mon 23 Nov". */
export function whereLabel(slot: Slot, date: string, todayIso: string): string {
  const meal = SLOT_NAME[slot].toLowerCase();
  const c = dayChoice(date, todayIso);
  return c === 'today' ? meal : c === 'yesterday' ? `yesterday’s ${meal}` : `${meal} on ${dayLabel(date, todayIso)}`;
}

/**
 * Where a logged food or meal was moved to, for the message after: as whereLabel(), but "today's lunch" when it came
 * from another day, because the meal alone would read as the meal it was already in.
 */
export function movedLabel(slot: Slot, date: string, from: string, todayIso: string): string {
  return date !== from && date === todayIso ? `today’s ${SLOT_NAME[slot].toLowerCase()}` : whereLabel(slot, date, todayIso);
}

/** A number with its unit, and what it is: `['24 g', 'protein']`. Told apart so a line can put the numbers forward. */
export type Fact = [string, string];
/** Facts as one line of plain words, "24 g protein, 41 g carbs, 19 g fat": never "24 P", no coloured tags, no "fat" alone on a line. */
export const factLine = (facts: Fact[]) => facts.map(([n, w]) => `<b>${n.replace(' ', '&nbsp;')}</b>&nbsp;${w}`).join(', ');

export const macroFacts = (v: NVec): Fact[] => (['protein', 'carbs', 'fat'] as const).map((k) => [`${fmt(val(v, k))} g`, k]);

/** Fibre, sugar, saturated fat and sodium of one food. One the food has no data for is left out: a 0 would say there is none. */
export function nutrientFacts(v: NVec): Fact[] {
  const g = (x: number) => (x < 10 ? String(Math.round(x * 10) / 10) : fmt(Math.round(x)));
  const all: [NKey, string][] = [['fibre', 'fibre'], ['sugar', 'sugar'], ['satfat', 'saturated fat'], ['sodium', 'sodium']];
  return all.flatMap(([k, w]): Fact[] => (v[I[k]] == null ? [] : [[k === 'sodium' ? `${fmt(Math.round(v[I[k]]!))} mg` : `${g(v[I[k]]!)} g`, w]]));
}

// ---------- a nutrient over time, for the chart on the detail pages ----------

export interface SeriesPt {
  d: string; // the day, or the first day of the week for the three-month view
  v: number | null; // the day's total (or the week's daily average); null when there is nothing to show
  /** Food was logged, but none of it has data for the nutrient. */
  blank?: true;
}

/** How much of a nutrient a food has, or null where nobody knows. */
export const knownAmount = (v: NVec, key: NKey | 'omega3'): number | null => (key === 'omega3' ? (v[I.epa] == null && v[I.dha] == null ? null : omega3mg(v)) : v[I[key]]);
/**
 * One nutrient over the last week (7 points), month (30 points) or three months (13 weeks, each the average of
 * its days with food), ending on `end`. A day with no food, or whose foods have no data for the nutrient (`blank`), is
 * a gap, never a zero. `avg` is the daily average over the `known` days that have a value, `logged` how many days have
 * food. Today is still being eaten, so while `end` is `todayIso` it is drawn as a day but left out of everything else:
 * the average is of the 7, 30 or 90 whole days before it, as in the food log, on Progress and in the check-in.
 */
export function nutrientSeries(key: NKey | 'omega3', range: 7 | 30 | 90, end: string, days: Record<string, DayLog> = S.days, todayIso: string = today()): { pts: SeriesPt[]; avg: number | null; logged: number; known: number; total: number } {
  const value = (d: string): number | null => {
    const es = days[d]?.e ?? [];
    if (!ateOn(days[d])) return null;
    let total = 0,
      known = false;
    for (const e of es) {
      const x = knownAmount(e.v, key);
      if (x != null) {
        total += x;
        known = true;
      }
    }
    return known ? total : null;
  };
  const n = range === 90 ? 91 : range,
    before = end === todayIso && n === range ? 1 : 0; // the whole day that is averaged in place of today
  const all = Array.from({ length: n + before }, (_, i): SeriesPt => {
    const d = addDays(end, i - n - before + 1),
      v = value(d);
    return v == null && ateOn(days[d]) ? { d, v, blank: true } : { d, v };
  });
  const daily = all.slice(before),
    done = all.filter((p) => p.d !== todayIso);
  const have = done.filter((p) => p.v != null);
  // Whole numbers, but a day's vitamin B12 is 2.2 µg: what is small keeps two places.
  const whole = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 100) / 100),
    mean = (ps: SeriesPt[]) => (ps.length ? whole(ps.reduce((a, p) => a + p.v!, 0) / ps.length) : null);
  const pts =
    range === 90
      ? Array.from({ length: 13 }, (_, w): SeriesPt => {
          const week = daily.slice(w * 7, w * 7 + 7),
            ate = week.filter((p) => p.d !== todayIso && (p.v != null || p.blank)),
            v = mean(ate.filter((p) => p.v != null));
          return v == null && ate.length ? { d: week[0].d, v, blank: true } : { d: week[0].d, v };
        })
      : daily;
  return { pts, avg: mean(have), logged: done.filter((p) => p.v != null || p.blank).length, known: have.length, total: done.length };
}
