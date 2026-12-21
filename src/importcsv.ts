// Importing history from other apps' CSV exports: workouts from Strong and Hevy, daily nutrition by meal from
// MyFitnessPal. Pure functions: readImport() reads a file into sessions and entries, applyImport() adds the new
// ones to a state. Every imported item has an id made from its date and name, so importing the same file twice
// adds nothing the second time.
import type { Entry, Session, SetRow, Slot, State } from './state';
import type { Prescription } from './data/workouts';
import { EX } from './data/workouts';
import { I, NKEYS, type NVec } from './nutrients';
import { customKey } from './session';
import { logTime } from './logic';
import { shortId } from './util';

/** Rows of a CSV file. Quotes, doubled quotes and commas inside quotes are handled; ";" files work too. */
export function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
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

// ---------- exercise names ----------
/** Common names in Strong and Hevy for the exercises this app knows. */
const ALIAS: Record<string, string> = {
  'bench press (barbell)': 'bench',
  'bench press': 'bench',
  'incline bench press (barbell)': 'incline',
  'squat (barbell)': 'squat',
  'back squat (barbell)': 'squat',
  'full squat': 'squat',
  'deadlift (barbell)': 'deadlift',
  deadlift: 'deadlift',
  'romanian deadlift (barbell)': 'rdl',
  'bent over row (barbell)': 'row',
  'lat pulldown (cable)': 'pulldown',
  'lat pulldown': 'pulldown',
  'lateral raise (dumbbell)': 'lateral',
  'bicep curl (dumbbell)': 'curl',
  'triceps pushdown (cable - rope)': 'pushdown',
  'triceps rope pushdown': 'pushdown',
  'leg press': 'legpress',
  'leg press (machine)': 'legpress',
  'lying leg curl (machine)': 'legcurl',
  'standing calf raise (machine)': 'calf',
  'hip thrust (barbell)': 'hipthrust',
  'shoulder press (dumbbell)': 'ohp',
  'seated shoulder press (dumbbell)': 'ohp',
};
const BY_NAME = Object.fromEntries(Object.entries(EX).map(([k, e]) => [e.n.toLowerCase(), k]));

/** This app's key for an exercise name from another app: a known exercise, or one of the person's own. */
export function exerciseKey(name: string): string | null {
  const n = name.trim().toLowerCase();
  return ALIAS[n] ?? BY_NAME[n] ?? customKey(name);
}

