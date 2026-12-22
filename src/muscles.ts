// Working sets per muscle group this week, from the exercises' muscle lists (EX[k].m in src/data/workouts.ts).
import type { Session } from './state';
import { exOf } from './session';
import { addDays, parseDate } from './util';

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Thighs', 'Hamstrings', 'Glutes', 'Calves', 'Core'] as const;
export type Group = (typeof GROUPS)[number];

const WORD: Record<string, Group> = {
  chest: 'Chest',
  'upper chest': 'Chest',
  back: 'Back',
  'lower back': 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  thighs: 'Thighs',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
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

/** Ticked sets per group in finished workouts from Monday to Sunday of the week holding `day`, in GROUPS order. */
export function weekMuscleSets(sessions: Session[], day: string): { m: Group; sets: number }[] {
  const mon = addDays(day, -((parseDate(day).getDay() + 6) % 7)),
    sun = addDays(mon, 6);
  const tot: Partial<Record<Group, number>> = {};
  for (const s of sessions) {
    if (!s.done || s.date < mon || s.date > sun) continue;
    for (const [k, rows] of Object.entries(s.ex)) {
      const n = rows.filter((x) => x.ok).length;
      if (!n) continue;
      for (const [g, f] of Object.entries(muscleGroups(exOf(k).m)) as [Group, number][]) tot[g] = (tot[g] ?? 0) + n * f;
    }
  }
  return GROUPS.filter((g) => tot[g]).map((g) => ({ m: g, sets: tot[g]! }));
}
