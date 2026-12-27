export interface Exercise { n: string; m: string; v: string; c: string[] }

/** v = YouTube video id for the technique demo; demo photos live in public/demos/<key>.jpg */
export const EX: Record<string, Exercise> = {
  bench: { n: 'Barbell bench press', m: 'Chest, triceps, shoulders', v: 'vcBig73ojpE', c: ['Eyes under the bar, shoulder blades pulled back and down', 'Feet flat on the floor, hands a little wider than your shoulders', 'Lower the bar to your lower chest, elbows about 45 degrees from your body, then press up'] },
  row: { n: 'Bent over barbell row', m: 'Back, biceps', v: 'rqTOAM8WoeM', c: ['Bend at the hips to about 45 degrees and keep your back flat', 'Pull the bar to your belly button, elbows going back', 'Lower it slowly, without swinging your body'] },
  ohp: { n: 'Seated dumbbell shoulder press', m: 'Shoulders, triceps', v: 'qEwKCR5JCog', c: ['Bench upright, back flat against the pad', 'Start with the dumbbells at ear height, elbows slightly forward', 'Press up without arching your back or banging the dumbbells together'] },
  pulldown: { n: 'Lat pulldown', m: 'Back, biceps', v: 'SALxEARiMkw', c: ['Thighs tight under the pads, lean back slightly', 'Pull the bar to your upper chest, elbows going down to your sides', 'Let it go up slowly until your arms are straight'] },
  lateral: { n: 'Dumbbell lateral raise', m: 'Shoulders', v: '-hyAJdSFzT4', c: ['Lean forward slightly, elbows a little bent', 'Raise your arms out to the sides, up to shoulder height', 'Lower slowly, without swinging'] },
  pushdown: { n: 'Rope triceps pushdown', m: 'Triceps', v: 'vB5OHsJ3EME', c: ['Keep your elbows at your sides', 'Push down and spread the rope at the bottom', 'Let your hands come up until your elbows are at about 90 degrees, then repeat'] },
  curl: { n: 'Dumbbell biceps curl', m: 'Biceps', v: 'XE_pHwbst04', c: ['Keep your elbows at your sides', 'Lift, and turn your little fingers up at the top', 'Take 2 to 3 seconds to lower'] },
  squat: { n: 'Barbell back squat', m: 'Thighs, hips', v: 'gcNh17Ckjgg', c: ['Bar on your upper back, take a big breath and tighten your stomach', 'Sit down between your heels, knees in line with your toes', 'Go down until your thighs are level with the floor, then push the floor away'] },
  rdl: { n: 'Romanian deadlift', m: 'Hamstrings, hips, lower back', v: '7j-2w4-P14I', c: ['Knees slightly bent, push your hips straight back', 'The bar slides down your thighs and your back stays flat', 'Stop when the back of your thighs feels stretched, then squeeze your bottom to stand up'] },
  legpress: { n: 'Leg press', m: 'Thighs, hips', v: 'K5n2vg3oZa4', c: ['Feet as wide as your shoulders, in the middle of the platform', 'Lower until your hips start to lift off the pad, no further', 'Push with your whole foot, and never lock your knees with a snap'] },
  legcurl: { n: 'Lying leg curl', m: 'Hamstrings', v: '5xR8tvg4-yM', c: ['Pad just above your heels, knees just off the edge of the bench', 'Pull your heels up and keep your hips down', 'Lower slowly until your legs are almost straight'] },
  calf: { n: 'Standing calf raise', m: 'Calves', v: 'k67UjgvJdEk', c: ['Stand with the front of your feet on the edge of a step', 'Let your heels drop as low as they go and pause for 1 second', 'Rise as high as you can and pause again'] },
  plank: { n: 'Plank', m: 'Core', v: 'A2b2EmIg0dA', c: ['Elbows under your shoulders', 'Squeeze your bottom and tighten your stomach, as if someone is about to punch it', 'Stay in a straight line from head to heels, and keep breathing'] },
  incline: { n: 'Incline dumbbell press', m: 'Upper chest, shoulders, triceps', v: 'hChjZQhX1Ls', c: ['Bench at about 30 degrees, shoulder blades back', 'Lower to your upper chest, elbows about 45 degrees from your body', 'Press up over your shoulders'] },
  pullup: { n: 'Band assisted pull-up', m: 'Back, biceps', v: '4yE-XGDWJPg', c: ['Band under your knees or feet', 'Start hanging with straight arms, chest up', 'Pull until your chin is over the bar, then lower slowly'] },
  cablerow: { n: 'Seated cable row', m: 'Back', v: 'GZbfZ033f74', c: ['Sit tall, knees slightly bent', 'Pull the handle to your lower ribs and squeeze your shoulder blades together', 'Reach forward until you feel a stretch, without rounding your back'] },
  facepull: { n: 'Rope face pull', m: 'Shoulders, back', v: 'ljgqer1ZpXg', c: ['Rope at forehead height, thumbs towards you', 'Pull it to your face until your hands are beside your ears', 'Pause and squeeze the back of your shoulders'] },
  hammer: { n: 'Hammer curl', m: 'Biceps, forearms', v: 'zC3nLlEvin4', c: ['Hold the dumbbells with your thumbs up', 'Keep your elbows still and lift to your shoulders', 'Lower slowly'] },
  deadlift: { n: 'Deadlift', m: 'Hips, hamstrings, back', v: 'ntr64W6ZWB0', c: ['Bar over the middle of your feet, shins close to it', 'Grip the bar, chest up, and pull gently until it feels tight', 'Push the floor away with the bar close to your legs, and stand tall without leaning back'] },
  bss: { n: 'Bulgarian split squat', m: 'Thighs, hips', v: 'hiLF_pF3EJM', c: ['Top of your back foot on the bench, front foot a big step ahead', 'Drop the back knee straight down', 'Push up through the front heel'] },
  hipthrust: { n: 'Barbell hip thrust', m: 'Hips', v: 'pF17m_CXfL0', c: ['Upper back on the edge of the bench, padded bar over your hips', 'Chin down, push your hips up until your body is flat', 'Squeeze your bottom for 1 second at the top'] },
  knee: { n: 'Hanging knee raise', m: 'Abs', v: 'l7OroezzX9k', c: ['Hang with straight arms, shoulders pulled down', 'Bring your knees to your chest and curl your hips up', 'Lower slowly, without swinging'] },
};

