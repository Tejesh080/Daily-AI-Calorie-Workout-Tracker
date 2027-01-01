import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate, type Session, type SetRow } from '../src/state';
import { PLANS, PROG, canDo, isTimed, planProgramme, topOfRange, type PlanId, type Prescription } from '../src/data/workouts';
import { progAddExercise, progSetPrescription, progSwapExercise, programme } from '../src/logic';
import { addExercise, customKey, planOf, restText, sessionProgress, setText, setsText, swapExercise } from '../src/session';
import { pastSets } from '../src/views/pastworkout';
import { vSession, sessSheet } from '../src/views/train';

// What a person can type as a rep range. Found on 22 December 2026: anything ending in "s" was taken for seconds, so
// "8-12 reps" lost its kilos and bests, "30-45 sec" was counted in reps, and five sets of "5" saved as 60 kg × 0.

beforeEach(() => setState(defaultState()));
const row = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const open = (plan: Prescription[], ex: Session['ex'] = Object.fromEntries(plan.map(([k, n]) => [k, Array.from({ length: n }, () => row('', '', 0))]))): Session => {
  S.lifts.w = { id: 'w', day: 'UA', date: '2026-12-21', name: 'Upper A', plan, ex, t0: Date.now(), done: 0 };
  S.active = 'w';
  return S.lifts.w;
};

describe('a rep range as typed', () => {
  it('is in time only when it says so', () => {
    const timed = ['30-45 s', '45s', '30-45 sec', '30 secs', '30 seconds', '30 s each side', '1 min', '1-2 minutes'];
    const reps = ['8-12', '8-12 reps', '12 each leg', '10 reps each side', '5 sets', '20 m', 'max', '3 x 8'];
    expect(timed.filter((r) => !isTimed(r))).toEqual([]);
    expect(reps.filter(isTimed)).toEqual([]);
  });
  it('has a top, which a ticked set counts as when nothing was typed', () => {
    const tops: [string, number | null][] = [['5-8', 8], ['5', 5], ['8 to 12', 12], ['8–12', 12], ['12 each leg', 12], ['30-45 s', 45], ['1-2 min', 120], ['1 min', 60], ['max', null]];
    expect(tops.map(([r]) => topOfRange(r))).toEqual(tops.map(([, n]) => n));
  });
  // 27 December 2026: "12-8", "0" and "5-8-10" were saved, and the set ticked as 8 or without reps.
  it('is taken only when it can be done', () => {
    const good = ['8', '8-12', '8 to 12', '8–12 reps', '12 each leg', '8-12 each leg', '30-45 s', '45s', '1 min', '1-2 min', '30 s each side', 'max', 'as many as you can'];
    const bad = ['', '0', '12-8', '5-8-10', '0-5', '8-8', '3 x 8', '-5', '8-', '45-30 s', '5000', '90 min'];
    expect(good.filter((r) => !progSetPrescription('UA', 'bench', 4, r, 90))).toEqual([]);
    expect(bad.filter((r) => progSetPrescription('UA', 'bench', 4, r, 90))).toEqual([]);
    expect(programme().s.UA.x[0][2]).toBe('as many as you can'); // the last good one
  });
  it('is one of those in every built-in plan', () => {
    const all = (Object.keys(PLANS) as PlanId[]).flatMap((id) => Object.values(planProgramme(id).s)).concat(Object.values(PROG)).flatMap((s) => s.x.map((x) => x[2]));
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((r) => !canDo(r))).toEqual([]);
  });
  it('that was saved before loads and runs as it did', () => {
    const prog = { ...programme(), s: { ...programme().s } };
    prog.s.UA = { ...prog.s.UA, x: [['bench', 4, '12-8', 150], ['row', 4, '0', 120]] };
    expect(migrate({ ...defaultState(), prog }).prog!.s.UA.x).toEqual(prog.s.UA.x);
    expect([topOfRange('12-8'), topOfRange('0')]).toEqual([8, 0]);
  });
  it('shows reps and kilos for "8-12 reps", seconds for "30-45 sec"', () => {
    // The unit stands after the number of the one set on show (31 December 2026).
    const head = (range: string) => /<div class="snum">.*/.exec(vSession(open([['bench', 1, range, 150]])))![0];
    expect(head('8-12 reps')).toContain('<span>reps</span>');
    expect(head('30-45 sec')).toContain('<span>seconds</span>');
    const s = open([['bench', 1, '8-12 reps', 150]], { bench: [row(60, 10)] });
    expect(sessionProgress(s, planOf(s)).volume).toBe(600);
    expect(pastSets(s)).toContain('60&nbsp;kg&nbsp;×&nbsp;10');
  });
  it('never reaches the page as code', () => {
    progSetPrescription('UA', 'bench', 4, '8 a <img src=x>', 90);
    expect(sessSheet('UA').body).not.toContain('<img src=x');
    expect(sessSheet('UA').body).toContain('&lt;img src=x');
  });
});

describe('a hold', () => {
  it('is added in seconds, and reps are added in reps', () => {
    const s = open([['bench', 1, '5-8', 150]]);
    addExercise(s, 'plank');
    addExercise(s, 'wallsit');
    addExercise(s, customKey('dead hang')!);
    addExercise(s, customKey('hang clean')!);
    addExercise(s, 'knee');
    expect(planOf(s).slice(1).map((x) => isTimed(x[2]))).toEqual([true, true, true, false, false]);
    progAddExercise('UA', 'plank');
    expect(isTimed(programme().s.UA.x.at(-1)![2])).toBe(true);
  });
  it('swapped for a lift is counted in reps, and the other way round; two of a kind keep the range', () => {
    const s = open([['plank', 3, '30-45 s', 45], ['knee', 3, '10-15', 60], ['curl', 2, '10-15', 60]]);
    swapExercise(s, 'plank', 'legpress');
    swapExercise(s, 'knee', 'plank');
    swapExercise(s, 'curl', 'hammer');
    expect(planOf(s)).toEqual([['legpress', 3, '8-12', 45], ['plank', 3, '30-45 s', 60], ['hammer', 2, '10-15', 60]]);
    progSwapExercise('LA', 'plank', 'knee');
    expect(isTimed(programme().s.LA.x.at(-1)![2])).toBe(false);
  });
});

describe('a done set in words', () => {
  it('never says "× 0" when the reps were not given', () => {
    expect([setText(row(60, 8), false), setText(row('', 12), false), setText(row(60, ''), false), setText(row('', ''), false)]).toEqual(['60 kg × 8', '12 reps', '60 kg', 'Done']);
    expect([setText(row('', 40), true), setText(row(10, 40), true), setText(row('', ''), true)]).toEqual(['40 s', '10 kg × 40 s', 'Done']);
    expect(setsText([row(60, 8), row(60, '')], false)).toBe('60 kg × 8, 60 kg');
  });
  it('gives a rest in minutes and seconds', () => {
    expect([45, 90, 120, 150, 200, 600].map(restText)).toEqual(['45 s', '90 s', '2 min', '2.5 min', '3 min 20 s', '10 min']);
  });
});
