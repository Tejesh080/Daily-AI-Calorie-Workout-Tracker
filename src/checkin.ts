// Weekly check-in: how the last 7 full days went, and at most one suggestion for the calorie target.
// Suggestions are small (150 kcal), never go under the calorie floor, and wait two weeks after a change so
// the weight trend has time to respond.
import { kcalFloor, type Sex, type Targets } from './nutrients';
import type { State } from './state';
import { atGoal, avg7, stalled, weeklyRate, type WEntry } from './trend';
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
  /** Dates of what counts as training (`isTraining()`). A day with several counts once, as everywhere else. */
  workouts: string[];
  planned: number;
  /** When the target last changed, by the check-in or by hand. */
  adjusted?: string;
  goalKg?: number;
}

export type Advice =
  | { k: 'log' }
  /** Far under the target: too little food, or food that was not logged. */
  | { k: 'under' }
  | { k: 'over'; by: number }
  | { k: 'wait'; until: string }
  | { k: 'raise'; to: number }
  /** `up`: the weight went up, rather than staying the same. */
  | { k: 'lower'; to: number; up?: true }
  | { k: 'floor'; up?: true }
  /** No loss to see, but too few weigh-ins to ask anyone to eat less. */
  | { k: 'few' }
  | { k: 'ok'; goal?: true };

export interface CheckIn {
  from: string;
  to: string;
  logged: number;
  avgKcal: number | null;
  proteinDays: number;
  workouts: number;
  planned: number;
  /** Calories and protein a day against the week before, when both weeks have four days or more. */
  vs: { kcal: number; protein: number } | null;
  wNow: number | null;
  wChange: number | null;
  advice: Advice;
}

export function weekCheckIn(o: CheckInInput): CheckIn {
  const to = addDays(o.end, -1),
    from = addDays(o.end, -7);
  const days = Array.from({ length: 7 }, (_, i) => o.eaten(addDays(from, i))).filter((d) => d.n > 0);
  const logged = days.length;
  const before = Array.from({ length: 7 }, (_, i) => o.eaten(addDays(from, i - 7))).filter((d) => d.n > 0),
    avg = (ds: typeof days, k: 'kcal' | 'protein') => ds.reduce((a, d) => a + d[k], 0) / ds.length;
  const vs = logged >= 4 && before.length >= 4 ? { kcal: avg(days, 'kcal') - avg(before, 'kcal'), protein: avg(days, 'protein') - avg(before, 'protein') } : null;
  const avgKcal = logged ? Math.round(days.reduce((a, d) => a + d.kcal, 0) / logged) : null;
  const proteinDays = days.filter((d) => d.protein >= o.T.protein * 0.9 - 1e-9).length;
  const workouts = new Set(o.workouts.filter((d) => d >= from && d <= to)).size;

  const es = o.es.filter((e) => e[0] <= to);
  const wNow = avg7(es, to),
    wPrev = avg7(es, addDays(to, -7));
  const wChange = wNow != null && wPrev != null ? wNow - wPrev : null;

  return { from, to, logged, avgKcal, proteinDays, workouts, planned: o.planned, vs, wNow, wChange, advice: advise(o, es, logged, avgKcal) };
}

function advise(o: CheckInInput, es: WEntry[], logged: number, avgKcal: number | null): Advice {
  if (logged < 4 || avgKcal == null) return { k: 'log' };
  const floor = kcalFloor(o.sex);
  if (avgKcal < Math.min(floor, o.T.kcal * 0.8)) return { k: 'under' };
  // A target set during the week checked, or since, is not the one the week was eaten to.
  const newTarget = !!o.adjusted && o.adjusted > addDays(o.end, -7);
  if (!newTarget && avgKcal > o.T.kcal * 1.1) return { k: 'over', by: avgKcal - o.T.kcal };
  if (o.adjusted) {
    const until = addDays(o.adjusted, SETTLE_DAYS);
    if (o.end < until) return { k: 'wait', until };
  }
  // Old weigh-ins say nothing about this week: without one in it the target stays.
  const now = avg7(es, addDays(o.end, -1));
  if (now == null) return { k: 'ok' };
  const rate = weeklyRate(es);
  if (rate != null && rate < -1.2) return { k: 'raise', to: o.T.kcal + STEP };
  if (o.goalKg != null && atGoal(now, o.goalKg)) return { k: 'ok', goal: true };
  const st = stalled(es);
  if (st) {
    // Eating less takes the same weigh-ins as eating more: one light and one heavy morning are no three weeks without a loss.
    if (rate == null) return { k: 'few' };
    const up = st.to > st.from + 0.2 ? { up: true as const } : {};
    return o.T.kcal > floor ? { k: 'lower', to: Math.max(floor, o.T.kcal - STEP), ...up } : { k: 'floor', ...up };
  }
  return { k: 'ok' };
}

/** A smaller difference than this is no new target: working it out again after a weigh-in moves it by a few calories. */
const NEW_TARGET = 50;
/**
 * Sets the targets. A real change of calories is dated: the days before it were eaten to the old target, and the
 * weight needs time to follow the new one.
 */
export function setTargets(S: State, T: Targets, date: string) {
  if (Math.abs(T.kcal - S.targets.kcal) >= NEW_TARGET) S.prefs.adjusted = date;
  S.targets = T;
}

/** New targets at a different energy level: protein and fibre kept, fat at 25% of energy, carbs fill the rest. */
export function retarget(T: Targets, kcal: number): Targets {
  const fat = Math.round((kcal * 0.25) / 9);
  return { kcal, protein: T.protein, fat, carbs: Math.max(0, Math.round((kcal - T.protein * 4 - fat * 9) / 4)), fibre: T.fibre, custom: true };
}
