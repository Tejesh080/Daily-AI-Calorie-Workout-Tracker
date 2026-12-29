// Finding an exercise: by what somebody types, by the muscle and by what they have to train with. Until 29 December 2026 there was
// no search at all, only one list of 74 and a box that made a new exercise out of whatever was typed in it (owner: "why does it
// feel so hard to find a workout search for a workout and then log it properly").
import { factsOf, type Gear } from './data/moves';
import { ALIAS, COMMON, commonExercise, commonOf, knownExercise, plain, sportOf } from './data/names';
import { LIB } from './data/workouts';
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
/** Of these the one is first of all a word in a name: "leg" is the leg press before the squat, "legs" is every exercise for them. */
const NAMED = new Set(['leg', 'lat']);
/** What people call what they train with. */
const WITH: Record<string, Gear | 'none'> = { db: 'dumbbells', dumbell: 'dumbbells', bb: 'barbell', kb: 'kettlebell', bodyweight: 'none', home: 'none', rope: 'cable' };
/** The same, spelled out, to find a name: "db press", "bb row". */
const spelled = (q: string) => q.replace(/\b(db|dumbell|bb|kb)s?\b/gi, (x) => ({ d: 'dumbbell', b: 'barbell', k: 'kettlebell' })[x[0].toLowerCase()]!);

interface Card {
  k: string;
  name: string[];
  /** The name in one word, for "pushup" and "benchpress". */
  one: string;
  /** Its other names, each in words and in one. */
  also: { w: string[]; one: string }[];
  works: Partial<Record<Group, number>>;
  /** The muscles in words, for those that are none of the groups: forearms, shins. */
  part: string[];
  /** What it takes. "other" is something the choice of equipment does not have. */
  gear: readonly string[];
  /** Without an animation: after one that has it, where both fit as well. */
  bare: 0 | 1;
}
const card = (k: string, n: string, m: string, gear: readonly string[], also: string[], bare: 0 | 1): Card => ({ k, name: words(n), one: words(n).join(''), also: also.map((x) => ({ w: words(x), one: words(x).join('') })), works: muscleGroups(m), part: words(m), gear, bare });
let cards: Card[] | null = null;
/** Every exercise the search knows: those with an animation first, then the common ones without. */
function library(): Card[] {
  if (cards) return cards;
  const also = new Map<string, string[]>();
  for (const [n, k] of Object.entries(ALIAS)) also.set(k, [...(also.get(k) ?? []), n]);
  return (cards = [...Object.entries(LIB).map(([k, e]) => card(k, e.n, e.m, factsOf(k).gear, also.get(k) ?? [], 0)), ...COMMON.map((x) => card(`u:${x.n}`, x.n, x.m, x.gear, x.also, 1))]);
}
/** How many exercises there are to look through. */
export const howManyMoves = () => library().length;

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
/** Whether a word is `t` after one slip, "dedlift" and "deadlift", or only begins like it. 0 is neither. */
const near = (w: string, t: string): 0 | 1 | 2 => (t.length < 4 || w[0] !== t[0] ? 0 : oneSlip(w, t) ? 2 : [0, 1, -1].some((d) => oneSlip(w.slice(0, t.length + d), t)) ? 1 : 0);

/** A typed word, and the same without its plural: "curls", "flies" and "presses" are "curl", "fly" and "press"; "abs" and "press" stay. */
interface Typed { t: string; s: string }
const single = (t: string) => (t.length < 3 || SAYS[t] ? t : /(ss|sh|ch|x)es$/.test(t) ? t.slice(0, -2) : /flyes$/.test(t) ? 'fly' : /[^aeiou]ies$/.test(t) ? `${t.slice(0, -3)}y` : /[^s]s$/.test(t) ? t.slice(0, -1) : t);
/** The muscles a word means: all of it was typed ("chest", "glutes"), or it is one of them or its beginning ("tri"). */
const meant = ({ t, s }: Typed): { gs: Group[]; whole: boolean } => {
  const whole = SAYS[t] ?? GROUPS.filter((g) => g.toLowerCase() === t);
  return whole.length ? { gs: whole, whole: !NAMED.has(t) } : { gs: SAYS[s] ?? GROUPS.filter((g) => s.length > 2 && g.toLowerCase().startsWith(s)), whole: false };
};

