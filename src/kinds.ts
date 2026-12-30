// Workouts to choose from: the plan's, the ones somebody saved, and the 28 ready ones, each with a kind, a picture, its minutes and roughly its calories.
import { S } from './app';
import { burnAhead } from './burn';
import { coach, type Coach } from './coach';
import { factsOf } from './data/moves';
import { IDEAS, PLAN_PIC, type KindId } from './data/ideas';
import { LIB, type Prescription } from './data/workouts';
import { programme } from './logic';
import { muscleGroups, type Group } from './muscles';
import { exOf, planName, sessionMinutes } from './session';
import { MAX_MINE, type Mine } from './state';
import { cut, hasKey, uid } from './util';

export const KINDS: Record<KindId, string> = { upper: 'Upper body', lower: 'Lower body', full: 'Full body', cardio: 'High intensity cardio', core: 'Core', home: 'At home' };
export const KIND_IDS = Object.keys(KINDS) as KindId[];
/** A workout as it is shown anywhere: `from` says whose it is. */
export interface Workout { id: string; n: string; kind: KindId; at: 'gym' | 'home'; pic: string; x: Prescription[]; from: 'plan' | 'mine' | 'ready' }

const PART: Record<Group, KindId> = { Chest: 'upper', Back: 'upper', Shoulders: 'upper', Biceps: 'upper', Triceps: 'upper', Thighs: 'lower', Hamstrings: 'lower', Hips: 'lower', Calves: 'lower', Core: 'core' };
/** What one exercise belongs to: the part of the body it is for, or cardio for one that is fast. */
export function kindOfMove(k: string): KindId {
  if (factsOf(k).effort === 'fast') return 'cardio';
  const g = Object.entries(muscleGroups(exOf(k).m)).sort((a, b) => b[1]! - a[1]!)[0]?.[0] as Group | undefined;
  return g ? PART[g] : 'full';
}
/** What most of its sets are for; a workout without one clear part is for the full body. */
export function kindOf(x: readonly Prescription[]): KindId {
  const n = new Map<KindId, number>();
  for (const [k, sets] of x) n.set(kindOfMove(k), (n.get(kindOfMove(k)) ?? 0) + sets);
  const all = [...n.values()].reduce((a, b) => a + b, 0),
    [top, most] = [...n].sort((a, b) => b[1] - a[1])[0] ?? ['full', 0];
  return most >= all * 0.6 && all ? top : 'full';
}
const HOMELY = new Set(['chair', 'dumbbells', 'band', 'kettlebell', 'bar']);
const atOf = (x: readonly Prescription[]): 'gym' | 'home' => (x.every(([k]) => factsOf(k).gear.every((g) => HOMELY.has(g))) ? 'home' : 'gym');
/** Exercises that have a picture of their own. */
const PIC_OF: Record<string, string> = { squat: 'squat', deadlift: 'deadlift', sumo: 'deadlift', row: 'row', rdl: 'rdl', dbrdl: 'rdl', ohp: 'ohp', incline: 'incline', bench: 'incline', dbbench: 'incline', pulldown: 'pulldown', lateral: 'lateral', curl: 'curl', hammer: 'curl', barcurl: 'curl', legpress: 'legpress', bss: 'bss', revlunge: 'lunge', dblunge: 'lunge', stepup: 'lungep', bwsquat: 'bwsquat', baithak: 'bwsquat', goblet: 'bwsquat', cablerow: 'cablerow', pushup: 'pushup', dand: 'pushup', highpushup: 'pushup', plank: 'plank', bridge: 'bridge', hipthrust: 'bridge', knee: 'knee', chairdip: 'chair', jack: 'jack' };
const KIND_PIC: Record<KindId, string> = { upper: 'row', lower: 'squat', full: 'deadlift', cardio: 'run', core: 'plank', home: 'lunge' };
/** The picture of a workout nobody drew one for: that of its first exercise that has one, else of its kind. */
export const picFor = (x: readonly Prescription[]): string => x.map(([k]) => PIC_OF[k]).find(Boolean) ?? KIND_PIC[kindOf(x)];
export const kindPic = (k: KindId) => KIND_PIC[k];

