// Importing history from other apps' CSV exports: workouts from Strong and Hevy, daily nutrition by meal from
// MyFitnessPal. Pure functions: readImport() reads a file into sessions and entries, applyImport() adds the new
// ones to a state. Every imported item has an id made from its date and name, so importing the same file twice
// adds nothing the second time.
import { touched, type Entry, type Session, type SetRow, type Slot, type State } from './state';
import type { Prescription } from './data/workouts';
import { exerciseKey } from './exercises';
import { I, NKEYS, macroIssue, type NVec } from './nutrients';
import { logTime, oldDays } from './logic';
import { cut, hash, iso, num, parseDate, shortId } from './util';

/** What stands between the cells: a comma, or a semicolon where the comma is the decimal mark. */
const separator = (text: string) => {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  return (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
};
/** Rows of a CSV file. Quotes, doubled quotes and commas inside quotes are handled; ";" files work too. */
export function parseCsv(text: string): string[][] {
  const sep = separator(text);
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

// ---------- dates and numbers ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** A date in figures, 5/11/2026 or 5-11-26: which way round it is depends on the country. */
const FIGURES = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/;

/**
 * The day in a cell, and the moment when it has a time too: "2026-11-20 18:30:00", "28 Nov 2026, 07:15",
 * "Nov 28, 2026, 7:15 AM" or "28/11/2026 18:30" as Excel writes it. A date in figures is day first, as in India,
 * unless `us` says month first. Null for anything that is no real date.
 */
export function readWhen(cell: string, us = false): { date: string; at: number | null } | null {
  const t = cell.trim();
  let y = 0,
    mo = 0,
    d = 0,
    m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{1,2}) ([a-z]{3})[a-z]*\.?,? (\d{4})/i.exec(t))) [y, mo, d] = [+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]];
  else if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i.exec(t))) [y, mo, d] = [+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]];
  else if ((m = FIGURES.exec(t))) [y, mo, d] = [+m[3] + (m[3].length === 2 ? 2000 : 0), +m[us ? 1 : 2], +m[us ? 2 : 1]];
  if (!m) return null;
  const c = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([ap])\.?m)?/i.exec(t.slice(m[0].length));
  const h = c ? (c[4] ? (+c[1] % 12) + (/p/i.test(c[4]) ? 12 : 0) : +c[1]) : 0;
  const at = new Date(y, mo - 1, d, h, c ? +c[2] : 0, c?.[3] ? +c[3] : 0);
  if (y < 1990 || at.getFullYear() !== y || at.getMonth() !== mo - 1 || at.getDate() !== d) return null;
  return { date: iso(at), at: c ? at.getTime() : null };
}
/** Whether a file writes dates month first: one of them can be read no other way (11/20/2026). */
const monthFirst = (cells: string[]) => cells.some((x) => +(FIGURES.exec(x.trim())?.[2] ?? 0) > 12);

