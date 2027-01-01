// The names people have for exercises. Until 29 December 2026 the search knew the 74 exercises with an animation and nothing else: “push ups”,
// “skull crusher”, “shrugs”, “running” and thirty more very common names found nothing, and an exercise of one's own never counted for a muscle.
import { hasKey } from '../util';
import type { Gear } from './moves';
import { LIB } from './workouts';

/** Common names in other apps, and in people's own words, for the exercises the app shows how to do. */
export const ALIAS: Record<string, string> = Object.fromEntries(
  Object.entries({
    bench: ['bench press (barbell)', 'bench press', 'barbell bench press', 'flat barbell bench press', 'flat bench press', 'flat bench'],
    incline: ['incline bench press (dumbbell)', 'incline dumbbell bench press', 'incline press (dumbbell)'],
    ohp: ['shoulder press (dumbbell)', 'seated shoulder press (dumbbell)', 'overhead press (dumbbell)', 'seated overhead press (dumbbell)', 'dumbbell shoulder press', 'shoulder press', 'dumbbell overhead press', 'seated dumbbell press'],
    pushdown: ['triceps pushdown (cable - rope)', 'triceps rope pushdown', 'triceps pushdown', 'tricep pushdown', 'rope pushdown'],
    row: ['bent over row (barbell)', 'barbell row', 'bent over row', 'barbell bent over row'],
    pulldown: ['lat pulldown (cable)', 'lat pulldown (machine)', 'lat pull down'],
    cablerow: ['seated row (cable)', 'seated cable row - v grip (cable)', 'seated cable row - bar grip', 'cable row', 'seated row'],
    pullup: ['pull up (band)', 'pull up (band assisted)', 'band pull up'],
    facepull: ['face pull (cable)', 'face pull'],
    lateral: ['lateral raise (dumbbell)', 'lateral raise', 'side lateral raise', 'side raise', 'dumbbell side raise'],
    curl: ['bicep curl (dumbbell)', 'biceps curl (dumbbell)', 'dumbbell curl', 'dumbbell bicep curl', 'bicep curl', 'biceps curl'],
    hammer: ['hammer curl (dumbbell)'],
    squat: ['squat (barbell)', 'back squat (barbell)', 'back squat', 'barbell squat', 'full squat'],
    deadlift: ['deadlift (barbell)', 'barbell deadlift', 'conventional deadlift'],
    rdl: ['romanian deadlift (barbell)', 'barbell romanian deadlift', 'rdl'],
    legpress: ['leg press (machine)', 'leg press horizontal (machine)', 'seated leg press (machine)'],
    legcurl: ['lying leg curl (machine)', 'leg curl', 'hamstring curl', 'leg curl machine'],
    calf: ['standing calf raise (machine)', 'standing calf raise (bodyweight)', 'calf raise', 'heel raise'],
    plank: ['front plank', 'forearm plank', 'elbow plank'],
    knee: ['knee raise', 'captains chair', 'hanging knee tuck'],
    hipthrust: ['hip thrust (barbell)', 'hip thrust'],
    bss: ['bulgarian split squat (dumbbell)', 'split squat (bulgarian)', 'split squat'],
    pushup: ['push up', 'press up'],
    bwsquat: ['squat (bodyweight)', 'air squat', 'free squat'],
    revlunge: ['reverse lunge (bodyweight)'],
    bridge: ['glute bridge', 'glute bridge (bodyweight)'],
    chairdip: ['bench dip', 'tricep dip', 'triceps dip'],
    wallsit: ['wall squat'],
    goblet: ['goblet squat (kettlebell)', 'goblet squat (dumbbell)'],
    dbbench: ['bench press (dumbbell)', 'dumbbell press', 'flat dumbbell press', 'dumbbell chest press'],
    dbfloor: ['floor press (dumbbell)'],
    dbrow: ['dumbbell row', 'bent over one arm row (dumbbell)', 'one arm row', 'single arm dumbbell row', 'single arm row'],
    dbrdl: ['romanian deadlift (dumbbell)', 'dumbbell rdl'],
    dblunge: ['lunge (dumbbell)', 'reverse lunge (dumbbell)', 'dumbbell reverse lunge'],
    dbfly: ['chest fly (dumbbell)', 'dumbbell fly', 'dumbbell flyes', 'dumbbell flies'],
    frontraise: ['front raise (dumbbell)', 'front raise'],
    revfly: ['reverse fly (dumbbell)', 'rear delt reverse fly (dumbbell)', 'rear delt fly', 'reverse fly', 'reverse flies', 'rear delt raise', 'bent over lateral raise'],
    ohext: ['triceps extension (dumbbell)', 'overhead dumbbell extension', 'overhead extension', 'tricep extension', 'triceps extension'],
    stepup: ['dumbbell step up', 'box step up'],
    swing: ['kettlebell swings', 'russian kettlebell swing'],
    frontsquat: ['front squat (barbell)', 'barbell front squat'],
    barpress: ['overhead press (barbell)', 'overhead press', 'military press', 'standing military press', 'barbell shoulder press', 'strict press', 'ohp'],
    closegrip: ['bench press - close grip (barbell)', 'close grip bench', 'close-grip barbell bench press'],
    barcurl: ['bicep curl (barbell)', 'biceps curl (barbell)', 'barbell bicep curl', 'barbell biceps curl'],
    sumo: ['sumo deadlift (barbell)'],
    chestpress: ['chest press (machine)', 'chest press machine', 'seated chest press (machine)', 'chest press'],
    pecdeck: ['chest fly (machine)', 'pec deck', 'pec deck fly', 'pec fly', 'butterfly', 'butterfly (pec deck)', 'chest fly machine', 'machine fly'],
    cablefly: ['cable fly', 'cable crossover', 'cable fly crossovers', 'chest fly (cable)'],
    legext: ['leg extension (machine)', 'leg extension machine', 'quad extension', 'knee extension'],
    seatedcalf: ['seated calf raise (machine)', 'seated calf raise (plate loaded)'],
    hacksquat: ['hack squat (machine)', 'hack squat machine'],
    abductor: ['hip abductor (machine)', 'hip abduction (machine)', 'hip abduction', 'abductor machine', 'outer thigh machine'],
    straightarm: ['straight arm lat pulldown (cable)', 'straight arm lat pulldown', 'lat prayer'],
    cablecrunch: ['kneeling cable crunch', 'crunch (cable)', 'cable crunch (rope)'],
    backext: ['back extension (hyperextension)', 'hyperextension', 'back extension (machine)', '45 degree back extension', 'roman chair'],
    kneepushup: ['push up (knees)', 'kneeling push up', 'knee push up'],
    highpushup: ['incline push up', 'incline pushup', 'chair push up', 'push up on a chair', 'wall push up'],
    pike: ['pike pushup'],
    chinup: ['chin up (bodyweight)'],
    fullpullup: ['pull up (bodyweight)', 'pull up', 'pullup'],
    crunch: ['ab crunch', 'crunch (bodyweight)', 'crunches', 'abdominal crunch'],
    legraise: ['leg raise', 'lying leg raises'],
    jack: ['jumping jacks', 'star jump'],
    onebridge: ['single leg glute bridge', 'one leg glute bridge', 'single leg hip bridge', 'single leg hip thrust'],
    dand: ['dand', 'dands', 'hindu push up', 'hindu pushup'],
    baithak: ['baithak', 'bethak', 'uthak baithak', 'hindu squat', 'baithaks'],
    bandrow: ['seated row (band)', 'resistance band row', 'seated band row'],
    bandapart: ['band pullaparts', 'band pull aparts', 'resistance band pull apart'],
  }).flatMap(([k, names]) => names.map((n) => [n, k])),
);

