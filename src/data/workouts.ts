export interface Exercise { n: string; m: string; v: string; c: string[] }

/** v = YouTube video id for the technique demo; demo photos live in public/demos/<key>.jpg */
export const EX: Record<string, Exercise> = {
  bench: { n: 'Barbell bench press', m: 'Chest, triceps, front delts', v: 'vcBig73ojpE', c: ['Eyes under the bar, shoulder blades pinched back and down', 'Feet planted, slight arch, grip just outside shoulder width', 'Lower to your lower chest with elbows about 45 degrees, press up and slightly back'] },
  row: { n: 'Bent over barbell row', m: 'Upper back, lats, biceps', v: 'rqTOAM8WoeM', c: ['Hinge to about 45 degrees with a flat back', 'Pull the bar to your belly button, driving elbows back', 'No hip heave; lower it under control'] },
  ohp: { n: 'Seated dumbbell shoulder press', m: 'Shoulders, triceps', v: 'qEwKCR5JCog', c: ['Bench upright, back flat against the pad', 'Start with the dumbbells at ear height, elbows slightly forward', 'Press up without clashing the bells; keep the ribs down'] },
  pulldown: { n: 'Lat pulldown', m: 'Lats, upper back, biceps', v: 'SALxEARiMkw', c: ['Thighs locked under the pads, slight lean back', 'Drive your elbows down to your sides, bar to upper chest', 'Let it rise slowly to a full stretch'] },
  lateral: { n: 'Dumbbell lateral raise', m: 'Side delts', v: '-hyAJdSFzT4', c: ['Slight forward lean, soft elbows', 'Lead with the elbows out to shoulder height', 'Lower slowly; no swinging'] },
  pushdown: { n: 'Rope triceps pushdown', m: 'Triceps', v: 'vB5OHsJ3EME', c: ['Elbows pinned to your sides', 'Push down and spread the rope at the bottom', 'Let the forearms come up to about 90 degrees, then repeat'] },
  curl: { n: 'Dumbbell biceps curl', m: 'Biceps', v: 'XE_pHwbst04', c: ['Elbows stay by your sides', 'Curl up and turn the little finger up at the top', 'Take 2 to 3 seconds to lower'] },
  squat: { n: 'Barbell back squat', m: 'Quads, glutes, adductors', v: 'gcNh17Ckjgg', c: ['Bar on your upper back, big breath, brace hard', 'Sit down between your heels, knees track over your toes', 'Reach at least parallel, then drive the floor away'] },
  rdl: { n: 'Romanian deadlift', m: 'Hamstrings, glutes, lower back', v: '7j-2w4-P14I', c: ['Soft knees, push your hips straight back', 'Bar slides down your thighs, back stays flat', 'Stop at a strong hamstring stretch, squeeze glutes to stand'] },
  legpress: { n: 'Leg press', m: 'Quads, glutes', v: 'K5n2vg3oZa4', c: ['Feet shoulder width, middle of the platform', 'Lower until your hips start to lift off the pad, no further', 'Press through the whole foot; never snap the knees locked'] },
  legcurl: { n: 'Lying leg curl', m: 'Hamstrings', v: '5xR8tvg4-yM', c: ['Pad just above the heels, knees just off the bench edge', 'Curl hard while keeping hips down', 'Lower slowly to almost straight'] },
  calf: { n: 'Standing calf raise', m: 'Calves', v: 'k67UjgvJdEk', c: ['Balls of the feet on the edge', 'Full stretch at the bottom, pause 1 second', 'Rise as high as you can, pause again'] },
  plank: { n: 'Plank', m: 'Core', v: 'A2b2EmIg0dA', c: ['Elbows under shoulders', 'Squeeze glutes and brace like you are about to take a punch', 'Straight line from head to heels; keep breathing'] },
  incline: { n: 'Incline dumbbell press', m: 'Upper chest, shoulders, triceps', v: 'hChjZQhX1Ls', c: ['Bench at about 30 degrees, shoulder blades back', 'Lower to your upper chest with elbows about 45 degrees', 'Press up over your shoulders'] },
  pullup: { n: 'Band assisted pull-up', m: 'Lats, upper back, biceps', v: '4yE-XGDWJPg', c: ['Band under your knees or feet', 'Start from a dead hang with your chest up', 'Pull until your chin clears the bar, lower under control'] },
  cablerow: { n: 'Seated cable row', m: 'Mid back, lats', v: 'GZbfZ033f74', c: ['Sit tall with a slight knee bend', 'Pull the handle to your lower ribs and squeeze the shoulder blades', 'Reach forward for a stretch without slumping'] },
  facepull: { n: 'Rope face pull', m: 'Rear delts, upper back', v: 'ljgqer1ZpXg', c: ['Rope at forehead height, thumbs toward you', 'Pull to your face, hands finishing beside your ears', 'Pause and squeeze the back of the shoulders'] },
  hammer: { n: 'Hammer curl', m: 'Biceps, forearms', v: 'zC3nLlEvin4', c: ['Neutral grip, thumbs up', 'Elbows still, curl to the shoulder', 'Lower under control'] },
  deadlift: { n: 'Deadlift', m: 'Glutes, hamstrings, back', v: 'ntr64W6ZWB0', c: ['Bar over mid foot, shins close', 'Grip, chest up, pull the slack out of the bar', 'Push the floor away, bar stays on your legs, stand tall without leaning back'] },
  bss: { n: 'Bulgarian split squat', m: 'Quads, glutes', v: 'hiLF_pF3EJM', c: ['Rear foot laces on the bench, front foot a big step out', 'Drop the back knee straight down', 'Drive up through the front heel'] },
  hipthrust: { n: 'Barbell hip thrust', m: 'Glutes', v: 'pF17m_CXfL0', c: ['Upper back on the bench edge, padded bar over your hips', 'Chin tucked, drive hips up to a flat line', 'Squeeze the glutes for 1 second at the top'] },
  knee: { n: 'Hanging knee raise', m: 'Abs, hip flexors', v: 'l7OroezzX9k', c: ['Dead hang with active shoulders', 'Bring knees to chest and curl the pelvis up', 'Lower slowly with no swing'] },
};

