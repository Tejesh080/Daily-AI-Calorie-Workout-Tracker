import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate, type Session, type SetRow, type State } from '../src/state';
import { finishSession, inProgress, lastSets, leavePast, nextDay, progSwapExercise, reopenSession } from '../src/logic';
import { restartIfStale } from '../src/session';
import { PROG } from '../src/data/workouts';
import { toRecords } from '../src/sync/records';
import { addDays, today } from '../src/util';
import { progressAll } from './progressall';

// Found on 22 December 2026: "Edit workout" on a past workout took it out of Progress and off the account until it was
// saved again, and called it today's workout in progress. Backing out left it that way for good.

let train: typeof import('../src/views/train'), progress: typeof import('../src/views/progress');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {} });
  train = await import('../src/views/train');
  progress = await import('../src/views/progress');
  vi.unstubAllGlobals();
});
const sets = (kg: number, n = 1): SetRow[] => Array.from({ length: n }, () => ({ kg, r: 8, ok: 1 }));
const past = (id: string, ago: number, kg: number, more: Partial<Session> = {}): Session => {
  const date = addDays(today(), -ago),
    t0 = Date.parse(`${date}T18:30`);
  return { id, day: 'UA', date, name: 'Upper A', plan: PROG.UA.x.map((x) => [...x] as never), ex: { bench: sets(kg) }, t0, t1: t0 + 50 * 60000, done: 1, ...more };
};
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
  S.lifts = { a: past('a', 9, 60), b: past('b', 6, 70), c: past('c', 2, 80, { day: 'LA' }) };
});

describe('a past workout opened to fix it', () => {
  it('stays in Progress, in the lift history, in the rotation and in the account', async () => {
    expect(reopenSession('b')).toBe(true);
    expect(S.active).toBe('b');
    // read by the words on it, so a voice user can say what they see
    expect(progressAll(progress)).toMatch(/data-act="pastw" data-k="b"><span class="bmap".*?<b>Chest and back, heavier<\/b>.*?<span class="sr">\. See or fix it<\/span><\/button>/);
    expect((await import('../src/history')).liftHistory('bench').map((d) => d.id)).toEqual(['c', 'b', 'a']);
    expect(nextDay()).toBe('UB');
    expect(toRecords(S).has('session/b')).toBe(true);
  });

  it('is not a workout in progress: another past one can be opened, and today started', () => {
    reopenSession('b');
    expect(inProgress()).toBeNull();
    expect(reopenSession('a')).toBe(true);
    leavePast();
    expect(train.vTrain()).toContain('data-act="wkstart"');
  });

  it('closes when Train is left, and never closes a real workout in progress', () => {
    reopenSession('b');
    expect(leavePast()).toBe(true);
    expect(S.active).toBeNull();
    S.lifts.now = past('now', 0, 60, { done: 0, t1: undefined });
    S.active = 'now';
    expect(leavePast()).toBe(false);
    expect(S.active).toBe('now');
    expect(inProgress()?.id).toBe('now');
  });

  it('keeps when it ended, also for one that never said', () => {
    const end = S.lifts.b.t1;
    reopenSession('b');
    finishSession(S.lifts.b);
    expect([S.lifts.b.t1, S.active]).toEqual([end, null]);
    S.lifts.imp = past('imp', 3, 50, { t1: undefined });
    reopenSession('imp');
    finishSession(S.lifts.imp);
    expect(S.lifts.imp.t1).toBeUndefined();
  });

  it('shows how long it took, not a clock running since then, and saves changes instead of finishing', () => {
    reopenSession('b');
    const card = train.progressCard(S.lifts.b),
      page = train.vSession(S.lifts.b);
    expect(card).toContain('50 min');
    expect(card).not.toContain('id="spmin"');
    expect(page).toContain('Save changes');
    // Nothing in it reads like one in progress.
    expect(card).toContain('A past workout. Change what is wrong, then tap Save changes.');
    expect(page).not.toMatch(/All sets done|Up next|walk uphill|Today, try|Now: /);
    S.lifts.b.ex.bench.push({ kg: 70, r: '', ok: 0 }); // open, not folded to its name
    expect(train.vSession(S.lifts.b)).toContain('The time before: 60');
    expect(train.vSession(S.lifts.b)).not.toMatch(/Up next|Today, try|Now: |data-act="usekg"/);
    expect(page).toContain('Delete workout');
  });

  it('never offers to put its old exercises back into a programme changed since', () => {
    progSwapExercise('UA', 'lateral', 'facepull');
    reopenSession('b');
    expect(train.vSession(S.lifts.b)).not.toContain('data-act="keepplan"');
    S.lifts.now = { ...past('now', 0, 60), done: 0, t1: undefined };
    S.active = 'now';
    expect(train.vSession(S.lifts.now)).toContain('data-act="keepplan"');
  });

  it('shows the workout before it as last time, never a later one', () => {
    expect(lastSets('bench', S.lifts.b)?.[0].kg).toBe(60);
    expect(lastSets('bench', S.lifts.a)).toBeNull();
    // A workout in progress looks at every other one, whatever the phone's clock said then.
    S.lifts.next = past('next', -3, 90);
    expect(lastSets('bench', { ...past('now', 0, 60), done: 0 })?.[0].kg).toBe(90);
    expect(lastSets('bench')?.[0].kg).toBe(90);
  });
});