/** `other`: something the choice of equipment does not have, like a box or an ab wheel. */
type Needs = Gear | 'other';
export interface Common { n: string; /** The muscles, the main one first, in the words of src/muscles.ts, and “Forearms” and “Shins”, which count for none of its groups. */ m: string; gear: Needs[]; also: string[] }
const c = (n: string, m: string, gear: string, also = ''): Common => ({ n, m, gear: (gear ? gear.split(' ') : []) as Needs[], also: also ? also.split(', ') : [] });
/**
 * Exercises people look for that the app has no animation and no steps for. The search finds them, and logged they are an exercise of
 * one's own under this name. The other names are the same exercise under another name, never one that is only like it.
 */
export const COMMON: readonly Common[] = [
  // Forearms
  c('Wrist curl', 'Forearms', 'dumbbells barbell', 'forearm curl, seated wrist curl'),
  c('Reverse wrist curl', 'Forearms', 'dumbbells barbell'),
  // Chest
  c('Incline barbell press', 'Upper chest, shoulders, triceps', 'barbell bench', 'incline bench press, incline barbell bench press, incline bench press (barbell)'),
  c('Decline bench press', 'Chest, triceps', 'barbell bench', 'decline press, decline barbell bench press, decline bench press (barbell)'),
  c('Decline dumbbell press', 'Chest, triceps', 'dumbbells bench', 'decline bench press (dumbbell)'),
  c('Smith machine bench press', 'Chest, triceps, shoulders', 'machine', 'bench press (smith machine), smith bench press'),
  c('Incline machine press', 'Upper chest, shoulders, triceps', 'machine', 'incline chest press, incline chest press (machine)'),
  c('Incline dumbbell fly', 'Upper chest', 'dumbbells bench', 'incline chest fly (dumbbell), incline fly'),
  c('Dumbbell pullover', 'Chest, back', 'dumbbells bench', 'pullover, pull over, pullover (dumbbell)'),
  c('Dip', 'Chest, triceps, shoulders', 'other', 'chest dip, parallel bar dip, bar dip, triceps dip (bodyweight), weighted dip'),
  c('Diamond push-up', 'Triceps, chest', '', 'close grip push up, triangle push up, narrow push up'),
  c('Wide push-up', 'Chest, shoulders', '', 'wide grip push up'),
  c('Decline push-up', 'Chest, shoulders, triceps', 'chair', 'feet raised push up'),
  // Back
  c('T-bar row', 'Back, biceps', 'barbell', 'tbar row, t bar row, landmine row'),
  c('Pendlay row', 'Back, biceps', 'barbell', 'pendlay row (barbell)'),
  c('Machine row', 'Back, biceps', 'machine', 'seated machine row, seated row (machine), row machine, iso lateral row'),
  c('Chest supported row', 'Back, biceps', 'dumbbells bench', 'incline dumbbell row, seal row, chest supported dumbbell row'),
  c('Inverted row', 'Back, biceps', 'bar', 'australian pull up, body row, bodyweight row'),
  c('Renegade row', 'Back, core', 'dumbbells'),
  c('One arm cable row', 'Back, biceps', 'cable', 'single arm cable row'),
  c('Close grip pulldown', 'Back, biceps', 'cable', 'v bar pulldown, reverse grip pulldown, underhand pulldown, close grip lat pulldown'),
  c('Assisted pull-up machine', 'Back, biceps', 'machine', 'assisted pull up, machine assisted pull up, pull up (assisted)'),
  c('Muscle-up', 'Back, chest, triceps', 'bar'),
  c('Rack pull', 'Back, hips, hamstrings', 'barbell', 'rack deadlift, block pull'),
  c('Dead hang', 'Forearms, back', 'bar', 'bar hang, hanging'),
  c('Shrug', 'Upper back', 'dumbbells barbell', 'dumbbell shrug, barbell shrug, shrug (dumbbell), shrug (barbell), shoulder shrug'),
  // Shoulders
  c('Arnold press', 'Shoulders, triceps', 'dumbbells', 'arnold press (dumbbell), arnold dumbbell press'),
  c('Machine shoulder press', 'Shoulders, triceps', 'machine', 'shoulder press machine, seated shoulder press (machine), shoulder press (machine plates)'),
  c('Upright row', 'Shoulders, upper back', 'barbell dumbbells cable', 'upright row (barbell), barbell upright row, dumbbell upright row'),
  c('Cable lateral raise', 'Shoulders', 'cable', 'lateral raise (cable), cable side raise, single arm lateral raise (cable)'),
  c('Machine lateral raise', 'Shoulders', 'machine', 'lateral raise (machine), lateral raise machine'),
  c('Reverse pec deck', 'Shoulders, back', 'machine', 'rear delt machine, rear delt fly machine, reverse fly machine, rear delt reverse fly (machine)'),
  c('Cable rear delt fly', 'Shoulders, back', 'cable', 'cable reverse fly, rear delt reverse fly (cable)'),
  c('Push press', 'Shoulders, triceps, thighs', 'barbell'),
  c('Landmine press', 'Shoulders, chest, triceps', 'barbell'),
  c('Handstand push-up', 'Shoulders, triceps', ''),
  c('External rotation', 'Shoulders', 'band cable', 'rotator cuff, band external rotation, cable external rotation, shoulder external rotation'),
  // Biceps
  c('Preacher curl', 'Biceps', 'barbell dumbbells machine', 'preacher curl (barbell), preacher curl (dumbbell), preacher curl (machine), scott curl'),
  c('Concentration curl', 'Biceps', 'dumbbells', 'concentration curl (dumbbell)'),
  c('Incline dumbbell curl', 'Biceps', 'dumbbells bench', 'seated incline curl (dumbbell), incline curl'),
  c('Cable curl', 'Biceps', 'cable', 'bicep curl (cable), cable bicep curl, cable biceps curl'),
  c('Machine biceps curl', 'Biceps', 'machine', 'bicep curl (machine), bicep curl machine, biceps curl machine, curl machine'),
  c('EZ bar curl', 'Biceps', 'barbell', 'ez curl, z bar curl, zig zag bar curl'),
  c('Spider curl', 'Biceps', 'dumbbells barbell bench'),
  c('Reverse curl', 'Forearms, biceps', 'barbell dumbbells', 'reverse curl (barbell), reverse barbell curl'),
  // Triceps
  c('Skull crusher', 'Triceps', 'barbell dumbbells bench', 'skullcrusher, skullcrusher (barbell), skullcrusher (dumbbell), lying triceps extension, lying tricep extension'),
  c('French press', 'Triceps', 'barbell dumbbells', 'seated french press'),
  c('Triceps kickback', 'Triceps', 'dumbbells', 'triceps kickback (dumbbell), tricep kickback, dumbbell kickback'),
  c('Straight bar pushdown', 'Triceps', 'cable', 'bar pushdown, v bar pushdown, triceps pressdown, triceps pushdown (bar)'),
  c('Cable overhead triceps extension', 'Triceps', 'cable', 'overhead triceps extension (cable), overhead rope extension, cable overhead extension'),
  c('Triceps dip machine', 'Triceps, chest', 'machine', 'dip machine, seated dip machine, tricep dip machine'),
  // Thighs
  c('Smith machine squat', 'Thighs, hips', 'machine', 'squat (smith machine), smith squat'),
  c('Sumo squat', 'Thighs, hips', 'dumbbells kettlebell', 'plie squat, dumbbell sumo squat'),
  c('Box squat', 'Thighs, hips', 'barbell'),
  c('Pistol squat', 'Thighs, hips', '', 'one leg squat, single leg squat'),
  c('Jump squat', 'Thighs, hips, calves', '', 'squat jump, jumping squat'),
  c('Box jump', 'Thighs, hips, calves', 'other'),
  c('Overhead squat', 'Thighs, shoulders, core', 'barbell'),
  c('Walking lunge', 'Thighs, hips', '', 'forward lunge, walking lunge (dumbbell), dumbbell walking lunge'),
  c('Side lunge', 'Thighs, hips', '', 'lateral lunge'),
  c('Curtsy lunge', 'Hips, thighs', ''),
  c('Smith machine lunge', 'Thighs, hips', 'machine', 'smith lunge'),
  c('Hip adduction machine', 'Thighs', 'machine', 'hip adductor (machine), hip adduction (machine), hip adduction, adductor machine, adductor, inner thigh machine'),
  c('Trap bar deadlift', 'Hips, thighs, back', 'barbell', 'deadlift (trap bar), hex bar deadlift'),
  // Hamstrings
  c('Seated leg curl', 'Hamstrings', 'machine', 'seated leg curl (machine), seated hamstring curl'),
  c('Nordic curl', 'Hamstrings', '', 'nordic hamstring curl'),
  c('Stiff leg deadlift', 'Hamstrings, hips, lower back', 'barbell', 'stiff legged deadlift, straight leg deadlift, stiff leg deadlift (barbell)'),
  c('One leg Romanian deadlift', 'Hamstrings, hips', 'dumbbells', 'single leg romanian deadlift, single leg romanian deadlift (dumbbell), single leg rdl, single leg deadlift, one leg deadlift'),
  c('Good morning', 'Hamstrings, hips, lower back', 'barbell', 'good morning (barbell)'),
  c('Ball leg curl', 'Hamstrings, hips', 'other', 'swiss ball leg curl, stability ball curl'),
  // Hips
  c('Cable kickback', 'Hips, hamstrings', 'cable', 'glute kickback, cable glute kickback, glute kickback (machine), standing cable glute kickback'),
  c('Machine hip thrust', 'Hips, hamstrings', 'machine', 'hip thrust (machine), hip thrust machine, hip thrust (smith machine), smith machine hip thrust'),
  c('Cable pull through', 'Hips, hamstrings', 'cable', 'pull through'),
  c('Donkey kick', 'Hips', '', 'glute kickback on floor'),
  c('Fire hydrant', 'Hips', ''),
  c('Clamshell', 'Hips', '', 'clam shell, clam'),
  c('Side leg raise', 'Hips', '', 'lying side leg raise, side lying leg raise, side leg lift, standing side leg raise'),
  c('Frog pump', 'Hips', ''),
  c('Band side walk', 'Hips', 'band', 'lateral band walk, monster walk, banded side walk'),
  // Calves
  c('One leg calf raise', 'Calves', '', 'single leg calf raise, single leg standing calf raise'),
  c('Calf press on the leg press', 'Calves', 'machine', 'calf press (machine), calf press, leg press calf raise'),
  c('Donkey calf raise', 'Calves', 'machine'),
  c('Tibialis raise', 'Shins', '', 'tib raise, shin raise'),
  // Core
  c('Sit-up', 'Core', '', 'sit up (bodyweight)'),
  c('Decline sit-up', 'Core', 'bench', 'decline crunch, decline crunch (weighted), sit up on a decline bench'),
  c('Bicycle crunch', 'Core', '', 'cross body crunch, elbow to knee crunch'),
  c('Reverse crunch', 'Core', ''),
  c('Russian twist', 'Core', '', 'russian twist (bodyweight), russian twist (weighted), seated twist'),
  c('Hanging leg raise', 'Core', 'bar', 'toes to bar, hanging straight leg raise'),
  c('Ab wheel rollout', 'Core, shoulders', 'other', 'ab wheel, ab roller, rollout'),
  c('V-up', 'Core', '', 'v sit up, jackknife sit up, jackknife'),
  c('Flutter kick', 'Core, hips', '', 'scissor kick'),
  c('Heel touch', 'Core', '', 'heel tap, alternating heel touch'),
  c('Toe touch', 'Core', '', 'toe touch crunch, lying toe touch'),
  c('Side bend', 'Core', 'dumbbells', 'side bend (dumbbell), dumbbell side bend, oblique bend'),
  c('Hollow hold', 'Core', '', 'hollow body hold, hollow rock'),
  c('L-sit', 'Core, triceps', '', 'l sit hold'),
  c('Plank shoulder tap', 'Core, shoulders', '', 'shoulder tap'),
  c('Reverse plank', 'Core, hips', ''),
  c('Cable woodchop', 'Core, shoulders', 'cable', 'wood chop, woodchopper, cable twist, cable chop'),
  c('Pallof press', 'Core', 'cable band'),
  // The whole body, and the grip
  c('Power clean', 'Hips, thighs, back', 'barbell', 'clean, hang clean'),
  c('Clean and press', 'Shoulders, hips, thighs, back', 'barbell dumbbells kettlebell', 'clean and jerk'),
  c('Snatch', 'Hips, shoulders, back', 'barbell dumbbells kettlebell', 'power snatch, dumbbell snatch, kettlebell snatch'),
  c('Thruster', 'Thighs, shoulders, triceps', 'barbell dumbbells', 'thruster (barbell), thruster (dumbbell), dumbbell thruster'),
  c('Turkish get-up', 'Core, shoulders, hips', 'kettlebell dumbbells', 'turkish getup'),
  c('Farmer walk', 'Forearms, upper back, core', 'dumbbells kettlebell', 'farmers walk, farmer carry, farmers carry, suitcase carry'),
  c('Mudgar swing', 'Shoulders, core, back', 'other', 'mudgar, mugdar, gada, gada swing, mace swing, indian club'),
  c('Battle rope', 'Shoulders, core', 'other', 'battling rope'),
  c('Medicine ball slam', 'Core, back, shoulders', 'other', 'ball slam'),
  c('Wall ball', 'Thighs, shoulders', 'other'),
  c('Sled push', 'Thighs, hips, calves', 'other', 'prowler push'),
  c('Bear crawl', 'Core, shoulders, thighs', ''),
  c('High knees', 'Thighs, core', '', 'running on the spot'),
  c('Skater jump', 'Hips, thighs', '', 'skater'),
];