/** [exercise, sets, rep range, rest seconds] */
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
  UA: { n: 'Upper A', t: 'Strength', x: [['bench', 4, '5-8', 150], ['row', 4, '6-10', 120], ['ohp', 3, '8-12', 90], ['pulldown', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['pushdown', 2, '10-15', 60], ['curl', 2, '10-15', 60]] },
  LA: { n: 'Lower A', t: 'Squat focus', x: [['squat', 4, '5-8', 180], ['rdl', 3, '8-10', 120], ['legpress', 3, '10-15', 90], ['legcurl', 3, '10-15', 60], ['calf', 3, '10-15', 60], ['plank', 3, '30-45 s', 45]] },
  UB: { n: 'Upper B', t: 'Volume', x: [['incline', 4, '8-12', 120], ['pullup', 3, '6-10', 120], ['cablerow', 3, '10-12', 90], ['lateral', 3, '12-20', 60], ['facepull', 3, '15-20', 60], ['hammer', 2, '10-15', 60], ['pushdown', 2, '12-15', 60]] },
  LB: { n: 'Lower B', t: 'Hinge focus', x: [['deadlift', 3, '4-6', 180], ['bss', 3, '8-12 each leg', 90], ['hipthrust', 3, '8-12', 90], ['legcurl', 2, '12-15', 60], ['knee', 3, '10-15', 60], ['calf', 3, '12-15', 60]] },
};
export const ORDER = ['UA', 'LA', 'UB', 'LB'];
export const MAIN_LIFTS = ['bench', 'squat', 'deadlift', 'row', 'incline', 'ohp'];

// ---------- the person's own programme ----------
/** One session of a programme: a name, a focus line and its exercises. Same shape as a PROG value. */
export interface ProgSession { n: string; t: string; x: Prescription[] }
/** A training programme: the sessions by key, and the rotation order of those keys. */
export interface Programme { order: string[]; s: Record<string, ProgSession> }

/** The built-in programme as a fresh copy, so editing it never touches PROG or ORDER. */
export const defaultProgramme = (): Programme => ({
  order: [...ORDER],
  s: Object.fromEntries(Object.entries(PROG).map(([k, v]) => [k, { n: v.n, t: v.t, x: v.x.map((x): Prescription => [...x]) }])),
});

/** Whether a programme is still exactly the built-in one (undefined counts as the default). */
export const sameAsDefault = (p: Programme | undefined): boolean => !p || JSON.stringify(p) === JSON.stringify(defaultProgramme());

/** Whether a range as typed is in time ("30-45 s", "45 sec", "1 min"): the exercise is held, not repeated. */
export const isTimed = (range: string) => /\d\s*(s|secs?|seconds?|mins?|minutes?)\b/i.test(String(range));
/**
 * The top of a range as typed, which a ticked set counts as when nothing else was: 8 for "5-8", 5 for "5", in seconds
 * for a hold. Null when it has no number ("as many as you can").
 */
export const topOfRange = (range: string): number | null => {
  const r = String(range),
    m = /\d+\s*(?:-|–|to)\s*(\d+)/i.exec(r) ?? /(\d+)/.exec(r);
  return m ? +m[1] * (/\d\s*min/i.test(r) ? 60 : 1) : null;
};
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
/** The heaviest you could lift once, estimated from a set. One rep is that weight itself. */
export const e1rm = (kg: number, reps: number) => (reps === 1 ? kg : kg * (1 + reps / 30));

