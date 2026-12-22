import { describe, expect, it } from 'vitest';
import { muscleGroups, weekMuscleSets } from '../src/muscles';
import type { Session } from '../src/state';

const done = (date: string, ex: Record<string, number>): Session => ({
  id: date,
  day: 'UA',
  date,
  ex: Object.fromEntries(Object.entries(ex).map(([k, n]) => [k, Array.from({ length: n + 1 }, (_, i) => ({ kg: 50, r: 8, ok: i < n ? 1 : 0 }))])) as Session['ex'],
  t0: 0,
  t1: 1,
  done: 1,
});

describe('sets per muscle this week', () => {
  it('maps an exercise to groups: the first muscle counts fully, the others half, each group once', () => {
    expect(muscleGroups('Chest, triceps, shoulders')).toEqual({ Chest: 1, Triceps: 0.5, Shoulders: 0.5 });
    expect(muscleGroups('Lower back, back, biceps')).toEqual({ Back: 1, Biceps: 0.5 });
    expect(muscleGroups('Your exercise')).toEqual({});
  });
  it('counts ticked sets from Monday to Sunday of the week, in a fixed order', () => {
    const s = [done('2026-11-24', { bench: 4, squat: 3 }), done('2026-11-29', { bench: 2 }), done('2026-11-22', { bench: 9 })];
    const w = weekMuscleSets(s, '2026-11-29');
    expect(w.find((x) => x.m === 'Chest')!.sets).toBe(6);
    expect(w.find((x) => x.m === 'Triceps')!.sets).toBe(3);
    expect(w.find((x) => x.m === 'Thighs')!.sets).toBe(3);
    expect(w.map((x) => x.m)).toEqual(['Chest', 'Shoulders', 'Triceps', 'Thighs', 'Glutes']);
  });
  it('leaves out unfinished workouts', () => {
    const s = { ...done('2026-11-25', { bench: 3 }), done: 0 as const };
    expect(weekMuscleSets([s], '2026-11-29')).toEqual([]);
  });
});
