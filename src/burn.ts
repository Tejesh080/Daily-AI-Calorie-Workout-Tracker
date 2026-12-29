// Roughly what a workout burned, on top of resting. The numbers are from the 2024 Adult Compendium of Physical Activities (1 MET is 1 kcal for each kg
// in an hour); the reasons and the table stand in docs/superpowers/specs/2026-12-28-train-better-design.md. Always a range: nobody can know it exactly
// from the outside. It is only shown. The food target counts training already (Profile.activity), so nothing here may ever be added to it.
import { S } from './app';
import { factsOf, type Effort } from './data/moves';
import type { Prescription } from './data/workouts';
import { isGymSession } from './logic';
import { planOf, sessionMinutes, tookMinutes } from './session';
import type { Session } from './state';
import { fmt, today } from './util';

export const MET: Record<Effort, number> = { light: 2.8, steady: 3.5, heavy: 5, fast: 7.5 };
/** By the names of the activity sheet. Any other name gets no number. */
export const SPORT_MET: Record<string, number> = { Walk: 3.8, Run: 7.5, Cycle: 7, Cricket: 4.8, Badminton: 5.5, Football: 7, Swim: 6, Yoga: 2.3, 'Surya namaskar': 3.5, 'Home workout': 3.8 };
/** The same ones in the other form people type. */
const ALSO: Record<string, string> = { walking: 'Walk', running: 'Run', jogging: 'Run', cycling: 'Cycle', swimming: 'Swim' };
const SPORT = new Map([...Object.entries(SPORT_MET), ...Object.entries(ALSO).map(([k, of]): [string, number] => [k, SPORT_MET[of]])].map(([k, v]) => [k.toLowerCase(), v]));

/** An estimate from `lo` to `hi`, or what a watch measured. */
export type Burn = { lo: number; hi: number } | { kcal: number };

/** The last weigh-in up to that day, else the weight at the start. */
export function weightOn(date: string): number {
  const last = Object.keys(S.weights).filter((d) => d <= date).sort().pop(); // prettier-ignore
  return last ? S.weights[last] : (S.profile?.startKg ?? 0);
}

function range(met: number, kg: number, min: number): Burn | null {
  if (!(met > 1) || !(kg > 0) || !(min > 0)) return null;
  const at = (x: number) => (met * x - 1) * kg * (min / 60);
  return { lo: Math.max(0, Math.floor(at(0.8) / 10) * 10), hi: Math.ceil(at(1.2) / 10) * 10 };
}
/** The mean effort of so many sets of each exercise, or 0 for none. */
function mean(sets: [k: string, n: number][]): number {
  const n = sets.reduce((a, x) => a + x[1], 0);
  return n ? sets.reduce((a, [k, x]) => a + MET[factsOf(k).effort] * x, 0) / n : 0;
}

/** Of a finished workout, a walk or a sport. Null when nothing fair can be said: no time, no set done, a sport it does not know. */
export function burnOf(s: Session, kg = weightOn(s.date)): Burn | null {
  if (s.kcal) return { kcal: s.kcal };
  if (!isGymSession(s)) return range(SPORT.get((s.name ?? '').trim().toLowerCase()) ?? 0, kg, s.min ?? 0);
  const sets = Object.entries(s.ex).map(([k, x]): [string, number] => [k, x.filter((y) => y.ok).length]),
    met = mean(sets);
  if (!met) return null;
  // A workout left open goes on for hours: no more than one and a half times what its done sets need.
  const plan = planOf(s),
    need = sessionMinutes(sets.filter((x) => x[1]).map(([k, n]): Prescription => { const p = plan.find((x) => x[0] === k); return [k, n, p?.[2] ?? '', p?.[3] ?? 90]; })); // prettier-ignore
  return range(met, kg, Math.min(tookMinutes(s) ?? 0, need * 1.5));
}
/** Of a workout that is still to come. */
export function burnAhead(x: readonly Prescription[], kg = weightOn(today())): Burn | null {
  const met = mean(x.map(([k, n]) => [k, n > 0 ? n : 0]));
  return met ? range(met, kg, sessionMinutes([...x])) : null;
}

/** "About 90 to 170 kcal burned", "132 kcal burned" for what was measured, and "about 90 to 170 kcal" for what is still to come. '' for nothing. */
export function burnText(b: Burn | null, ahead = false): string {
  if (!b) return '';
  const said = 'kcal' in b ? `${fmt(b.kcal)} kcal` : b.lo ? `about ${fmt(b.lo)} to ${fmt(b.hi)} kcal` : `up to ${fmt(b.hi)} kcal`;
  return ahead ? said : `${said[0].toUpperCase()}${said.slice(1)} burned`;
}
/** "90 to 170 kcal", beside its drawing: a range says by itself that it is about that much. */
export const burnShort = (b: Burn | null): string => burnText(b, true).replace(/^about /, '');