/** How well one typed word fits an exercise: 0 is best, and -1 is not at all. */
function fits(c: Card, w: Typed): number {
  const at = c.name.findIndex((x) => x.startsWith(w.s)),
    named = at < 0 ? 9 : at ? 0.3 : 0,
    { gs, whole } = meant(w),
    most = Math.max(0, ...gs.map((g) => c.works[g] ?? 0));
  // "chest" asks for exercises that are for the chest, whatever they are called. "hip" is first of all a word in a name.
  const works = most === 1 ? (whole ? 0.1 : 0.4) : most ? 3 : c.part[0]?.startsWith(w.s) && w.s.length > 3 ? 0.4 : 9;
  if (whole && works < 1) return works;
  if (Math.min(named, works) < 1) return Math.min(named, works);
  const all = w.s.length > 3;
  if ((all && c.one.includes(w.s)) || c.also.some((x) => x.w.some((y) => y.startsWith(w.s)) || (all && x.one.includes(w.s)))) return 1;
  if (works < 9) return works;
  const g = WITH[w.t] ?? WITH[w.s];
  return (g === 'none' ? !c.gear.length : c.gear.some((x) => x === g || (w.s.length > 2 && x.startsWith(w.s)))) ? 2 : -1;
}
/** How near one of its words is to the typed one after a slip. Only asked when no exercise has the word as it was typed. */
const slip = (c: Card, w: Typed) => Math.max(0, ...[...c.name, ...c.also.flatMap((x) => x.w)].map((x) => near(x, w.s)));

const passes = (c: Card, f: Filter) => (!f.g || c.works[f.g] === 1) && (!f.gear || (f.gear === 'none' ? !c.gear.length : c.gear.includes(f.gear)));
/** Whether an exercise can be done with nothing but a chair. */
export const atHome = (k: string) => ((commonOf(k)?.gear ?? factsOf(k).gear) as readonly string[]).every((g) => g === 'chair');

/**
 * The exercises that fit, the best first: those whose name was typed, then other names for them, then those for the muscle. Of
 * two that fit as well as each other the one done last comes first (`when`: the day of each), and at home the ones that need nothing.
 */
export function findMoves(f: Filter, when: ReadonlyMap<string, { date: string }> = new Map(), home = false): string[] {
  const mine = ownMoves(),
    had = new Set(mine.map((k) => plain(exOf(k).n))),
    // Their own come with the muscles their name says. One that has the name of a common exercise is there once.
    own = mine.map((k) => card(k, exOf(k).n, exOf(k).m, commonOf(k)?.gear ?? ['other'], commonOf(k)?.also ?? [], 1)),
    ts = words(f.q).filter((t) => !EMPTY.has(t)).map((t): Typed => ({ t, s: single(t) })),
    all = words(f.q).join(''),
    said = spelled(f.q),
    known = said.trim() ? (knownExercise(said) ?? (commonExercise(said) && `u:${commonExercise(said)!.n}`)) : null,
    every = [...library().filter((c) => !c.bare || !had.has(plain(c.k.slice(2)))), ...own],
    // A word no exercise has may be a slip. The nearest ones count: "sqat" is a squat, and no "seated".
    off = ts.map((t) => (every.some((c) => fits(c, t) >= 0) || sportOf(t.t)?.whole ? 0 : Math.max(...every.map((c) => slip(c, t))))),
    // What begins with all that was typed comes first, unless that is a muscle: "chest" is no "Chest supported row".
    begins = ts.some((t) => meant(t).whole) ? '' : all;
  const found: { c: Card; cost: number }[] = [];
  for (const c of every) {
    if (!passes(c, f)) continue;
    const each = ts.map((t, i) => (!off[i] ? fits(c, t) : slip(c, t) === off[i] ? (near(c.name[0], t.s) ? 4 : 4.3) : -1));
    if (each.some((x) => x < 0)) continue;
    const first = c.k === known ? 9 : begins && c.one.startsWith(begins) && (!c.bare || ts.length > 1) ? 2 : 0;
    found.push({ c, cost: each.reduce((a, b) => a + b, 0) + c.bare * 0.35 - first });
  }
  const day = (c: Card) => when.get(c.k)?.date ?? '',
    free = (c: Card) => (home && atHome(c.k) ? 1 : 0),
    less = (a: number, b: number) => (Math.abs(a - b) < 1e-9 ? 0 : a - b);
  return found.sort((a, b) => less(a.cost, b.cost) || day(b.c).localeCompare(day(a.c)) || a.c.bare - b.c.bare || free(b.c) - free(a.c)).map((x) => x.c.k);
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
