// Which exercise a name means, for a name typed by the person and for one from another app's export.
import { LIB } from './data/workouts';
import { sessions } from './logic';
import { customKey } from './session';

/** Common names in other apps, and in people's own words, for the exercises this app knows. */
const ALIAS: Record<string, string> = Object.fromEntries(
  Object.entries({
    bench: ['bench press (barbell)', 'bench press', 'barbell bench press', 'flat barbell bench press'],
    incline: ['incline bench press (dumbbell)', 'incline dumbbell bench press', 'incline press (dumbbell)'],
    ohp: ['shoulder press (dumbbell)', 'seated shoulder press (dumbbell)', 'overhead press (dumbbell)', 'seated overhead press (dumbbell)', 'dumbbell shoulder press'],
    pushdown: ['triceps pushdown (cable - rope)', 'triceps rope pushdown', 'triceps pushdown', 'tricep pushdown', 'rope pushdown'],
    row: ['bent over row (barbell)', 'barbell row', 'bent over row', 'barbell bent over row'],
    pulldown: ['lat pulldown (cable)', 'lat pulldown (machine)', 'lat pull down'],
    cablerow: ['seated row (cable)', 'seated cable row - v grip (cable)', 'seated cable row - bar grip', 'cable row'],
    pullup: ['pull up (band)', 'pull up (band assisted)'],
    facepull: ['face pull (cable)', 'face pull'],
    lateral: ['lateral raise (dumbbell)', 'lateral raise', 'side lateral raise'],
    curl: ['bicep curl (dumbbell)', 'biceps curl (dumbbell)', 'dumbbell curl', 'dumbbell bicep curl'],
    hammer: ['hammer curl (dumbbell)'],
    squat: ['squat (barbell)', 'back squat (barbell)', 'back squat', 'barbell squat', 'full squat'],
    deadlift: ['deadlift (barbell)', 'barbell deadlift', 'conventional deadlift'],
    rdl: ['romanian deadlift (barbell)', 'barbell romanian deadlift', 'rdl'],
    legpress: ['leg press (machine)', 'leg press horizontal (machine)', 'seated leg press (machine)'],
    legcurl: ['lying leg curl (machine)'],
    calf: ['standing calf raise (machine)', 'standing calf raise (bodyweight)'],
    hipthrust: ['hip thrust (barbell)', 'hip thrust'],
    bss: ['bulgarian split squat (dumbbell)', 'split squat (bulgarian)'],
    pushup: ['push up', 'press up'],
    bwsquat: ['squat (bodyweight)', 'air squat'],
    revlunge: ['reverse lunge (bodyweight)'],
    bridge: ['glute bridge', 'glute bridge (bodyweight)'],
    chairdip: ['bench dip'],
  }).flatMap(([k, names]) => names.map((n) => [n, k])),
);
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