// ---------- built-in plans for everyone (product plan, Phase 4) ----------

/**
 * Exercises for the home plan: no equipment, your own weight. They have no demo photo or video (no video link is
 * made up), so the workout card shows their drawing from the kind of movement (exVisual() in src/illustrations.ts)
 * with these cues. Muscles use the words src/muscles.ts knows, so they count in sets per muscle.
 */
export const HOME_EX: Record<string, Exercise> = {
  pushup: { n: 'Push-up', m: 'Chest, triceps, front delts', v: '', c: ['Hands a little wider than your shoulders', 'Body in one straight line: squeeze your glutes', 'Chest down to a fist from the floor, then press up', 'Too hard? Put your hands on a bed or table'] },
  bwsquat: { n: 'Bodyweight squat', m: 'Quads, glutes', v: '', c: ['Feet shoulder width, toes slightly out', 'Sit back and down, knees over your toes', 'Go as low as you can with a flat back, then stand tall'] },
  revlunge: { n: 'Reverse lunge', m: 'Quads, glutes', v: '', c: ['Step one foot back and drop the back knee towards the floor', 'Front shin stays upright', 'Push through the front heel to stand; hold a wall for balance if you need'] },
  bridge: { n: 'Glute bridge', m: 'Glutes, hamstrings', v: '', c: ['Lie on your back, knees bent, feet flat', 'Push through your heels and lift your hips to a straight line', 'Squeeze your glutes for a second at the top'] },
  chairdip: { n: 'Chair dip', m: 'Triceps, chest', v: '', c: ['Hands on the edge of a steady chair, fingers forward', 'Lower until your elbows reach about 90 degrees', 'Press back up; bend your knees to make it easier'] },
  superman: { n: 'Superman', m: 'Lower back, glutes', v: '', c: ['Lie face down, arms reaching forward', 'Lift arms, chest and legs a little off the floor', 'Hold 2 seconds, lower slowly'] },
  wallsit: { n: 'Wall sit', m: 'Quads, glutes', v: '', c: ['Back flat against a wall', 'Slide down until your knees are about 90 degrees', 'Keep breathing; stand up when your form slips'] },
};

/** Every exercise the app knows, for picking one, matching a name and finding others for the same muscles. */
export const LIB: Record<string, Exercise> = { ...EX, ...HOME_EX };
/** Exercises of the gym list done with your own weight, unless some is added. */
export const OWN_WEIGHT = ['pullup', 'knee', 'calf', 'bss', 'plank'];

export type PlanId = 'gym4' | 'gym3' | 'home';
/** The built-in plans a person can choose on the Train tab: what each is called and who it suits. */
export const PLANS: Record<PlanId, { name: string; about: string }> = {
  gym4: { name: 'Gym, 4 days', about: 'Upper and lower body, for lifters with some experience' },
  gym3: { name: 'Gym, 3 days', about: 'Full body, two workouts in turn, for beginners' },
  home: { name: 'Home, no equipment', about: 'Full body with your own weight, about 25 minutes' },
};
/** The days a plan is meant for (Monday 0). The home plan fits any number of them. */
export const PLAN_DAYS: Partial<Record<PlanId, number[]>> = { gym4: [0, 1, 3, 4], gym3: [0, 2, 4] };
const GYM3: Programme = {
  order: ['FA', 'FB'],
  s: {
    FA: { n: 'Full body A', t: 'Squat and press', x: [['squat', 3, '6-10', 150], ['bench', 3, '6-10', 120], ['row', 3, '8-12', 90], ['ohp', 2, '10-12', 90], ['plank', 3, '30-45 s', 45]] },
    FB: { n: 'Full body B', t: 'Hinge and pull', x: [['rdl', 3, '8-10', 120], ['incline', 3, '8-12', 90], ['pulldown', 3, '10-12', 90], ['legpress', 3, '10-15', 90], ['curl', 2, '10-15', 60]] },
  },
};
const HOME: Programme = {
  order: ['HA', 'HB'],
  s: {
    HA: { n: 'Home A', t: 'Squat and push', x: [['bwsquat', 3, '10-20', 60], ['pushup', 3, '5-15', 60], ['bridge', 3, '12-20', 45], ['superman', 3, '10-15', 45], ['plank', 3, '20-40 s', 45]] },
    HB: { n: 'Home B', t: 'Lunge and dip', x: [['revlunge', 3, '8-12 each leg', 60], ['chairdip', 3, '8-15', 60], ['wallsit', 3, '30-45 s', 45], ['calf', 3, '15-20', 45], ['pushup', 2, '5-15', 60]] },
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
