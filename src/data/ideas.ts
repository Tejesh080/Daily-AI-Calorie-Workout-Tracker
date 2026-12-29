// The 28 ready workouts (owner, 29 December 2026: “Why can't we just create a bunch of different workouts just like other apps”), by kind. Sets, reps and
// rests follow one rule for each size of exercise; how long one takes is worked out from them (sessionMinutes()). Nobody who knows the exercises has
// looked at them yet: a trainer or a physio does before the Play Store (docs/RELEASE_CHECKLIST.md).
import type { Prescription } from './workouts';

export type KindId = 'upper' | 'lower' | 'full' | 'cardio' | 'core' | 'home';
export interface Idea { id: string; n: string; kind: KindId; /** Where it can be done: “home” needs at most a chair, dumbbells or a band. */ at: 'gym' | 'home'; /** Its picture, src/covers/. */ pic: string; x: Prescription[] }
export const IDEAS: readonly Idea[] = [
  { id: 'push45', n: 'Chest, shoulders and triceps', kind: 'upper', at: 'gym', pic: 'incline', x: [['bench', 4, '6-10', 150], ['incline', 4, '6-10', 150], ['ohp', 4, '8-12', 90], ['lateral', 3, '12-15', 60], ['pushdown', 3, '12-15', 60]] },
  { id: 'pull45', n: 'Back and biceps', kind: 'upper', at: 'gym', pic: 'pulldown', x: [['pulldown', 4, '8-12', 90], ['row', 4, '6-10', 150], ['cablerow', 4, '8-12', 90], ['facepull', 4, '12-15', 60], ['curl', 4, '12-15', 60]] },
  { id: 'arms30', n: 'Arms and shoulders', kind: 'upper', at: 'gym', pic: 'lateral', x: [['ohp', 4, '8-12', 90], ['lateral', 3, '12-15', 60], ['curl', 3, '12-15', 60], ['pushdown', 3, '12-15', 60], ['hammer', 3, '12-15', 60]] },
  { id: 'top30', n: 'Upper body with dumbbells', kind: 'upper', at: 'home', pic: 'curl', x: [['dbfloor', 3, '8-12', 90], ['dbrow', 3, '8-12', 90], ['lateral', 3, '12-15', 60], ['curl', 3, '12-15', 60], ['ohext', 3, '12-15', 60]] },
  { id: 'press15', n: 'Push-ups and dips', kind: 'upper', at: 'home', pic: 'pushupb', x: [['pushup', 3, '8-12', 90], ['pike', 3, '12-15', 60], ['chairdip', 3, '12-15', 60]] },
  { id: 'legs40', n: 'Squats and leg machines', kind: 'lower', at: 'gym', pic: 'legpress', x: [['squat', 4, '6-10', 150], ['legpress', 4, '8-12', 90], ['legext', 4, '12-15', 60], ['legcurl', 3, '12-15', 60], ['calf', 3, '12-15', 60]] },
  { id: 'hips30', n: 'Hips and hamstrings', kind: 'lower', at: 'gym', pic: 'rdlw', x: [['rdl', 4, '6-10', 150], ['hipthrust', 3, '8-12', 90], ['legcurl', 3, '12-15', 60], ['abductor', 3, '12-15', 60]] },
  { id: 'legs15', n: 'Legs at home', kind: 'lower', at: 'home', pic: 'bwsquat', x: [['bwsquat', 3, '8-12', 90], ['revlunge', 3, '8-12', 90], ['bridge', 2, '12-15', 60]] },
  { id: 'dblegs30', n: 'Legs with dumbbells', kind: 'lower', at: 'home', pic: 'bss', x: [['goblet', 3, '6-10', 150], ['dbrdl', 3, '6-10', 150], ['dblunge', 3, '8-12', 90], ['calf', 3, '12-15', 60]] },
  { id: 'step20', n: 'Legs with a chair', kind: 'lower', at: 'home', pic: 'lungep', x: [['stepup', 3, '8-12', 90], ['bss', 3, '8-12', 90], ['onebridge', 3, '12-15', 60], ['wallsit', 3, '30-45 s', 45]] },
  { id: 'home30', n: 'Whole body at home', kind: 'full', at: 'home', pic: 'lungeo', x: [['bwsquat', 3, '8-12', 90], ['pushup', 3, '8-12', 90], ['revlunge', 3, '8-12', 90], ['pike', 3, '12-15', 60], ['bridge', 3, '12-15', 60], ['plank', 2, '30-45 s', 45]] },
  { id: 'db30', n: 'Dumbbells, whole body', kind: 'full', at: 'home', pic: 'curlo', x: [['goblet', 3, '6-10', 150], ['dbfloor', 3, '8-12', 90], ['dbrow', 3, '8-12', 90], ['dbrdl', 2, '6-10', 150], ['lateral', 2, '12-15', 60]] },
  { id: 'bar45', n: 'One barbell', kind: 'full', at: 'gym', pic: 'deadlift', x: [['squat', 4, '6-10', 150], ['bench', 4, '6-10', 150], ['row', 3, '6-10', 150], ['rdl', 3, '6-10', 150]] },
  { id: 'mach30', n: 'Machines only', kind: 'full', at: 'gym', pic: 'cablerow', x: [['legpress', 3, '8-12', 90], ['chestpress', 3, '8-12', 90], ['cablerow', 3, '8-12', 90], ['legext', 3, '12-15', 60], ['legcurl', 3, '12-15', 60]] },
  { id: 'band20', n: 'One band', kind: 'full', at: 'home', pic: 'sqo', x: [['bandrow', 3, '8-12', 90], ['bandapart', 3, '12-15', 60], ['bwsquat', 3, '8-12', 90], ['pushup', 2, '8-12', 90]] },
  { id: 'akhara', n: 'Dand and baithak', kind: 'full', at: 'home', pic: 'pushupo', x: [['dand', 3, '8-12', 90], ['baithak', 3, '8-12', 90], ['plank', 3, '30-45 s', 45]] },
  { id: 'sweat20', n: 'Out of breath in 20 minutes', kind: 'cardio', at: 'home', pic: 'jack', x: [['jack', 3, '15-20', 45], ['climber', 3, '15-20', 45], ['bwsquat', 3, '8-12', 90], ['burpee', 2, '15-20', 45], ['kneepushup', 2, '8-12', 90]] },
  { id: 'fast10', n: 'Ten fast minutes', kind: 'cardio', at: 'home', pic: 'run', x: [['jack', 3, '15-20', 45], ['climber', 3, '15-20', 45], ['burpee', 2, '15-20', 45]] },
  { id: 'quiet15', n: 'Cardio without jumping', kind: 'cardio', at: 'home', pic: 'stepc', x: [['stepup', 3, '8-12', 90], ['climber', 3, '15-20', 45], ['baithak', 3, '8-12', 90]] },
  { id: 'bell20', n: 'Swings and squats', kind: 'cardio', at: 'gym', pic: 'sqc', x: [['swing', 3, '15-20', 45], ['goblet', 3, '6-10', 150], ['climber', 3, '15-20', 45], ['jack', 3, '15-20', 45]] },
  { id: 'core15', n: 'Strong middle', kind: 'core', at: 'home', pic: 'plank2', x: [['deadbug', 3, '12-15', 60], ['sideplank', 3, '30-45 s', 45], ['legraise', 2, '12-15', 60], ['birddog', 2, '12-15', 60]] },
  { id: 'plank10', n: 'Planks', kind: 'core', at: 'home', pic: 'plank', x: [['plank', 3, '30-45 s', 45], ['sideplank', 3, '30-45 s', 45], ['birddog', 2, '12-15', 60]] },
  { id: 'floor10', n: 'Core on the floor', kind: 'core', at: 'home', pic: 'bridgev', x: [['crunch', 3, '12-15', 60], ['legraise', 2, '12-15', 60], ['deadbug', 2, '12-15', 60]] },
  { id: 'core20', n: 'Core in the gym', kind: 'core', at: 'gym', pic: 'knee', x: [['knee', 3, '12-15', 60], ['cablecrunch', 3, '12-15', 60], ['backext', 3, '12-15', 60], ['plank', 3, '30-45 s', 45]] },
  { id: 'quick10', n: '10 minutes, no equipment', kind: 'home', at: 'home', pic: 'pushup', x: [['bwsquat', 2, '8-12', 90], ['pushup', 2, '8-12', 90], ['plank', 2, '30-45 s', 45]] },
  { id: 'wake10', n: 'Wake up your body', kind: 'home', at: 'home', pic: 'jackg', x: [['jack', 3, '15-20', 45], ['birddog', 2, '12-15', 60], ['bridge', 2, '12-15', 60]] },
  { id: 'gentle20', n: 'A gentle start', kind: 'home', at: 'home', pic: 'bridge', x: [['highpushup', 3, '8-12', 90], ['bridge', 3, '12-15', 60], ['birddog', 2, '12-15', 60], ['wallsit', 2, '30-45 s', 45], ['superman', 2, '12-15', 60]] },
  { id: 'chair20', n: 'All you need is a chair', kind: 'home', at: 'home', pic: 'chair', x: [['stepup', 3, '8-12', 90], ['highpushup', 3, '8-12', 90], ['chairdip', 3, '12-15', 60], ['bss', 2, '8-12', 90]] },
]; // prettier-ignore
/** The pictures of the plan's own workouts. */
export const PLAN_PIC: Record<string, string> = { UA: 'row', LA: 'squat', UB: 'ohp', LB: 'rdl' };