/** An exercise in a session: key, sets, rep range, rest seconds, and 1 when it is a superset with the next one. */
export type Prescription = [key: string, sets: number, range: string, rest: number, superset?: 1];
/** The rows of a workout in groups: exercises done back to back (a superset) together, any other one alone. */
export function blocks(x: Prescription[]): Prescription[][] {
  const out: Prescription[][] = [];
  x.forEach((r, i) => (i && x[i - 1][4] === 1 ? out[out.length - 1].push(r) : out.push([r])));
  return out;
}
/** The groups as one list again. Every row goes straight on to the next one of its own group, and to no other. */
export const unblock = (g: Prescription[][]): Prescription[] =>
  g.flatMap((rows) => rows.map(([k, sets, range, rest], i): Prescription => (i < rows.length - 1 ? [k, sets, range, rest, 1] : [k, sets, range, rest])));
/** The rows without an exercise. A superset it was in goes on with the others, if two or more are left. */
export const dropRow = (x: Prescription[], k: string): Prescription[] => unblock(blocks(x).map((g) => g.filter((r) => r[0] !== k)).filter((g) => g.length));
/**
 * The rows with an exercise moved earlier (-1) or later (1): one place within its superset, and otherwise its whole
 * group past the whole next one, so a superset stays together and nothing gets in between. Null at the ends.
 */