/** Walks, runs and sport, which are logged in minutes: the name it gets, and the words that mean it. */
export const SPORTS: readonly (readonly [name: string, ...words: string[]])[] = [
  ['Walk', 'walking', 'brisk walk', 'morning walk', 'evening walk'], ['Run', 'running', 'jog', 'jogging', 'sprint', 'marathon'], ['Treadmill'], ['Cycle', 'cycling', 'bike', 'exercise bike', 'spinning', 'spin'],
  ['Cricket'], ['Badminton', 'shuttle'], ['Football', 'soccer'], ['Swim', 'swimming'], ['Yoga', 'asana', 'pranayama'], ['Surya namaskar', 'sun salutation'], ['Skipping', 'skip', 'skipping rope', 'jump rope', 'rope skipping'],
  ['Dance', 'dancing', 'bhangra', 'garba'], ['Zumba', 'aerobics'], ['Cross trainer', 'elliptical'], ['Rowing machine', 'rowing', 'rower'], ['Stairs', 'stair climber', 'stairmaster', 'stair climbing'], ['Hike', 'hiking', 'trek', 'trekking'],
  ['Tennis'], ['Table tennis', 'ping pong'], ['Squash'], ['Volleyball'], ['Basketball'], ['Hockey'], ['Kabaddi'], ['Boxing', 'kickboxing', 'punching bag'], ['Karate', 'martial arts', 'taekwondo', 'judo'], ['Pilates'], ['HIIT', 'circuit training', 'crossfit'],
]; // prettier-ignore

