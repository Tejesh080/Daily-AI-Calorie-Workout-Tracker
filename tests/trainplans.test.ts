import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate } from '../src/state';
import { EX, HOME_EX, PLANS, planIdOf, planProgramme } from '../src/data/workouts';
import { choosePlan, planForMove, progRename } from '../src/logic';
import { exOf, programme } from '../src/session';
import { muscleGroups } from '../src/muscles';
import { pairOf } from '../src/moves/pics';
import { addDays, today } from '../src/util';

// Phase 4 of the product plan (21 December 2026): plans for everyone. A 3-day gym plan for beginners and a home
// plan with no equipment beside the 4-day gym plan, walking as a plan of its own, and choosing between them.
let train: typeof import('../src/views/train');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {} });
  train = await import('../src/views/train');
  vi.unstubAllGlobals();
});
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('the built-in plans', () => {
  it('are three, each a fresh copy the app can tell apart', () => {
    expect(Object.keys(PLANS)).toEqual(['gym4', 'gym3', 'home']);
    expect(planProgramme('home')).not.toBe(planProgramme('home'));
    expect(planProgramme('home').s.HA.x).not.toBe(planProgramme('home').s.HA.x);
    expect(planIdOf(undefined)).toBe('gym4');
    for (const id of ['gym4', 'gym3', 'home'] as const) expect(planIdOf(planProgramme(id))).toBe(id);
    const edited = planProgramme('home');
    edited.s.HA.n = 'My home day';
    expect(planIdOf(edited)).toBeNull();
  });
  it('use only exercises the app knows, and home ones count in sets per muscle and have pictures and a video', () => {
    for (const id of ['gym3', 'home'] as const)
      for (const s of Object.values(planProgramme(id).s)) for (const [k] of s.x) expect(EX[k] ?? HOME_EX[k], k).toBeTruthy();
    for (const [k, e] of Object.entries(HOME_EX)) {
      expect(k in EX, k).toBe(false);
      expect(e.v, `${k} has a video, as the gym exercises do`).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(e.c.length, k).toBeGreaterThan(1);
      expect(Object.keys(muscleGroups(e.m)).length, `${k}: ${e.m}`).toBeGreaterThan(0);
      expect(exOf(k).n).toBe(e.n);
      expect(pairOf(k), k).toBeTruthy();
    }
    const ids = Object.values({ ...EX, ...HOME_EX }).map((e) => e.v);
    expect(new Set(ids).size, 'each exercise has a video of its own').toBe(ids.length);
  });
});

describe('choosing a plan', () => {
  it('keeps the 4-day gym plan as the default and any other as the person\'s programme', () => {
    choosePlan('home');
    expect(programme().order).toEqual(['HA', 'HB']);
    choosePlan('gym3');
    expect(programme().order).toEqual(['FA', 'FB']);
    choosePlan('gym4');
    expect(S.prog).toBeUndefined();
    expect(programme().order).toEqual(['UA', 'LA', 'UB', 'LB']);
  });
  it('follows how the person likes to move, but never replaces a plan they changed', () => {
    planForMove('home');
    expect(planIdOf(S.prog)).toBe('home');
    planForMove('walk');
    expect(planIdOf(S.prog)).toBe('home');
    planForMove('gym');
    expect(planIdOf(S.prog)).toBe('gym4');
    choosePlan('gym3');
    planForMove('gym');
    expect(planIdOf(S.prog)).toBe('gym3');
    expect(progRename('FA', 'My day')).toBe(true);
    planForMove('home');
    expect(S.prog!.s.FA.n).toBe('My day');
  });
  it('keeps a home plan through a backup and a restart, and drops a saved copy of the default as before', () => {
    choosePlan('home');
    expect(planIdOf(migrate(JSON.parse(JSON.stringify(S))).prog)).toBe('home');
    const s = JSON.parse(JSON.stringify(S));
    s.prog = planProgramme('gym4');
    expect(migrate(s).prog).toBeUndefined();
  });
});

describe('walking as a plan', () => {
  const steps = (n: number, days: number) => {
    for (let i = 1; i <= days; i++) S.days[addDays(today(), -i)] = { e: [], st: n };
  };
  it('offers a goal 1,000 higher once the goal is beaten on average over at least 4 days', () => {
    S.prefs.stepGoal = 8000;
    steps(9000, 5);
    expect(train.walkCard(today())).toContain('data-act="stepup" data-k="9000"');
    expect(train.walkCard(today())).toContain('About 9,000 a day this week.');
  });
  it('offers nothing when the goal is not beaten, or on too few days', () => {
    S.prefs.stepGoal = 10000;
    steps(9000, 6);
    expect(train.walkCard(today())).not.toContain('stepup');
    S.days = {};
    S.prefs.stepGoal = 5000;
    steps(9000, 3);
    expect(train.walkCard(today())).not.toContain('stepup');
  });
  it('gives walkers their steps first on Train, with a workout plan only if they choose one', () => {
    S.prefs.move = 'walk';
    const h = train.vTrain();
    expect(h).toContain('<h2>Walking</h2>');
    expect(h).toContain('Add a workout plan');
    expect(h).not.toContain('class="tnext"'); // the next workout of a plan (31 December 2026)
    // The Walking card has the button already; the card "Other activity" under it had the same one again.
    expect(h.match(/data-act="actopen"/g)).toHaveLength(1);
    S.prefs.move = 'gym';
    expect(train.vTrain()).toContain('class="tnext"');
  });
  it('shows the plan chooser with the current plan marked, and warns before replacing a changed plan', () => {
    choosePlan('home');
    expect(train.plansSheet().body).toMatch(/data-k="home" aria-pressed="true"/);
    expect(train.plansSheet().body).not.toContain('replaces your changes');
    progRename('HA', 'Mine');
    expect(train.plansSheet().body).toContain('replaces your changes, so it takes two taps');
  });
});
