import { e1rm, liftScore } from './data/workouts';
import { sessions } from './logic';
import { isBodyweight, setText, timedIn } from './session';
import type { SetRow, Session } from './state';

// What was done before with one exercise, read from the finished workouts; nothing of it is saved a second time.

/** One finished workout of a lift: its best set (by estimated 1-rep max), that estimate, and whether it is the best ever. */
export type LiftDay = { id: string; date: string; best: { kg: number; r: number }; e1: number; pb: boolean };

/** The done sets of an exercise with a weight and reps, in a finished workout. None for a hold: its reps are seconds. */
export const liftSets = (s: Session, k: string) => (s.done && !timedIn(s, k) ? (s.ex[k] ?? []).filter((x) => x.ok && +x.kg > 0 && +x.r > 0) : []);

/**
 * What one set of an exercise is worth in kilos: what could be lifted once, by the estimate. With weight on top of your own (pull-ups with 5 kg) that
 * would be an estimate of the 5 kg alone, "6 kg", so there it is the weight that was added.
 */
const inKg = (k: string, kg: number, r: number) => (isBodyweight(k) ? kg : e1rm(kg, r));
/** Which of two sets was the better one. */
const setScore = (k: string, kg: number, r: number) => (isBodyweight(k) ? kg + r / 1e4 : liftScore(kg, r));

/** Every finished workout with this lift, newest first. */
export function liftHistory(k: string): LiftDay[] {
  const days: LiftDay[] = [];
  for (const s of sessions()) {
    let top: { kg: number; r: number } | null = null;
    for (const x of liftSets(s, k)) if (!top || setScore(k, +x.kg, +x.r) > setScore(k, top.kg, top.r)) top = { kg: +x.kg, r: +x.r };
    if (top) days.push({ id: s.id, date: s.date, best: top, e1: inKg(k, top.kg, top.r), pb: false });
  }
  let pb = -1;
  for (let i = days.length - 1; i >= 0; i--) if (pb < 0 || setScore(k, days[i].best.kg, days[i].best.r) > setScore(k, days[pb].best.kg, days[pb].best.r)) pb = i;
  if (pb >= 0) days[pb].pb = true;
  return days;
}

/** One day of any exercise: its best set in words, and what it is compared by: kilos lifted once, reps, or seconds held. */
export interface MoveDay { id: string; date: string; text: string; v: number; best: boolean }
/** What the days of an exercise are compared by: the weight as soon as one was lifted, else the reps or the seconds. */
export type MoveUnit = 'kg' | 'reps' | 's';

/**
 * Every finished workout with this exercise, newest first, and what `v` counts. A day of another kind (pull-ups before a
 * weight was hung on them) stands in the list with its set and no number to compare: v is 0.
 */
export function moveHistory(k: string): { unit: MoveUnit; days: MoveDay[] } {
  const all: { s: Session; top: SetRow; unit: MoveUnit; score: number }[] = [];
  for (const s of sessions()) {
    if (!s.done) continue;
    const rows = (s.ex[k] ?? []).filter((x) => x.ok && +x.r > 0);
    if (!rows.length) continue;
    const unit = timedIn(s, k) ? 's' : liftSets(s, k).length ? 'kg' : 'reps',
      score = (x: SetRow) => (unit === 'kg' ? setScore(k, +x.kg || 0, +x.r) : +x.r),
      top = rows.reduce((a, b) => (score(b) > score(a) ? b : a));
    all.push({ s, top, unit, score: score(top) });
  }
  const unit = all.some((x) => x.unit === 'kg') ? 'kg' : (all[0]?.unit ?? 'reps'),
    most = Math.max(0, ...all.filter((x) => x.unit === unit).map((x) => x.score)),
    first = all.filter((x) => x.unit === unit && x.score === most).pop(); // the day it was reached, not the days it was done again
  return {
    unit,
    days: all.map((x) => ({
      id: x.s.id,
      date: x.s.date,
      text: setText(x.top, x.unit === 's'),
      v: x.unit !== unit ? 0 : unit === 'kg' ? inKg(k, +x.top.kg, +x.top.r) : +x.top.r,
      best: x === first,
    })),
  };
}