/** What is logged in minutes and is a workout all the same: "Home workout", the "Strength workout" of a watch. */
export const saysWorkout = (name: string): boolean => /\b(work-?out|strength|weight ?lifting|weights|gym|hiit|crossfit|boot camp|(circuit|interval|cross) training)\b/i.test(name);

/** A name without its capitals, spaces and marks, and without a plural: "Push-ups" and "pushup" are the same. */
export const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '');
const KNOWN = new Map([...Object.entries(ALIAS), ...Object.entries(LIB).map(([k, e]) => [e.n, k])].map(([n, k]) => [plain(n), k]));
const SAME = new Map(COMMON.flatMap((x) => [...x.also, x.n].map((n): [string, Common] => [plain(n), x])));

/** The exercise with an animation that has this name, or null. */
export const knownExercise = (name: string): string | null => KNOWN.get(plain(name)) ?? null;
/** The common exercise without one that has this name, or null. */
export const commonExercise = (name: string): Common | null => SAME.get(plain(name)) ?? null;

const KEY = 'u:';
/** Words that say what a name is about when no known name stands in it: the movement, and after it the muscle. */
const MOVE: Record<string, string> = {
  curl: 'Biceps', row: 'Back, biceps', fly: 'Chest', flye: 'Chest', flie: 'Chest', squat: 'Thighs, hips', lunge: 'Thighs, hips', deadlift: 'Hips, hamstrings, back', dip: 'Triceps, chest', crunch: 'Core', crunche: 'Core', plank: 'Core', situp: 'Core', twist: 'Core',
  shrug: 'Upper back', pulldown: 'Back, biceps', pushdown: 'Triceps', pushup: 'Chest, triceps, shoulders', bench: 'Chest, triceps, shoulders', bridge: 'Hips, hamstrings', thrust: 'Hips, hamstrings',
}; // prettier-ignore
const PART: Record<string, string> = {
  chest: 'Chest', pec: 'Chest', back: 'Back', lat: 'Back', trap: 'Upper back', shoulder: 'Shoulders', delt: 'Shoulders', bicep: 'Biceps', tricep: 'Triceps', forearm: 'Forearms', thigh: 'Thighs', quad: 'Thighs', hamstring: 'Hamstrings', hip: 'Hips', glute: 'Hips',
  calf: 'Calves', calve: 'Calves', core: 'Core', ab: 'Core',
}; // prettier-ignore
/** Not training of a muscle, whatever else stands in the name. */
const REST = /\b(stretch(es|ing)?|yoga|mobility|warm(ing)?[\s-]?up|foam|massage|breathing)\b/;

