// Finding an exercise: by what somebody types, by the muscle and by what they have to train with. Until 29 December 2026 there was
// no search at all, only one list of 74 and a box that made a new exercise out of whatever was typed in it (owner: "why does it
// feel so hard to find a workout search for a workout and then log it properly").
import { factsOf, type Gear } from './data/moves';
import { LIB } from './data/workouts';
import { ALIAS, knownExercise } from './exercises';
import { sessions } from './logic';
import { GROUPS, muscleGroups, type Group } from './muscles';
import { exOf, programme, timedIn } from './session';
import type { SetRow } from './state';

export interface Filter {
  q: string;
  /** Only exercises whose main muscle this is. */
  g: Group | '';
  /** Only exercises that use this, or that need nothing at all. */
  gear: Gear | 'none' | '';
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Words that say nothing about which exercise is meant: "chest workout", "exercises for legs". */
const EMPTY = new Set(['a', 'and', 'the', 'for', 'with', 'my', 'exercise', 'exercises', 'workout', 'workouts', 'gym']);
/** What people call a part of the body, and the muscles that are meant. */
const SAYS: Record<string, Group[]> = {
  abs: ['Core'], ab: ['Core'], belly: ['Core'], tummy: ['Core'], stomach: ['Core'],
  glutes: ['Hips'], glute: ['Hips'], butt: ['Hips'], bum: ['Hips'],
  legs: ['Thighs', 'Hamstrings', 'Hips', 'Calves'], leg: ['Thighs', 'Hamstrings', 'Hips', 'Calves'], quads: ['Thighs'], quad: ['Thighs'], hams: ['Hamstrings'],
  arms: ['Biceps', 'Triceps'], arm: ['Biceps', 'Triceps'], delts: ['Shoulders'], delt: ['Shoulders'],
  pecs: ['Chest'], pec: ['Chest'], lats: ['Back'], lat: ['Back'], traps: ['Back'],
};
/** What people call what they train with. */
const WITH: Record<string, Gear | 'none'> = { db: 'dumbbells', dumbell: 'dumbbells', bb: 'barbell', kb: 'kettlebell', bodyweight: 'none', home: 'none', rope: 'cable' };

interface Card {
  k: string;
  name: string[];
  /** The name in one word, for "pushup" and "benchpress". */
  one: string;
  /** Its other names, each in words and in one. */
  also: { w: string[]; one: string }[];
  works: Partial<Record<Group, number>>;
  gear: Gear[];
}
const card = (k: string, n: string, m: string, gear: Gear[], also: string[]): Card => ({ k, name: words(n), one: words(n).join(''), also: also.map((x) => ({ w: words(x), one: words(x).join('') })), works: muscleGroups(m), gear });
let cards: Card[] | null = null;
function library(): Card[] {
  if (cards) return cards;
  const also = new Map<string, string[]>();
  for (const [n, k] of Object.entries(ALIAS)) also.set(k, [...(also.get(k) ?? []), n]);
  return (cards = Object.entries(LIB).map(([k, e]) => card(k, e.n, e.m, factsOf(k).gear, also.get(k) ?? [])));
}

/** The person's own exercises, by the names they gave them: from their workouts and from their plan. */
export function ownMoves(): string[] {
  const ks = new Set<string>();
  const take = (k: string) => k.startsWith('u:') && ks.add(k);
  for (const s of sessions()) Object.keys(s.ex).forEach(take);
  for (const s of Object.values(programme().s)) s.x.forEach((x) => take(x[0]));
  return [...ks].sort((a, b) => a.localeCompare(b));
}

/** Whether two words are one slip apart: a letter too many, too few, wrong, or two in the wrong order. */
export function oneSlip(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
/** Whether a word starts with `t`, or with `t` after one slip: "dedlift" and "deadlift". */
const near = (w: string, t: string) => t.length > 3 && w[0] === t[0] && [0, 1, -1].some((d) => oneSlip(w.slice(0, t.length + d), t));

/** How well one typed word fits an exercise: 0 is best, and -1 is not at all. */
function fits(c: Card, t: string): number {
  const at = c.name.findIndex((w) => w.startsWith(t));
  if (at >= 0) return at ? 0.3 : 0;
  if (t.length > 3 && c.one.includes(t)) return 1;
  if (c.also.some((x) => x.w.some((w) => w.startsWith(t)) || (t.length > 3 && x.one.includes(t)))) return 1;
  const muscles = SAYS[t] ?? GROUPS.filter((g) => t.length > 2 && g.toLowerCase().startsWith(t)),
    most = Math.max(0, ...muscles.map((g) => c.works[g] ?? 0));
  if (most) return most === 1 ? 2 : 3;
  const w = WITH[t];
  if (w === 'none' ? !c.gear.length : c.gear.some((g) => g === w || (t.length > 2 && g.startsWith(t)))) return 2;
  if ([...c.name, ...c.also.flatMap((x) => x.w)].some((x) => near(x, t))) return 5;
  return -1;
}
/** "curls" and "curl" are the same, "abs" and "press" stay as they are. */
const single = (t: string) => (t.length > 3 && /[^s]s$/.test(t) && !SAYS[t] ? t.slice(0, -1) : t);

const passes = (c: Card, f: Filter) => (!f.g || c.works[f.g] === 1) && (!f.gear || (f.gear === 'none' ? !c.gear.length : c.gear.includes(f.gear)));
/** Whether an exercise can be done with nothing but a chair. */
export const atHome = (k: string) => factsOf(k).gear.every((g) => g === 'chair');

/**
 * The exercises that fit, the best first: those whose name was typed, then other names for them, then those for the muscle. Of
 * two that fit as well as each other the one done last comes first (`when`: the day of each), and at home the ones that need nothing.
 */
export function findMoves(f: Filter, when: ReadonlyMap<string, { date: string }> = new Map(), home = false): string[] {
  const own = f.g || f.gear ? [] : ownMoves().map((k) => card(k, exOf(k).n, '', [], [])),
    ts = words(f.q).filter((t) => !EMPTY.has(t)).map(single),
    all = words(f.q).join(''),
    known = f.q.trim() ? knownExercise(f.q) : null;
  const found: { c: Card; cost: number }[] = [];
  for (const c of [...library(), ...own]) {
    if (!passes(c, f)) continue;
    const each = ts.map((t) => fits(c, t));
    if (each.some((x) => x < 0)) continue;
    found.push({ c, cost: each.reduce((a, b) => a + b, 0) - (c.k === known ? 9 : all && c.one.startsWith(all) ? 2 : 0) });
  }
  const day = (c: Card) => when.get(c.k)?.date ?? '',
    free = (c: Card) => (home && !c.k.startsWith('u:') && atHome(c.k) ? 1 : 0);
  return found.sort((a, b) => a.cost - b.cost || day(b.c).localeCompare(day(a.c)) || free(b.c) - free(a.c)).map((x) => x.c.k);
}

/** How many exercises have each muscle as the one they are for. */
export const perMuscle = (gear: Filter['gear'] = ''): { g: Group; n: number }[] => GROUPS.map((g) => ({ g, n: library().filter((c) => passes(c, { q: '', g, gear })).length }));

export interface LastTime { date: string; sets: SetRow[]; timed: boolean }
/** The last time each exercise was done: the day, and the sets that were ticked. The one done last comes first. */
export function lastTimes(): Map<string, LastTime> {
  const out = new Map<string, LastTime>();
  for (const s of sessions()) {
    if (!s.done) continue;
    for (const [k, rows] of Object.entries(s.ex)) {
      const sets = out.has(k) ? [] : rows.filter((x) => x.ok);
      if (sets.length) out.set(k, { date: s.date, sets, timed: timedIn(s, k) });
    }
  }
  return out;
}
