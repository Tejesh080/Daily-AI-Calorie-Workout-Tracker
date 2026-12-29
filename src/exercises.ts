// Which exercise a name means, for a name typed by the person and for one from another app's export.
import { LIB } from './data/workouts';
import { sessions } from './logic';
import { customKey } from './session';

/** Common names in other apps, and in people's own words, for the exercises this app knows. */
export const ALIAS: Record<string, string> = Object.fromEntries(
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
    goblet: ['goblet squat (kettlebell)', 'goblet squat (dumbbell)'],
    dbbench: ['bench press (dumbbell)', 'dumbbell press', 'flat dumbbell press', 'dumbbell chest press'],
    dbfloor: ['floor press (dumbbell)'],
    dbrow: ['dumbbell row', 'bent over one arm row (dumbbell)', 'one arm row', 'single arm dumbbell row'],
    dbrdl: ['romanian deadlift (dumbbell)', 'dumbbell rdl'],
    dblunge: ['lunge (dumbbell)', 'reverse lunge (dumbbell)', 'dumbbell reverse lunge'],
    dbfly: ['chest fly (dumbbell)', 'dumbbell fly', 'dumbbell flyes', 'dumbbell flies'],
    frontraise: ['front raise (dumbbell)', 'front raise'],
    revfly: ['reverse fly (dumbbell)', 'rear delt reverse fly (dumbbell)', 'rear delt fly', 'reverse fly', 'reverse flies'],
    ohext: ['triceps extension (dumbbell)', 'overhead dumbbell extension', 'overhead extension'],
    stepup: ['dumbbell step up', 'box step up'],
    swing: ['kettlebell swings', 'russian kettlebell swing'],
    frontsquat: ['front squat (barbell)', 'barbell front squat'],
    barpress: ['overhead press (barbell)', 'overhead press', 'military press', 'standing military press', 'barbell shoulder press', 'strict press'],
    closegrip: ['bench press - close grip (barbell)', 'close grip bench', 'close-grip barbell bench press'],
    barcurl: ['bicep curl (barbell)', 'biceps curl (barbell)', 'barbell bicep curl', 'barbell biceps curl'],
    sumo: ['sumo deadlift (barbell)'],
    chestpress: ['chest press (machine)', 'chest press machine', 'seated chest press (machine)', 'chest press'],
    pecdeck: ['chest fly (machine)', 'pec deck', 'pec deck fly', 'butterfly', 'butterfly (pec deck)', 'chest fly machine'],
    cablefly: ['cable fly', 'cable crossover', 'cable fly crossovers', 'chest fly (cable)'],
    legext: ['leg extension (machine)', 'leg extension machine'],
    seatedcalf: ['seated calf raise (machine)', 'seated calf raise (plate loaded)'],
    hacksquat: ['hack squat (machine)', 'hack squat machine'],
    abductor: ['hip abductor (machine)', 'hip abduction (machine)', 'hip abduction', 'abductor machine'],
    straightarm: ['straight arm lat pulldown (cable)', 'straight arm lat pulldown', 'lat prayer'],
    cablecrunch: ['kneeling cable crunch', 'crunch (cable)', 'cable crunch (rope)'],
    backext: ['back extension (hyperextension)', 'hyperextension', 'back extension (machine)', '45 degree back extension'],
    kneepushup: ['push up (knees)', 'kneeling push up', 'knee push up'],
    highpushup: ['incline push up', 'incline pushup', 'chair push up', 'push up on a chair'],
    pike: ['pike pushup'],
    chinup: ['chin up (bodyweight)'],
    fullpullup: ['pull up (bodyweight)', 'pull up', 'pullup'],
    crunch: ['ab crunch', 'crunch (bodyweight)', 'crunches'],
    legraise: ['leg raise', 'lying leg raises'],
    jack: ['jumping jacks', 'star jump'],
    onebridge: ['single leg glute bridge', 'one leg glute bridge', 'single leg hip bridge', 'single leg hip thrust'],
    dand: ['dand', 'dands', 'hindu push up', 'hindu pushup'],
    baithak: ['baithak', 'bethak', 'uthak baithak', 'hindu squat', 'baithaks'],
    bandrow: ['seated row (band)', 'resistance band row', 'seated band row'],
    bandapart: ['band pullaparts', 'band pull aparts', 'resistance band pull apart'],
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
 * One of their own that is already in their workouts under that name stays theirs, so its history goes on, also when the
 * app has learned the exercise since then.
 */
export function typedExercise(name: string): string | null {
  const own = customKey(name);
  if (own && sessions().some((s) => own in s.ex)) return own;
  return own && (knownExercise(name) ?? own);
}