// ---------- dates and numbers ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
/** "2026-11-20 18:30:00", "2026-11-20" or "28 Nov 2026, 07:15" as 2026-11-20. */
export function isoDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/);
  if (m) {
    const mo = MONTHS.indexOf(m[2].toLowerCase());
    if (mo >= 0) return `${m[3]}-${pad(mo + 1)}-${pad(+m[1])}`;
  }
  return null;
}
const numOf = (s: string | undefined) => {
  const n = Number(String(s ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// ---------- reading a file ----------
export interface ImportResult {
  kind: 'Strong' | 'Hevy' | 'MyFitnessPal';
  sessions: Session[];
  entries: { date: string; e: Entry }[];
}

/** Reads an export from Strong, Hevy or MyFitnessPal. Null for a file it does not recognise. */
export function readImport(text: string): ImportResult | null {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (rows.length < 2) return null;
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const col = (name: string | RegExp) => h.findIndex((x) => (typeof name === 'string' ? x === name : name.test(x)));
  const body = rows.slice(1);
  if (col('exercise name') >= 0 && col('set order') >= 0) {
    const w = col(/^weight/);
    const lb = w >= 0 && /lb/.test(h[w]);
    return { kind: 'Strong', entries: [], sessions: workouts(body, { date: col('date'), name: col('workout name'), ex: col('exercise name'), kg: w, reps: col('reps'), set: col('set order') }, lb ? 0.453592 : 1) };
  }
  if (col('exercise_title') >= 0 && col('start_time') >= 0) {
    const w = col(/^weight_(kg|lbs)$/);
    const lb = w >= 0 && h[w] === 'weight_lbs';
    return { kind: 'Hevy', entries: [], sessions: workouts(body, { date: col('start_time'), name: col('title'), ex: col('exercise_title'), kg: w, reps: col('reps'), type: col('set_type') }, lb ? 0.453592 : 1) };
  }
  if (col('meal') >= 0 && col('calories') >= 0 && col('date') >= 0) return { kind: 'MyFitnessPal', sessions: [], entries: meals(body, h) };
  return null;
}

interface WCols {
  date: number;
  name: number;
  ex: number;
  kg: number;
  reps: number;
  set?: number;
  type?: number;
}
function workouts(body: string[][], c: WCols, toKg: number): Session[] {
  const out = new Map<string, Session>();
  for (const r of body) {
    const date = isoDate(r[c.date] ?? '');
    const reps = numOf(r[c.reps]);
    // Strong puts rest timers in their own rows; Hevy marks warm-up sets. Neither is a working set.
    if (!date || reps == null || reps <= 0) continue;
    if (c.set != null && c.set >= 0 && !/^\d+$/.test((r[c.set] ?? '').trim())) continue;
    if (c.type != null && c.type >= 0 && /warm/i.test(r[c.type] ?? '')) continue;
    const key = exerciseKey(r[c.ex] ?? '');
    if (!key) continue;
    const name = (r[c.name] ?? '').trim().slice(0, 40) || 'Imported workout';
    const id = shortId(`imp-${date}-${slug(name)}-${slug(r[c.date] ?? '')}`);
    let s = out.get(id);
    if (!s) {
      s = { id, day: 'import', date, ex: {}, name, plan: [], t0: new Date(`${date}T12:00:00`).getTime(), t1: new Date(`${date}T13:00:00`).getTime(), done: 1 };
      out.set(id, s);
    }
    const kg = numOf(r[c.kg]);
    const row: SetRow = { kg: kg != null && kg > 0 ? Math.round(kg * toKg * 10) / 10 : '', r: Math.round(reps), ok: 1 };
    if (!s.ex[key]) {
      s.ex[key] = [];
      s.plan!.push([key, 0, '8-12', 90] as Prescription);
    }
    s.ex[key].push(row);
  }
  for (const s of out.values()) for (const p of s.plan!) p[1] = s.ex[p[0]].length;
  return [...out.values()];
}

const SLOTS: [RegExp, Slot][] = [
  [/breakfast/i, 'b'],
  [/lunch/i, 'l'],
  [/dinner/i, 'd'],
];
function meals(body: string[][], h: string[]): { date: string; e: Entry }[] {
  const at = (r: string[], re: RegExp) => {
    const i = h.findIndex((x) => re.test(x));
    return i >= 0 ? numOf(r[i]) : null;
  };
  const out: { date: string; e: Entry }[] = [];
  for (const r of body) {
    const date = isoDate(r[h.indexOf('date')] ?? '');
    const meal = (r[h.indexOf('meal')] ?? '').trim();
    const kcal = at(r, /^calories/);
    if (!date || !meal || kcal == null || kcal <= 0) continue;
    const slot = SLOTS.find(([re]) => re.test(meal))?.[1] ?? 's';
    const v: NVec = NKEYS.map(() => null);
    v[I.kcal] = Math.round(kcal);
    v[I.protein] = at(r, /^protein/);
    v[I.carbs] = at(r, /^carbohydrates/);
    v[I.fat] = at(r, /^fat/);
    v[I.satfat] = at(r, /^saturated fat/);
    v[I.sugar] = at(r, /^sugar/);
    v[I.fibre] = at(r, /^fib(er|re)/);
    v[I.sodium] = at(r, /^sodium/);
    const name = `${meal.slice(0, 30)} from MyFitnessPal`;
    out.push({ date, e: { id: `mfp-${date}-${slug(meal)}`, slot, name, fid: null, g: null, v, t: logTime(date, slot, 0) } });
  }
  return out;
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
  for (const { date, e } of r.entries) {
    const day = (s.days[date] ??= { e: [] });
    if (day.e.some((x) => x.id === e.id)) skipped++;
    else {
      day.e.push(e);
      added++;
    }
  }
  return { added, skipped };
}