describe('a workout that was opened and left, saved by an older version', () => {
  it('comes back to Progress', () => {
    const old = JSON.parse(JSON.stringify({ ...defaultState(), lifts: { b: { ...past('b', 6, 70), done: 0 } }, active: 'b' })) as State;
    const s = migrate(old);
    expect([s.lifts.b.done, s.active]).toEqual([1, null]);
  });

  it('one still in progress stays in progress, with the exercises it had when plans did not travel with it', () => {
    const old = JSON.parse(JSON.stringify({ ...defaultState(), lifts: { now: { id: 'now', day: 'LA', date: '2026-11-25', ex: { squat: sets(80) }, t0: 3, done: 0 } }, active: 'now' })) as State;
    const s = migrate(old);
    expect([s.lifts.now.done, s.active]).toEqual([0, 'now']);
    expect(s.lifts.now.plan?.map((x) => x[0])).toEqual(PROG.LA.x.map((x) => x[0]));
  });
});

describe('a workout started by mistake, or long before it was done', () => {
  const NOW = Date.parse('2026-12-21T18:00:00');
  const open = (t0: number, ok: 0 | 1 = 0): Session => ({ id: 'w', day: 'UA', date: '2026-12-18', ex: { bench: [{ kg: 60, r: ok ? 8 : '', ok }] }, t0, done: 0 });
  it('starts when its first set is ticked', () => {
    const w = open(NOW - 3 * 864e5);
    restartIfStale(w, NOW);
    expect([w.date, w.t0]).toEqual(['2026-12-21', NOW]);
  });
  it('is left alone once a set was done, within four hours, or when it is a finished one', () => {
    const begun = open(NOW - 3 * 864e5, 1);
    restartIfStale(begun, NOW);
    expect(begun.date).toBe('2026-12-18');
    const midnight = { ...open(NOW - 3600e3), date: '2026-12-20' };
    restartIfStale(midnight, NOW);
    expect(midnight.date).toBe('2026-12-20');
    const done = { ...open(NOW - 3 * 864e5), done: 1 as const };
    restartIfStale(done, NOW);
    expect(done.date).toBe('2026-12-18');
  });
  // Reps typed without a tick are a set that was done, so the workout has begun with them.
  it('has begun once the reps of a set were typed, ticked or not', () => {
    const typed: Session = { ...open(NOW - 14 * 3600e3), date: '2026-12-21', ex: { bench: [{ kg: 60, r: 8, ok: 0 }] } };
    restartIfStale(typed, NOW);
    expect([typed.date, typed.t0]).toEqual(['2026-12-21', NOW - 14 * 3600e3]);
    const only: Session = { ...open(NOW - 14 * 3600e3), ex: { bench: [{ kg: 60, r: '', ok: 0 }] } }; // the weight is filled in from last time
    restartIfStale(only, NOW);
    expect(only.t0).toBe(NOW);
  });
});
