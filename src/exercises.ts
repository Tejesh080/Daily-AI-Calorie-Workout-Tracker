// Which exercise a name means, for a name typed by the person and for one from another app's export.
import { LIB } from './data/workouts';
import { sessions } from './logic';
import { customKey } from './session';

/** Common names in other apps, and in people's own words, for the exercises this app knows. */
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
  'lateral raise (dumbbell)': 'lateral',
  'bicep curl (dumbbell)': 'curl',
  'triceps pushdown (cable - rope)': 'pushdown',
  'triceps rope pushdown': 'pushdown',
  'leg press (machine)': 'legpress',
  'lying leg curl (machine)': 'legcurl',
  'standing calf raise (machine)': 'calf',
  'hip thrust (barbell)': 'hipthrust',
  'shoulder press (dumbbell)': 'ohp',
  'seated shoulder press (dumbbell)': 'ohp',
};
/** A name without its capitals, spaces and marks, and without a plural: "Push-ups" and "pushup" are the same. */
const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '');
const KNOWN = new Map([...Object.entries(ALIAS), ...Object.entries(LIB).map(([k, e]) => [e.n, k])].map(([n, k]) => [plain(n), k]));

/** The app's own exercise with this name, or null. */
export const knownExercise = (name: string): string | null => KNOWN.get(plain(name)) ?? null;

/** This app's key for an exercise name from another app: a known exercise, or one of the person's own. */
export const exerciseKey = (name: string): string | null => knownExercise(name) ?? customKey(name);

/**
 * The exercise meant by a typed name: a known one, so it comes with its how-to and its history, or the person's own.
 * One of their own that is already in their workouts under that name stays theirs, so its history goes on.
 */
export function typedExercise(name: string): string | null {
  const own = customKey(name);
  if (own && sessions().some((s) => own in s.ex)) return own;
  return own && (knownExercise(name) ?? own);
}