/** "1h 5m", "35m" or "45s" in minutes, or a plain number when the column is in seconds. Null when it does not say. */
function minutes(cell: string, seconds: boolean): number | null {
  const part = (u: string) => +(new RegExp(`(\\d+)\\s*${u}`, 'i').exec(cell)?.[1] ?? 0);
  const min = part('h') * 60 + part('m') + part('s') / 60 || (seconds ? (num(cell) ?? 0) / 60 : 0);
  return min > 0 ? min : null;
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// ---------- reading a file ----------
export type Unit = 'kg' | 'lb';
export interface ImportResult {
  kind: 'Strong' | 'Hevy' | 'MyFitnessPal';
  sessions: Session[];
  entries: { date: string; e: Entry }[];
  /**
   * Set when the file has weights but does not say in which unit (Strong leaves it out): the heaviest one, to ask the
   * person about. Read the file again with their answer.
   */
  ask?: { weight: number; name: string };
}

/** Reads an export from Strong, Hevy or MyFitnessPal. Null for a file it does not recognise. */
export function readImport(text: string, unit?: Unit): ImportResult | null {
  const plain = text.replace(/^\uFEFF/, '');
  const rows = parseCsv(plain);
  if (rows.length < 2) return null;
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const col = (name: string | RegExp) => h.findIndex((x) => (typeof name === 'string' ? x === name : name.test(x)));
  const body = rows.slice(1);
  // Between semicolons a comma is always a decimal one: that is why the file does not use commas.
  const n: Num = separator(plain) === ';' ? (s) => num(String(s ?? '').trim().replace(/^(-?\d+),(\d+)$/, '$1.$2')) : num;
  if (col('exercise name') >= 0 && col('set order') >= 0) {
    const kg = col(/^weight(?! unit)/),
      len = col(/duration/);
    return { kind: 'Strong', entries: [], ...workouts(body, { date: col('date'), name: col('workout name'), ex: col('exercise name'), kg, unit: col('weight unit'), reps: col('reps'), secs: col('seconds'), km: col(/^distance(?! unit)/), type: col('set order'), len }, n, headerUnit(h[kg]) ?? unit, /sec/.test(h[len] ?? '')) };
  }
  if (col('exercise_title') >= 0 && col('start_time') >= 0) {
    const kg = col(/^weight_(kg|lbs?)$/);
    return { kind: 'Hevy', entries: [], ...workouts(body, { date: col('start_time'), end: col('end_time'), name: col('title'), ex: col('exercise_title'), kg, reps: col('reps'), secs: col('duration_seconds'), km: col(/^distance/), type: col('set_type') }, n, headerUnit(h[kg]) ?? unit) };
  }
  if (col('meal') >= 0 && col('calories') >= 0 && col('date') >= 0) return { kind: 'MyFitnessPal', sessions: [], entries: meals(body, h, n) };
  return null;
}

type Num = (s: string | undefined) => number | null;
/** The unit a word names: "weight (kg)", "weight_lbs", "lbs". */
const headerUnit = (s = ''): Unit | undefined => (/lb|pound/i.test(s) ? 'lb' : /kg|kilo/i.test(s) ? 'kg' : undefined);

/** Where a file keeps each thing; -1 or missing when it has no such column. */
interface WCols {
  date: number;
  end?: number;
  len?: number;
  name: number;
  ex: number;
  kg: number;
  unit?: number;
  reps: number;
  secs: number;
  km: number;
  type: number;
}
/** Nobody holds a plank for ten minutes: that long, or with a distance, it was a run or a ride. */
const CARDIO_SEC = 600;

function workouts(body: string[][], c: WCols, n: Num, fileUnit: Unit | undefined, lenInSec = false): Pick<ImportResult, 'sessions' | 'ask'> {
  const out = new Map<string, Session>();
  const cardio = new Map<Session, number>();
  const holds = new Map<Session, Map<string, SetRow[]>>();
  const at = (r: string[], i: number | undefined) => (i == null || i < 0 ? '' : (r[i] ?? ''));
  const us = monthFirst(body.map((r) => at(r, c.date)));
  let ask: ImportResult['ask'];
  for (const r of body) {
    // Not working sets: warm-ups (W in Strong), cool-downs, and Strong's rows for rests and notes. A set taken to
    // failure (F) and a drop set (D) are.
    if (/^(w|cool|rest|note)/i.test(at(r, c.type).trim())) continue;
    const when = readWhen(at(r, c.date), us),
      key = exerciseKey(at(r, c.ex)),
      reps = Math.round(n(at(r, c.reps)) ?? 0),
      secs = Math.round(n(at(r, c.secs)) ?? 0);
    if (!when || !key || (reps <= 0 && secs <= 0)) continue;
    const named = at(r, c.name).trim();
    const id = shortId(`imp-${when.date}-${slug(named.slice(0, 40) || 'Imported workout')}-${slug(at(r, c.date))}`);
    let s = out.get(id);
    if (!s) {
      const t0 = when.at ?? parseDate(when.date).getTime();
      const end = readWhen(at(r, c.end), us)?.at ?? null,
        len = minutes(at(r, c.len), lenInSec);
      s = { id, day: 'import', date: when.date, ex: {}, name: [...named].slice(0, 40).join('').trim() || 'Imported workout', plan: [], t0, done: 1 };
      // How long it took only when the file says so.
      if (when.at != null && (end != null || len != null)) s.t1 = end != null && end >= t0 ? end : t0 + (len ?? 0) * 60000;
      if (s.t1 === t0) delete s.t1;
      out.set(id, s);
    }
    if (reps <= 0 && (secs >= CARDIO_SEC || (n(at(r, c.km)) ?? 0) > 0)) {
      cardio.set(s, (cardio.get(s) ?? 0) + secs);
      continue;
    }
    const weight = Math.max(0, n(at(r, c.kg)) ?? 0),
      unit = headerUnit(at(r, c.unit)) ?? fileUnit;
    if (weight && !unit && weight > (ask?.weight ?? 0)) ask = { weight, name: at(r, c.ex).trim() };
    const row: SetRow = { kg: !weight ? '' : unit === 'lb' ? Math.round(weight * 4.53592) / 10 : Math.round(weight * 100) / 100, r: reps > 0 ? reps : secs, ok: 1 };
    // A hold counts in seconds, so it stands apart until it is clear the exercise has no sets with reps.
    if (reps <= 0) {
      const h = holds.get(s) ?? new Map<string, SetRow[]>();
      holds.set(s, h.set(key, [...(h.get(key) ?? []), row]));
    } else (s.ex[key] ??= []).push(row);
  }
  for (const s of out.values()) {
    const timed = new Set<string>();
    for (const [k, rows] of holds.get(s) ?? []) {
      if (s.ex[k]) continue;
      s.ex[k] = rows;
      timed.add(k);
    }
    s.plan = Object.entries(s.ex).map(([k, rows]): Prescription => {
      const r = rows.map((x) => +x.r),
        lo = Math.min(...r),
        hi = Math.max(...r);
      return [k, rows.length, `${lo === hi ? lo : `${lo}-${hi}`}${timed.has(k) ? ' s' : ''}`, 90];
    });
    // Only a run or a ride: an activity with its minutes, not an empty gym workout.
    if (!s.plan.length) {
      delete s.plan;
      s.day = 'other';
      s.min = Math.min(600, Math.max(1, Math.round((cardio.get(s) ?? 0) / 60)));
    }
  }
  return { sessions: [...out.values()], ...(ask && { ask }) };
}

const SLOTS: [RegExp, Slot][] = [
  [/breakfast/i, 'b'],
  [/lunch/i, 'l'],
  [/dinner/i, 'd'],
];
/** What a meal's name gives its id. In another alphabet nothing of the name is left, so a code of the whole name says which it is. */
const mealId = (meal: string) => {
  const s = slug(meal);
  return s && (/[a-z]/.test(s) || !/\p{L}/u.test(meal)) ? s : `${s}-${hash(meal)}`;
};

function meals(body: string[][], h: string[], n: Num): { date: string; e: Entry }[] {
  // An empty cell is something the file does not know, never none of it.
  const at = (r: string[], re: RegExp) => {
    const i = h.findIndex((x) => re.test(x));
    return i >= 0 ? n(r[i]) : null;
  };
  const out: { date: string; e: Entry }[] = [];
  const us = monthFirst(body.map((r) => r[h.indexOf('date')] ?? ''));
  for (const r of body) {
    const date = readWhen(r[h.indexOf('date')] ?? '', us)?.date;
    const meal = (r[h.indexOf('meal')] ?? '').trim();
    const kcal = at(r, /^calories/);
    if (!date || !meal || kcal == null || kcal <= 0) continue;
    const slot = SLOTS.find(([re]) => re.test(meal))?.[1] ?? 's';
    const v: NVec = NKEYS.map(() => null);
    v[I.kcal] = Math.round(kcal);
    v[I.protein] = at(r, /^protein/);
    v[I.carbs] = at(r, /^carbohydrates/);
    v[I.fat] = at(r, /^fat/);
    if (macroIssue(v)) v[I.protein] = v[I.carbs] = v[I.fat] = null; // a damaged number says nothing about the meal
    v[I.satfat] = at(r, /^saturated fat/);
    v[I.sugar] = at(r, /^sugar/);
    v[I.fibre] = at(r, /^fib(er|re)/);
    v[I.sodium] = at(r, /^sodium/);
    const name = `${cut(meal, 30)} from MyFitnessPal`;
    out.push({ date, e: { id: `mfp-${date}-${mealId(meal)}`, slot, name, fid: null, g: null, v, t: logTime(date, slot, 0) } });
  }
  return out;
}

/** A file without the meals that are too old to keep, which would be gone at the next start (prune()), and how many those are. */
export function keepable(s: State, r: ImportResult, todayIso: string): { r: ImportResult; old: number } {
  const old = new Set(oldDays([...new Set([...Object.keys(s.days), ...r.entries.map((x) => x.date)])], todayIso));
  const entries = r.entries.filter((x) => !old.has(x.date));
  return { r: { ...r, entries }, old: r.entries.length - entries.length };
}

/** The ids of every food logged, on any day: a meal from the file may have been moved to another day since. */
const idsHere = (s: State) => new Set(Object.values(s.days).flatMap((d) => d.e.map((e) => e.id)));

/** The part of an import that is not here yet. Asked before applyImport(), it is what dropImport() takes away again. */
export function newIn(s: State, r: ImportResult): ImportResult {
  const ids = idsHere(s);
  return { ...r, sessions: r.sessions.filter((w) => !s.lifts[w.id]), entries: r.entries.filter(({ e }) => !ids.has(e.id)) };
}

/** Takes an import back out: the workouts and meals it added, and the days it made if nothing else is on them. */
export function dropImport(s: State, r: ImportResult) {
  for (const w of r.sessions) delete s.lifts[w.id];
  for (const { date, e } of r.entries) {
    const d = s.days[date];
    if (!d) continue;
    d.e = d.e.filter((x) => x.id !== e.id);
    touched.add(date);
    if (!d.e.length && Object.keys(d).length === 1) delete s.days[date];
  }
}

/** Adds what is new from an import. Workouts or meals already imported (same id) are skipped. */
export function applyImport(s: State, r: ImportResult): { added: number; skipped: number } {
  let added = 0,
    skipped = 0;
  for (const w of r.sessions) {
    if (s.lifts[w.id]) skipped++;
    else {
      s.lifts[w.id] = w;
      added++;
    }
  }
  const ids = idsHere(s);
  for (const { date, e } of r.entries) {
    if (ids.has(e.id)) skipped++;
    else {
      ids.add(e.id);
      (s.days[date] ??= { e: [] }).e.push(e);
      touched.add(date);
      added++;
    }
  }
  return { added, skipped };
}