const ofPlan = (id: string): Workout | null => {
  const p = programme();
  if (!hasKey(p.s, id)) return null;
  const { n, t, x } = p.s[id];
  return { id, n: planName(n, t), kind: kindOf(x), at: atOf(x), pic: PLAN_PIC[id] ?? picFor(x), x, from: 'plan' };
};
const ofMine = (m: Mine): Workout => ({ id: m.id, n: m.n, kind: kindOf(m.x), at: atOf(m.x), pic: IDEAS.find((i) => i.id === m.of)?.pic ?? picFor(m.x), x: m.x, from: 'mine' });
export const mine = (): Mine[] => S.prefs.mine ?? [];
/** The ready workout somebody keeps under My workouts, if they do. */
export const keptAs = (idea: string): Mine | undefined => mine().find((m) => m.of === idea);
export function workoutById(id: string): Workout | null {
  const m = mine().find((x) => x.id === id);
  if (m) return ofMine(m);
  const i = IDEAS.find((x) => x.id === id);
  return i ? { ...i, from: 'ready' } : ofPlan(id);
}
/** My workouts: what somebody saved, the newest first, then the plan in its order. */
export const myWorkouts = (): Workout[] => [...mine().map(ofMine).reverse(), ...programme().order.flatMap((k) => ofPlan(k) ?? [])];
export const ready = (): Workout[] => IDEAS.map((i): Workout => ({ ...i, from: 'ready' }));

const bare = (w: Pick<Workout, 'x'>) => w.x.every(([k]) => factsOf(k).gear.every((g) => g === 'chair'));
/** The ready workouts of a kind. “At home” is about what is needed, so it has every one that needs at most a chair. */
export const inKind = (id: KindId, f: { max?: number; at?: 'gym' | 'home' | '' } = {}): Workout[] => ready().filter((w) => (id === 'home' ? bare(w) : w.kind === id) && (!f.max || minutesOf(w) <= f.max) && (!f.at || w.at === f.at));
/** The exercises of a kind. */
export const movesIn = (id: KindId): string[] => Object.keys(LIB).filter((k) => (id === 'home' ? factsOf(k).gear.every((g) => g === 'chair') : id === 'full' ? factsOf(k).size === 'big' : kindOfMove(k) === id));
export const minutesOf = (w: Pick<Workout, 'x'>) => sessionMinutes(w.x);
export const setsIn = (w: Pick<Workout, 'x'>) => w.x.reduce((a, r) => a + r[1], 0);
export const kcalOf = (w: Pick<Workout, 'x'>): number => burnAhead(w.x)?.kcal ?? 0;

/** Keeps a workout under My workouts: a new one, or in place of the one with that id. Null when it has nothing in it or there are too many. */
export function keep(n: string, x: readonly Prescription[], id = '', of = ''): Mine | null {
  const name = cut(n.trim(), 40),
    all = mine(),
    at = all.findIndex((m) => m.id === id);
  if (!name || !x.length || (at < 0 && all.length >= MAX_MINE)) return null;
  const m: Mine = { id: at < 0 ? `my${uid()}` : id, n: name, x: x.map((r): Prescription => [...r]), ...((of || all[at]?.of) && { of: of || all[at].of }) };
  S.prefs.mine = at < 0 ? [...all, m] : all.map((o, i) => (i === at ? m : o));
  return m;
}
/** A removed one, back as it was (Undo): also when there are more than can be saved, which two phones together can have. */
export function putBack(m: Mine): void {
  S.prefs.mine = [...mine().filter((x) => x.id !== m.id), m];
}
export function letGo(id: string): Mine | null {
  const m = mine().find((x) => x.id === id) ?? null,
    left = mine().filter((x) => x.id !== id);
  if (left.length) S.prefs.mine = left;
  else delete S.prefs.mine;
  return m;
}

const PICS: Record<string, string> = import.meta.glob('./covers/*/*.{webp,mp4}', { eager: true, query: '?url', import: 'default' });
/** The address of a picture of a workout (“w-squat”) or of a kind (“t-upper”), with the coach in use. */
export const coverUrl = (name: string, who: Coach = coach()): string => PICS[`./covers/${who}/${name}.webp`] ?? '';
/** The coach doing one rep, for the squat. */
export const repFilm = (pic: string, who: Coach = coach()): string => (pic === 'squat' ? (PICS[`./covers/${who}/squat.mp4`] ?? '') : '');
