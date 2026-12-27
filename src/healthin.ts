import { kgIssue } from './trend';
import type { Session, State } from './state';
import { addDays, iso, shortId, today } from './util';

// Weigh-ins and workouts from Health Connect, put into the log. What the person typed always stands, and each weigh-in and
// workout is offered once: one they changed or deleted does not come back at the next start (`State.hc`, on this phone only).

export interface HcWeight { at: number; kg: number }
export interface HcWorkout { id: string; type: string; from: number; to: number; km: number; kcal: number }

/** How far back Health Connect lets an app look that was just allowed, today included. */
export const DAYS_BACK = 30;
/** Phones note every walk to the shop: a shorter one is left out. */
export const MIN_MINUTES = 10;
const MAX_MINUTES = 600;

const NAMES: Record<string, string> = {
  walking: 'Walk', running: 'Run', runningTreadmill: 'Treadmill run', cycling: 'Cycle', bikingStationary: 'Exercise bike', hiking: 'Hike', soccer: 'Football', swimmingPool: 'Swim', swimmingOpenWater: 'Swim',
  strengthTraining: 'Strength workout', weightlifting: 'Strength workout', crossTraining: 'Interval training', elliptical: 'Cross trainer', stairClimbingMachine: 'Stair climber', frisbeedisc: 'Frisbee', bootCamp: 'Boot camp', guidedBreathing: 'Breathing', other: 'Workout',
}; // prettier-ignore
/** "tableTennis" is Table tennis. */
export const workoutName = (type: string) => NAMES[type] ?? type.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase());
/** Where how far it went says something; a watch adds up metres in a badminton hall too. */
const GOES = /^(?:walking|running|runningTreadmill|cycling|bikingStationary|hiking|swimming\w+|rowing\w*|skating|skiing|snowshoeing|paddling|wheelchair)$/;

const seen = (s: State) => (s.hc ??= { w: [], a: {} });
/** What was offered so long ago that Health Connect does not give it again is forgotten. */
function tidy(s: State) {
  const h = seen(s),
    old = addDays(today(), -DAYS_BACK - 10);
  h.w = h.w.filter((d) => d > old);
  for (const [id, d] of Object.entries(h.a)) if (d <= old) delete h.a[id];
}

/** Fills in the days without a weigh-in, each with the first of that day: the one before breakfast. Returns how many. */
export function takeWeights(s: State, got: readonly HcWeight[]): number {
  let n = 0;
  tidy(s);
  const h = seen(s);
  for (const { at, kg } of [...got].sort((a, b) => a.at - b.at)) {
    const d = iso(new Date(at)),
      v = Math.round(kg * 10) / 10;
    if (h.w.includes(d) || d > today() || kgIssue(v)) continue;
    h.w.push(d);
    if (s.weights[d] != null) continue;
    s.weights[d] = v;
    n++;
  }
  return n;
}

const together = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
/** Whether the log has this workout already: at the same time, or typed in for that day under the same name. */
const known = (all: readonly Session[], w: HcWorkout, date: string, name: string) =>
  all.some((x) => {
    const end = x.t1 ?? 0;
    if (end > x.t0) return together(x.t0, end, w.from, w.to) > Math.min(end - x.t0, w.to - w.from) / 2;
    return x.date === date && x.name?.trim().toLowerCase() === name.toLowerCase();
  });

/** Adds the workouts the log does not have. Returns how many. */
export function takeWorkouts(s: State, got: readonly HcWorkout[]): number {
  let n = 0;
  tidy(s);
  const h = seen(s);
  for (const w of [...got].sort((a, b) => a.from - b.from)) {
    const date = iso(new Date(w.from)),
      min = Math.round((w.to - w.from) / 60_000),
      name = workoutName(w.type),
      all = Object.values(s.lifts);
    if (h.a[w.id] || !(min >= MIN_MINUTES && min <= MAX_MINUTES) || w.to > Date.now()) continue;
    // A watch that runs beside a workout that is still open here: once that is finished, it is the same one.
    if (all.some((x) => !x.done && w.to > x.t0)) continue;
    h.a[w.id] = date;
    if (known(all, w, date, name)) continue;
    const x: Session = { id: shortId(`${date}-act-${w.id}`), day: 'other', name, min, date, ex: {}, t0: w.from, t1: w.to, done: 1, hc: 1 };
    if (GOES.test(w.type) && w.km >= 0.1) x.km = Math.round(w.km * 10) / 10;
    if (w.kcal >= 1) x.kcal = Math.round(w.kcal);
    s.lifts[x.id] = x;
    n++;
  }
  return n;
}
