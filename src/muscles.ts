// Working sets per muscle group this week, from the exercises' muscle lists (EX[k].m in src/data/workouts.ts).
import type { Session } from './state';
import { exOf } from './session';
import { addDays, parseDate } from './util';

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Thighs', 'Hamstrings', 'Hips', 'Calves', 'Core'] as const;
export type Group = (typeof GROUPS)[number];

const WORD: Record<string, Group> = {
  chest: 'Chest',
  'upper chest': 'Chest',
  back: 'Back',
  'upper back': 'Back',
  'lower back': 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  thighs: 'Thighs',
  hamstrings: 'Hamstrings',
  hips: 'Hips',
  calves: 'Calves',
  core: 'Core',
  abs: 'Core',
};

/** The groups an exercise works: 1 for the first muscle listed, 0.5 for the rest, each group counted once. */
export function muscleGroups(list: string): Partial<Record<Group, number>> {
  const out: Partial<Record<Group, number>> = {};
  list.split(',').forEach((w, i) => {
    const g = WORD[w.trim().toLowerCase()];
    if (g) out[g] = Math.max(out[g] ?? 0, i === 0 ? 1 : 0.5);
  });
  return out;
}

/** Every exercise with ticked sets in the finished workouts from Monday to Sunday of the week holding `day`. */
function weekMoves(sessions: Session[], day: string) {
  const mon = addDays(day, -((parseDate(day).getDay() + 6) % 7)),
    sun = addDays(mon, 6);
  const n = new Map<string, number>();
  for (const s of sessions) if (s.done && s.date >= mon && s.date <= sun) for (const [k, rows] of Object.entries(s.ex)) n.set(k, (n.get(k) ?? 0) + rows.filter((x) => x.ok).length);
  return [...n].filter(([, sets]) => sets).map(([k, sets]) => ({ k, sets, works: muscleGroups(exOf(k).m) }));
}

/** Ticked sets per group in finished workouts from Monday to Sunday of the week holding `day`, in GROUPS order. */
export function weekMuscleSets(sessions: Session[], day: string): { m: Group; sets: number }[] {
  const all = weekMoves(sessions, day);
  return GROUPS.map((m) => ({ m, sets: all.reduce((t, x) => t + x.sets * (x.works[m] ?? 0), 0) })).filter((x) => x.sets);
}

/** Where those sets came from: the exercises that worked a group this week, most sets first, and whether its sets count half there. */
export const weekMuscleMoves = (sessions: Session[], day: string, g: Group) =>
  weekMoves(sessions, day)
    .filter((x) => x.works[g])
    .map((x) => ({ n: exOf(x.k).n, sets: x.sets, half: x.works[g] === 0.5 }))
    .sort((a, b) => Number(a.half) - Number(b.half) || b.sets - a.sets);
