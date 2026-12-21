// Weekly check-in: how the last 7 full days went, and at most one suggestion for the calorie target.
// Suggestions are small (150 kcal), never go under the calorie floor, and wait two weeks after a change so
// the weight trend has time to respond.
import { kcalFloor, type Sex, type Targets } from './nutrients';
import { avg7, stalled, weeklyRate, type WEntry } from './trend';
import { addDays } from './util';

export const STEP = 150;
export const SETTLE_DAYS = 14;

export interface CheckInInput {
  /** Today. The week checked is the 7 days before it. */
  end: string;
  T: Targets;
  sex: Sex;
  /** What was logged on a day: energy, protein and the number of entries. */
  eaten: (d: string) => { kcal: number; protein: number; n: number };
  es: WEntry[];
  /** Dates of finished workouts and activities. A day with several counts once, as everywhere else. */
  workouts: string[];
  planned: number;
  /** When the check-in last changed the target. */
  adjusted?: string;
}

export type Advice =
  | { k: 'log' }
  | { k: 'over'; by: number }
  | { k: 'wait'; until: string }
  | { k: 'raise'; to: number }
  | { k: 'lower'; to: number }
  | { k: 'floor' }
  | { k: 'ok' };

export interface CheckIn {
  from: string;
  to: string;
  logged: number;
  avgKcal: number | null;
  proteinDays: number;
  workouts: number;
  planned: number;
  wNow: number | null;
  wChange: number | null;
  advice: Advice;
}

export function weekCheckIn(o: CheckInInput): CheckIn {
  const to = addDays(o.end, -1),
    from = addDays(o.end, -7);
  const days = Array.from({ length: 7 }, (_, i) => o.eaten(addDays(from, i))).filter((d) => d.n > 0);
  const logged = days.length;
  const avgKcal = logged ? Math.round(days.reduce((a, d) => a + d.kcal, 0) / logged) : null;
  const proteinDays = days.filter((d) => d.protein >= o.T.protein * 0.9 - 1e-9).length;
  const workouts = new Set(o.workouts.filter((d) => d >= from && d <= to)).size;

  const es = o.es.filter((e) => e[0] <= to);
  const wNow = avg7(es, to),
    wPrev = avg7(es, addDays(to, -7));
  const wChange = wNow != null && wPrev != null ? wNow - wPrev : null;

  return { from, to, logged, avgKcal, proteinDays, workouts, planned: o.planned, wNow, wChange, advice: advise(o, es, logged, avgKcal) };
}

function advise(o: CheckInInput, es: WEntry[], logged: number, avgKcal: number | null): Advice {
  if (logged < 4 || avgKcal == null) return { k: 'log' };
  if (avgKcal > o.T.kcal * 1.1) return { k: 'over', by: avgKcal - o.T.kcal };
  if (o.adjusted) {
    const until = addDays(o.adjusted, SETTLE_DAYS);
    if (o.end < until) return { k: 'wait', until };
  }
  const rate = weeklyRate(es);
  if (rate != null && rate < -1.2) return { k: 'raise', to: o.T.kcal + STEP };
  if (stalled(es)) {
    const floor = kcalFloor(o.sex);
    return o.T.kcal > floor ? { k: 'lower', to: Math.max(floor, o.T.kcal - STEP) } : { k: 'floor' };
  }
  return { k: 'ok' };
}

/** New targets at a different energy level: protein and fibre kept, fat at 25% of energy, carbs fill the rest. */
export function retarget(T: Targets, kcal: number): Targets {
  const fat = Math.round((kcal * 0.25) / 9);
  return { kcal, protein: T.protein, fat, carbs: Math.max(0, Math.round((kcal - T.protein * 4 - fat * 9) / 4)), fibre: T.fibre, custom: true };
}
