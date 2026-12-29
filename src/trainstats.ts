// What the workouts add up to, week by week, for the progress part of Train.
import { isGymSession, isWorkout, sessions } from './logic';
import { planOf, sessionProgress, tookMinutes } from './session';
import { addDays, dowOf } from './util';

export interface TrainWeek {
  /** Its Monday. */
  mon: string;
  /** The days with a workout, each once however many it had, as everywhere; with their sets, the kilos moved in them and the minutes they took, where that is known. */
  gym: number;
  sets: number;
  kg: number;
  took: number;
  /** Walks and sports, with their minutes. */
  acts: number;
  min: number;
}
export const monday = (d: string) => addDays(d, -dowOf(d));

/** The last `n` weeks from Monday to Sunday, oldest first; the last one is the week of `t` and may not be over. */
export function trainWeeks(t: string, n: number): TrainWeek[] {
  const last = monday(t),
    out = Array.from({ length: n }, (_, i): TrainWeek => ({ mon: addDays(last, 7 * (i - n + 1)), gym: 0, sets: 0, kg: 0, took: 0, acts: 0, min: 0 })),
    at = new Map(out.map((w) => [w.mon, w])),
    days = new Set<string>();
  for (const s of sessions()) {
    const w = s.done && at.get(monday(s.date));
    if (!w) continue;
    if (isWorkout(s)) {
      if (!days.has(s.date)) w.gym++;
      days.add(s.date);
      if (!isGymSession(s)) {
        w.took += s.min ?? 0;
        continue;
      }
      const p = sessionProgress(s, planOf(s));
      w.sets += p.done;
      w.kg += p.volume;
      w.took += tookMinutes(s) ?? 0;
    } else {
      w.acts++;
      w.min += s.min ?? 0;
    }
  }
  return out;
}

/** The days of the week of `t`, up to `t`, on which anything was done. */
export const activeDays = (t: string): number => new Set(sessions().filter((s) => s.done && s.date >= monday(t) && s.date <= t).map((s) => s.date)).size;

/** What was done on each day of a month ("2026-12"): a workout, a walk or sport, or both. */
export function trainedDays(month: string): Map<string, { gym: boolean; act: boolean }> {
  const out = new Map<string, { gym: boolean; act: boolean }>();
  for (const s of sessions()) {
    if (!s.done || !s.date.startsWith(month)) continue;
    const d = out.get(s.date) ?? { gym: false, act: false };
    d[isWorkout(s) ? 'gym' : 'act'] = true;
    out.set(s.date, d);
  }
  return out;
}