export function moveRow(x: Prescription[], k: string, dir: -1 | 1): Prescription[] | null {
  const g = blocks(x),
    a = g.findIndex((rows) => rows.some((r) => r[0] === k)),
    rows = g[a],
    i = rows?.findIndex((r) => r[0] === k);
  if (rows?.[i + dir]) [rows[i], rows[i + dir]] = [rows[i + dir], rows[i]];
  else if (rows && g[a + dir]) [g[a], g[a + dir]] = [g[a + dir], rows];
  else return null;
  return unblock(g);
}
export const PROG: Record<string, { n: string; t: string; x: Prescription[] }> = {
  UA: { n: 'Upper body A', t: 'Chest and back, heavier', x: [['bench', 4, '5-8', 150], ['row', 4, '6-10', 120], ['ohp', 3, '8-12', 90], ['pulldown', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['pushdown', 2, '10-15', 60], ['curl', 2, '10-15', 60]] },
  LA: { n: 'Lower body A', t: 'Squats and legs', x: [['squat', 4, '5-8', 180], ['rdl', 3, '8-10', 120], ['legpress', 3, '10-15', 90], ['legcurl', 3, '10-15', 60], ['calf', 3, '10-15', 60], ['plank', 3, '30-45 s', 45]] },
  UB: { n: 'Upper body B', t: 'Chest and back, lighter', x: [['incline', 4, '8-12', 120], ['pullup', 3, '6-10', 120], ['cablerow', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['facepull', 3, '15-20', 60], ['hammer', 2, '10-15', 60], ['pushdown', 2, '12-15', 60]] },
  LB: { n: 'Lower body B', t: 'Deadlifts and legs', x: [['deadlift', 3, '4-6', 180], ['bss', 3, '8-12 each leg', 90], ['hipthrust', 3, '8-12', 90], ['legcurl', 2, '12-15', 60], ['knee', 3, '10-15', 60], ['calf', 3, '12-15', 60]] },
};
/**
 * What the built-in workouts, and one the person added, used to say they are. A saved plan holds these words, so
 * cleanProgramme() (src/state.ts) reads each as what it is called now, and the plan is still known as built in.
 */
export const OLD_WORDS = new Map([
  ['Strength', 'Chest and back, heavier'],
  ['Squat focus', 'Squats and legs'],
  ['Volume', 'Chest and back, lighter'],
  ['Hinge focus', 'Deadlifts and legs'],
  ['Squat and press', 'Squats and bench press'],
  ['Hinge and pull', 'Deadlifts and pulldowns'],
  ['Squat and push', 'Squats and push-ups'],
  ['Lunge and dip', 'Lunges and dips'],
  ['Your session', 'Your own workout'],
]);
/**
 * The names the workouts of the 4-day plan had while they were described in the old words. Read as the new ones only
 * together with an old description, so someone who types "Upper A" today keeps it.
 */
export const OLD_NAMES = new Map([
  ['Upper A', 'Upper body A'],
  ['Lower A', 'Lower body A'],
  ['Upper B', 'Upper body B'],
  ['Lower B', 'Lower body B'],
]);
export const ORDER = ['UA', 'LA', 'UB', 'LB'];
export const MAIN_LIFTS = ['bench', 'squat', 'deadlift', 'row', 'incline', 'ohp'];

// ---------- the person's own programme ----------
/** One session of a programme: a name, a focus line and its exercises. Same shape as a PROG value. */
export interface ProgSession { n: string; t: string; x: Prescription[] }
/** A training programme: the sessions by key, and the rotation order of those keys. */
export interface Programme {
  order: string[];
  s: Record<string, ProgSession>;
  /** The workout still to come after workout `after` was done, where moving them would have sent it to the back of the order (progMoveSession()). */
  next?: { k: string; after: string };
}

/** The built-in programme as a fresh copy, so editing it never touches PROG or ORDER. */
export const defaultProgramme = (): Programme => ({
  order: [...ORDER],
  s: Object.fromEntries(Object.entries(PROG).map(([k, v]) => [k, { n: v.n, t: v.t, x: v.x.map((x): Prescription => [...x]) }])),
});

/** Whether a programme is still exactly the built-in one (undefined counts as the default). */
export const sameAsDefault = (p: Programme | undefined): boolean => !p || JSON.stringify(p) === JSON.stringify(defaultProgramme());

/** A range as it is read, with the dash of a range: "5–8" for "5-8". What is saved, and what a box to type in holds, stays as typed. */
export const rangeText = (range: string): string => String(range).trim().replace(/(\d)\s*-\s*(?=\d)/g, '$1–');
/** Whether a range as typed is in time ("30-45 s", "45 sec", "1 min"): the exercise is held, not repeated. */
export const isTimed = (range: string) => /\d\s*(s|secs?|seconds?|mins?|minutes?)\b/i.test(String(range));
/**
 * The top of a range as typed, which a ticked set counts as when nothing else was: 8 for "5-8", 5 for "5", in seconds
 * for a hold. Null when it has no number ("as many as you can").
 */
export const topOfRange = (range: string): number | null => {
  const r = String(range),
    m = /(\d+)\s*(?:-|–|to)\s*(\d+)/i.exec(r) ?? /(\d+)/.exec(r);
  // The larger one: a plan saved before rangeIssue() can hold "12-8".
  return m ? Math.max(+m[1], +(m[2] ?? 0)) * (/\d\s*min/i.test(r) ? 60 : 1) || null : null;
};
/** More than this in one set is a slip of the finger, and would be a personal best nobody can beat: kilos, reps, seconds. */
export const MOST_KG = 1000,
  MOST_REPS = 1000,
  MOST_SECONDS = 3600;
/**
 * Whether a range as typed can be done and counted: "8-12", "10 each leg", "30-45 s", "12, 10, 8", or no number at all, said as
 * "as many as you can". Anything was taken: "12-8" and "5-8-10" stood on the card and were ticked as 8, "0" and "abc" as a
 * set without reps (27 December 2026).
 */
export function canDo(range: string): boolean {
  const r = String(range).trim(),
    most = isTimed(r) ? MOST_SECONDS : MOST_REPS;
  if (!/\d/.test(r)) return /^(as many|max|amrap|(un)?till? |to failure|failure)/i.test(r);
  const list = /^\d+(\s*,\s*\d+)+$/.test(r) ? r.split(',').map(Number) : null;
  if (list) return list.every((n) => n >= 1 && n <= most);
  const m = /^(?:[a-z]+\s+)*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\+?(?:\s*[\p{L}(][^\d]*)?$/iu.exec(r);
  return !!m && +m[1] >= 1 && (m[2] == null || +m[2] >= +m[1]) && (topOfRange(r) ?? 0) <= most;
}
/** Exercises held for time, by their name: the plank and the wall sit, and the person's own "Side plank" or "Dead hang" (not "Hang clean"). */
const HOLD = /\b(planks?|holds?|hangs?|wall sits?|l-?sits?)\s*(\(.*\))?$/i;
/** The row an exercise starts with when it is added, to change there: three sets of 8 to 12, or of a hold. */
export const newRow = (k: string, name: string): Prescription => (HOLD.test(name) ? [k, 3, '30-45 s', 60] : [k, 3, '8-12', 90]);
/** A row with another exercise in it. Sets, reps, rest and its superset stay, but a hold is never counted in reps, nor reps in seconds. */
export function swapRow(row: Prescription, k: string, name: string): Prescription {
  const out = [k, ...row.slice(1)] as Prescription,
    start = newRow(k, name)[2];
  if (isTimed(out[2]) !== isTimed(start)) out[2] = start;
  return out;
}
/** From more reps than this nobody can tell what could be lifted once: 20 light reps are endurance, and the formula made 17 kg of 10. */
const E1RM_REPS = 12;
/** The heaviest you could lift once, estimated from a set. One rep is that weight itself; more than 12 count as 12, so the estimate is never too high. */
export const e1rm = (kg: number, reps: number) => (reps === 1 ? kg : kg * (1 + Math.min(reps, E1RM_REPS) / 30));
/** Which of two sets was the better one: by that estimate, and at the same one by the reps past 12. */
export const liftScore = (kg: number, reps: number) => e1rm(kg, reps) + (kg * Math.max(0, reps - E1RM_REPS)) / 1e4;

// ---------- built-in plans for everyone (product plan, Phase 4) ----------

/**
 * Exercises for the home plan: no equipment, your own weight. Each has a real technique video (checked on 23 December
 * 2026: it may be shown in other apps, and plays in India and Australia) but no photo yet, so their drawing
 * (src/illustrations.ts) stands where the gym exercises have theirs. Muscles use the words src/muscles.ts knows, so
 * they count in sets per muscle.
 */
export const HOME_EX: Record<string, Exercise> = {
  pushup: { n: 'Push-up', m: 'Chest, triceps, shoulders', v: 'IODxDxX7oi4', c: ['Hands a little wider than your shoulders', 'Keep your body in one straight line and squeeze your bottom', 'Lower your chest until it is a fist away from the floor, then press up', 'Too hard? Put your hands on a bed or table'] },
  bwsquat: { n: 'Bodyweight squat', m: 'Thighs, hips', v: 'l83R5PblSMA', c: ['Feet as wide as your shoulders, toes slightly out', 'Sit back and down, knees over your toes', 'Go as low as you can with a flat back, then stand tall'] },
  revlunge: { n: 'Reverse lunge', m: 'Thighs, hips', v: 'xrPteyQLGAo', c: ['Step one foot back and drop the back knee towards the floor', 'Keep your front shin upright', 'Push through the front heel to stand, and hold a wall if you need balance'] },
  bridge: { n: 'Hip bridge', m: 'Hips, hamstrings', v: 'OUgsJ8-Vi0E', c: ['Lie on your back, knees bent, feet flat', 'Push through your heels and lift your hips until your body is straight', 'Squeeze your bottom for 1 second at the top'] },
  chairdip: { n: 'Chair dip', m: 'Triceps, chest', v: 'rjdpMVtMehw', c: ['Hands on the edge of a steady chair, fingers forward', 'Lower until your elbows are at about 90 degrees', 'Press back up. Bend your knees to make it easier'] },
  superman: { n: 'Superman', m: 'Lower back, hips', v: 'z6PJMT2y8GQ', c: ['Lie face down, arms reaching forward', 'Lift arms, chest and legs a little off the floor', 'Hold for 2 seconds, then lower slowly'] },
  wallsit: { n: 'Wall sit', m: 'Thighs, hips', v: 'JaZNYM3zAP0', c: ['Back flat against a wall', 'Slide down until your knees are at about 90 degrees', 'Keep breathing, and stand up when you can’t keep the position'] },
};

/** Every exercise the app knows, for picking one, matching a name and finding others for the same muscles. */
export const LIB: Record<string, Exercise> = { ...EX, ...HOME_EX };
/** Exercises of the gym list done with your own weight, unless some is added. */
export const OWN_WEIGHT = ['pullup', 'knee', 'calf', 'bss', 'plank'];

export type PlanId = 'gym4' | 'gym3' | 'home';
/** The built-in plans a person can choose on the Train tab: what each is called, what you do in it, and who it suits. */
export const PLANS: Record<PlanId, { name: string; about: string; who: string }> = {
  gym4: { name: 'Gym, 4 days', about: 'Upper body one day, legs the next', who: 'if you know the gym' },
  gym3: { name: 'Gym, 3 days', about: 'Your whole body each time', who: 'for beginners' },
  home: { name: 'Home, no equipment', about: 'Uses only your body, about 25 minutes', who: '' },
};
/** The days a plan is meant for (Monday 0). The home plan fits any number of them. */
export const PLAN_DAYS: Partial<Record<PlanId, number[]>> = { gym4: [0, 1, 3, 4], gym3: [0, 2, 4] };
const GYM3: Programme = {
  order: ['FA', 'FB'],
  s: {
    FA: { n: 'Full body A', t: 'Squats and bench press', x: [['squat', 3, '6-10', 150], ['bench', 3, '6-10', 120], ['row', 3, '8-12', 90], ['ohp', 2, '10-12', 90], ['plank', 3, '30-45 s', 45]] },
    FB: { n: 'Full body B', t: 'Deadlifts and pulldowns', x: [['rdl', 3, '8-10', 120], ['incline', 3, '8-12', 90], ['pulldown', 3, '10-12', 90], ['legpress', 3, '10-15', 90], ['curl', 2, '10-15', 60]] },
  },
};
const HOME: Programme = {
  order: ['HA', 'HB'],
  s: {
    HA: { n: 'Home A', t: 'Squats and push-ups', x: [['bwsquat', 3, '10-20', 60], ['pushup', 3, '5-15', 60], ['bridge', 3, '12-20', 45], ['superman', 3, '10-15', 45], ['plank', 3, '20-40 s', 45]] },
    HB: { n: 'Home B', t: 'Lunges and dips', x: [['revlunge', 3, '8-12 each leg', 60], ['chairdip', 3, '8-15', 60], ['wallsit', 3, '30-45 s', 45], ['calf', 3, '15-20', 45], ['pushup', 2, '5-15', 60]] },
  },
};
const copyProgramme = (p: Programme): Programme => ({ order: [...p.order], s: Object.fromEntries(Object.entries(p.s).map(([k, v]) => [k, { n: v.n, t: v.t, x: v.x.map((x): Prescription => [...x]) }])) });
/** A fresh copy of a built-in plan, so choosing one never shares its lists with the template. */
export const planProgramme = (id: PlanId): Programme => (id === 'gym4' ? defaultProgramme() : copyProgramme(id === 'gym3' ? GYM3 : HOME));
/** Which built-in plan a programme still is exactly, or null when the person has changed it. Undefined is the 4-day gym. */
export function planIdOf(p: Programme | undefined): PlanId | null {
  if (!p) return 'gym4';
  const j = JSON.stringify(p);
  return (['gym4', 'gym3', 'home'] as PlanId[]).find((id) => JSON.stringify(planProgramme(id)) === j) ?? null;
}