/**
 * The muscles an exercise works, read from its name: "Smith machine shrugs" is a shrug. The longest known name that stands in it
 * counts, and of two as long the last one, as in "bench supported row". Null when the name says nothing about it.
 */
export function musclesOf(name: string): string | null {
  const all = commonExercise(name);
  if (all) return all.m;
  if (REST.test(name.toLowerCase())) return null;
  const ws = wordsOf(name),
    m = moveIn(ws);
  if (m) return m;
  const part = ws.reverse().map(plain).find((w) => hasKey(PART, w));
  return part ? PART[part] : null;
}
const wordsOf = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function moveIn(ws: string[]): string | null {
  for (let n = ws.length; n; n--)
    for (let i = ws.length - n; i >= 0; i--) {
      const at = plain(ws.slice(i, i + n).join('')),
        k = KNOWN.get(at),
        m = k ? LIB[k].m : (SAME.get(at)?.m ?? (hasKey(MOVE, at) ? MOVE[at] : null));
      if (m) return m;
    }
  return null;
}
/** Whether words say which movement is meant: “squat” and “incline press” do, “machine” and “close grip” do not. */
export const saysMove = (name: string): boolean => !!moveIn(wordsOf(name)) || /\b(press(es)?|raises?|extensions?|kickbacks?|swings?)\b/i.test(name);
/** The common exercise behind the key of an exercise of one's own, or null. */
export const commonOf = (key: string): Common | null => (key.startsWith(KEY) ? commonExercise(key.slice(KEY.length)) : null);

/** The sport or the walk that is meant, and whether all of its name was typed or only the beginning. */
export function sportOf(q: string): { name: string; whole: boolean } | null {
  const t = plain(q);
  if (t.length < 3) return null;
  const has = (ok: (w: string) => boolean) => SPORTS.find((s) => s.some((w) => ok(plain(w))))?.[0],
    whole = has((w) => w === t),
    name = whole ?? (t.length > 3 ? has((w) => w.startsWith(t)) : undefined);
  return name ? { name, whole: !!whole } : null;
}
