import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, type Session } from '../src/state';
import { progAddExercise, progMoveExercise, progRemoveExercise, progSuperset, progSwapExercise, programme } from '../src/logic';
import { addExercise, afterTick, planOf, removeExercise, swapExercise } from '../src/session';
import type { Prescription } from '../src/data/workouts';

// A superset is kept as a mark on the first exercise: "go straight on to the next one". Found on 22 December 2026:
// the mark stayed when the next one was moved, removed or followed by another, so the app then sent people straight
// on, with no rest, to an exercise they had never paired.

beforeEach(() => setState(defaultState()));
const rows = (n: number) => Array.from({ length: n }, () => ({ kg: '' as const, r: '' as const, ok: 0 as 0 | 1 }));
const wk = (plan: Prescription[]): Session => ({ id: 'w', day: 'UA', date: '2026-12-21', t0: 0, done: 0, plan, ex: Object.fromEntries(plan.map((p) => [p[0], rows(p[1])])) });
/** The exercises in order, "+" between two done back to back: "bench+row ohp". */
const say = (x: Prescription[]) => x.map((r, i) => r[0] + (i === x.length - 1 ? (r[4] ? '+' : '') : r[4] ? '+' : ' ')).join('');
const ua = () => say(programme().s.UA.x);

describe('a superset in a workout', () => {
  const bench: Prescription = ['bench', 3, '5-8', 150, 1],
    row: Prescription = ['row', 3, '6-10', 120],
    pull: Prescription = ['pulldown', 3, '10-12', 90];
  it('ends when one of the two is removed, and a rest follows the other again', () => {
    const s = wk([[...bench], [...row], [...pull]]);
    removeExercise(s, 'row');
    expect(say(planOf(s))).toBe('bench pulldown');
    s.ex.bench[0] = { kg: 60, r: 8, ok: 1 };
    expect(afterTick(s, planOf(s), 'bench', false).jump).toBe(false);
  });
  it('of three goes on with the other two', () => {
    const s = wk([[...bench], ['row', 3, '6-10', 120, 1], [...pull]]);
    removeExercise(s, 'row');
    expect(say(planOf(s))).toBe('bench+pulldown');
  });
  it('is not made with an exercise added after its last one was removed', () => {
    const s = wk([['pulldown', 3, '10-12', 90], [...bench], [...row]]);
    removeExercise(s, 'row');
    addExercise(s, 'calf');
    expect(say(planOf(s))).toBe('pulldown bench calf');
  });
  it('keeps going when one of the two is swapped', () => {
    const s = wk([[...bench], [...row], [...pull]]);
    swapExercise(s, 'row', 'csrow');
    swapExercise(s, 'bench', 'incline');
    expect(say(planOf(s))).toBe('incline+csrow pulldown');
  });
});

describe('a superset in the programme', () => {
  beforeEach(() => {
    expect(ua()).toBe('bench row ohp pulldown lateral pushdown curl');
    progSuperset('UA', 'bench');
    expect(ua()).toBe('bench+row ohp pulldown lateral pushdown curl');
  });
  it('ends when one of the two is removed, and nothing takes its place', () => {
    progRemoveExercise('UA', 'row');
    expect(ua()).toBe('bench ohp pulldown lateral pushdown curl');
    progSuperset('UA', 'pushdown');
    progRemoveExercise('UA', 'curl');
    progAddExercise('UA', 'plank');
    expect(ua()).toBe('bench ohp pulldown lateral pushdown plank');
  });
  it('moves as one, past a single exercise and past another superset', () => {
    expect(progMoveExercise('UA', 'row', 1)).toBe(true);
    expect(ua()).toBe('ohp bench+row pulldown lateral pushdown curl');
    progSuperset('UA', 'pulldown');
    progMoveExercise('UA', 'lateral', -1); // the two swap places
    expect(ua()).toBe('ohp bench+row lateral+pulldown pushdown curl');
    progMoveExercise('UA', 'lateral', -1);
    expect(ua()).toBe('ohp lateral+pulldown bench+row pushdown curl');
  });
  it('lets another exercise past it, never in between', () => {
    progMoveExercise('UA', 'ohp', -1);
    expect(ua()).toBe('ohp bench+row pulldown lateral pushdown curl');
    progMoveExercise('UA', 'ohp', 1);
    expect(ua()).toBe('bench+row ohp pulldown lateral pushdown curl');
  });
  it('swaps its two in place, and stops at the ends', () => {
    progMoveExercise('UA', 'bench', 1);
    expect(ua()).toBe('row+bench ohp pulldown lateral pushdown curl');
    expect(progMoveExercise('UA', 'row', -1)).toBe(false);
    expect(progMoveExercise('UA', 'curl', 1)).toBe(false);
    expect(progMoveExercise('UA', 'nothing', 1)).toBe(false);
  });
  it('keeps going when one of the two is swapped, and undone leaves the programme the built-in one', () => {
    progSwapExercise('UA', 'row', 'csrow');
    expect(ua()).toBe('bench+csrow ohp pulldown lateral pushdown curl');
    progSwapExercise('UA', 'csrow', 'row');
    progSuperset('UA', 'bench');
    expect(S.prog?.s.UA.x[0]).toEqual(['bench', 4, '5-8', 150]);
  });
});
