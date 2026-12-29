// Roughly what a workout burned, on top of resting. The numbers are from the 2024 Adult Compendium of Physical Activities (1 MET is 1 kcal for each kg
// in an hour); the reasons and the table stand in docs/superpowers/specs/2026-12-28-train-better-design.md. One number to the nearest ten, always with
// “about”: nobody can know it exactly from the outside, and a range of two numbers was hard to read (owner, 29 December 2026). It is only shown. The food target counts training already (Profile.activity), so nothing here may ever be added to it.
import { S } from './app';
import { factsOf, type Effort } from './data/moves';
import type { Prescription } from './data/workouts';
import { isGymSession } from './logic';
import { sessionMinutes, timeOf } from './session';
import type { Session } from './state';
import { fmt, today } from './util';

export const MET: Record<Effort, number> = { light: 2.8, steady: 3.5, heavy: 5, fast: 7.5 };
/** By the names of the activity sheet. Any other name gets no number. */
export const SPORT_MET: Record<string, number> = { Walk: 3.8, Run: 7.5, Cycle: 7, Cricket: 4.8, Badminton: 5.5, Football: 7, Swim: 6, Yoga: 2.3, 'Surya namaskar': 3.5, 'Home workout': 3.8 };
/** The same ones in the other form people type. */
const ALSO: Record<string, string> = { walking: 'Walk', running: 'Run', jogging: 'Run', cycling: 'Cycle', swimming: 'Swim' };
const SPORT = new Map([...Object.entries(SPORT_MET), ...Object.entries(ALSO).map(([k, of]): [string, number] => [k, SPORT_MET[of]])].map(([k, v]) => [k.toLowerCase(), v]));

/** Roughly, to the nearest ten; `measured` is what a watch counted, as it stands. */
export interface Burn { kcal: number; measured?: true }

/** The last weigh-in up to that day, else the weight at the start. */
export function weightOn(date: string): number {
  const last = Object.keys(S.weights).filter((d) => d <= date).sort().pop(); // prettier-ignore
  return last ? S.weights[last] : (S.profile?.startKg ?? 0);
}

function about(met: number, kg: number, min: number): Burn | null {
  if (!(met > 1) || !(kg > 0) || !(min > 0)) return null;
  return { kcal: Math.max(10, Math.round(((met - 1) * kg * (min / 60)) / 10) * 10) };
}
/** The mean effort of so many sets of each exercise, or 0 for none. */
function mean(sets: [k: string, n: number][]): number {
  const n = sets.reduce((a, x) => a + x[1], 0);
  return n ? sets.reduce((a, [k, x]) => a + MET[factsOf(k).effort] * x, 0) / n : 0;
}

/** Of a finished workout, a walk or a sport. Null when nothing fair can be said: no time, no set done, a sport it does not know. */
export function burnOf(s: Session, kg = weightOn(s.date)): Burn | null {
  if (s.kcal) return { kcal: s.kcal, measured: true };
  if (!isGymSession(s)) return about(SPORT.get((s.name ?? '').trim().toLowerCase()) ?? 0, kg, s.min ?? 0);
  const sets = Object.entries(s.ex).map(([k, x]): [string, number] => [k, x.filter((y) => y.ok).length]);
  return about(mean(sets), kg, timeOf([s])?.min ?? 0);
}
/** Of several together, as those of one day: the workouts are taken as one, so that two short ones do not both round up. */
export function burnAll(list: readonly Session[], kg = weightOn(list[0]?.date ?? today())): Burn | null {
  const told = list.filter((s) => s.kcal),
    rest = list.filter((s) => !s.kcal),
    sets = rest.flatMap((s) => Object.entries(s.ex).map(([k, x]): [string, number] => [k, x.filter((y) => y.ok).length])),
    more = about(mean(sets), kg, timeOf(rest)?.min ?? 0),
    n = told.reduce((a, s) => a + s.kcal!, 0) + (more?.kcal ?? 0);
  return n ? { kcal: n, ...(told.length && !more && { measured: true as const }) } : null;
}
/** Of a workout that is still to come. */
export function burnAhead(x: readonly Prescription[], kg = weightOn(today())): Burn | null {
  const met = mean(x.map(([k, n]) => [k, n > 0 ? n : 0]));
  return met ? about(met, kg, sessionMinutes([...x])) : null;
}

/** “About 90 kcal burned”, “132 kcal burned” for what was measured, and “about 90 kcal” for what is still to come (`ahead`). '' for nothing. */
export function burnText(b: Burn | null, ahead = false): string {
  if (!b) return '';
  const said = `${b.measured ? '' : 'about '}${fmt(b.kcal)} kcal`;
  return ahead ? said : `${said[0].toUpperCase()}${said.slice(1)} burned`;
}
/** “90 kcal”, beside its drawing. */
export const burnShort = (b: Burn | null): string => (b ? `${fmt(b.kcal)} kcal` : '');
