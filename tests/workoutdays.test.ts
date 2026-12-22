import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { defaultState, workoutDays, type Session } from '../src/state';
import { addDays, today } from '../src/util';

vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (['render', 'save', 'toast', 'closeSheet'].includes(k as string) ? none : t[k as string]) });
});

// The days picked for workouts, and who has any. Found on 22 December 2026: someone who chose Walking still had four
// "gym days", so their week showed missed gym days, "1 of 4 workouts" and "Next: Upper A" after a walk; and the
// weekly check-in counted a gym workout and a walk on one day as two.

let app: typeof import('../src/app'), ACT: typeof ActMap;
let train: typeof import('../src/views/train'), remind: typeof import('../src/views/remind'), tod: typeof import('../src/views/today');
let ck: typeof import('../src/views/checkin'), quick: typeof import('../src/views/quick');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => null });
  app = await import('../src/app');
  ACT = app.ACT;
  train = await import('../src/views/train');
  remind = await import('../src/views/remind');
  tod = await import('../src/views/today');
  ck = await import('../src/views/checkin');
  quick = await import('../src/views/quick');
  vi.unstubAllGlobals();
});
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
});
const t = today();
const walk = (id: string, date: string): Session => ({ id, day: 'other', name: 'Walk', min: 30, date, ex: {}, t0: 1, t1: 1, done: 1 });
const gym = (id: string, date: string): Session => ({ id, day: 'UA', name: 'Upper A', date, plan: [['bench', 1, '5-8', 150]], ex: { bench: [{ kg: 60, r: 8, ok: 1 }] }, t0: 1, t1: 2, done: 1 });

describe('someone who walks', () => {
  beforeEach(() => {
    app.S.prefs.move = 'walk';
    app.S.weights[addDays(t, -20)] = 90; // using the app for three weeks
  });
  it('has no workout days, so none to miss', () => {
    expect(workoutDays(app.S.prefs)).toEqual([]);
    const h = train.vTrain();
    expect(h).not.toContain('missed');
    expect(h).not.toContain('gym day');
    expect(h).not.toContain('workout day');
    expect(train.trainHead().sub).toBe('No walk or sport logged yet');
    app.S.lifts.a = walk('a', t);
    expect(train.trainHead().sub).toBe('Walk or sport on 1 of the last 7 days');
  });
  it('is offered no reminder for them, and an old one stays quiet', () => {
    expect(remind.remindCard()).not.toContain('days</b>');
    app.S.prefs.remind = { gym: '17:30' };
    expect(remind.remindCard()).not.toContain('data-remind="gym"');
  });
  it('sees what they did after a walk, and nothing about a plan', () => {
    app.S.lifts.a = walk('a', t);
    app.S.days[t] = { e: [], st: 5200 };
    const h = tod.trainCard(t);
    expect(h).toContain('<h2>Done today: Walk</h2>');
    expect(h).toContain('<p class="note num">Walk or sport on 1 of the last 7 days</p>');
    expect(h).toContain('<p class="note num">30 min</p>');
    expect(h).toContain('data-act="stopen"');
    expect(h).toContain('data-act="pastw" data-k="a"');
    expect(h).not.toMatch(/Next|Upper A|of 4/);
  });
  it('is not told their workouts take turns, or to start one from the + menu', () => {
    expect(quick.quickSheet().body).not.toContain('data-act="qtrain"');
    app.S.prefs.move = 'gym';
    expect(quick.quickSheet().body).toContain('data-act="qtrain"');
  });
  it('is held to no number of workouts in the weekly check-in', () => {
    app.S.lifts.a = walk('a', addDays(t, -2));
    const h = ck.checkinCard(ck.checkIn()!);
    expect(h).toContain('day with a walk or sport<');
    expect(h).not.toContain('of 4');
    expect(h).not.toContain('workouts');
  });
});

describe('someone who trains at home', () => {
  it('has workout days, not gym days', () => {
    app.S.prefs.move = 'home';
    expect(workoutDays(app.S.prefs)).toEqual([0, 1, 3, 4]);
    expect(remind.remindCard()).toContain('<b>Workout</b><small>Only on your workout days</small>');
    expect(train.vTrain()).not.toContain('gym day');
    app.S.prefs.move = 'gym';
    expect(remind.remindCard()).toContain('<b>Workout</b><small>Only on your gym days</small>');
  });
});

describe('the weekly check-in', () => {
  it('counts a day once however many workouts and walks it has', () => {
    app.S.weights[addDays(t, -20)] = 90;
    const d = addDays(t, -2);
    app.S.lifts = { g: gym('g', d), w: walk('w', d), x: walk('x', addDays(t, -3)) };
    expect(ck.checkIn()!.workouts).toBe(2);
  });
});

describe('choosing a plan', () => {
  const pick = (k: string) => ACT.planuse(k, {} as HTMLElement, {} as Event);
  it('of 3 gym days leaves nobody at "0 of 4 workouts", and one of 4 not at 3', () => {
    pick('gym3');
    expect(app.S.prefs.gymDays).toEqual([0, 2, 4]);
    app.S.lifts.g = gym('g', t);
    expect(tod.trainCard(t)).toContain('1 of 3 workouts in the last 7 days');
    pick('gym4');
    expect(app.S.prefs.gymDays).toEqual([0, 1, 3, 4]);
  });
  it('keeps the days the person picked when there are as many as the plan has', () => {
    app.S.prefs.gymDays = [1, 3, 5];
    pick('gym3');
    expect(app.S.prefs.gymDays).toEqual([1, 3, 5]);
    pick('home');
    expect(app.S.prefs.gymDays).toEqual([1, 3, 5]);
  });
  it('gives someone who walked until now a day of rest between home workouts', () => {
    app.S.prefs.move = 'walk';
    pick('home');
    expect(app.S.prefs.move).toBe('home');
    expect(app.S.prefs.gymDays).toEqual([0, 2, 4]);
  });
});
