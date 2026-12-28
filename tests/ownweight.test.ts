import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { MORE_EX } from '../src/data/moves';
import { EX, HOME_EX, LIB, e1rm, liftScore } from '../src/data/workouts';
import { typedExercise } from '../src/exercises';
import { movementOf } from '../src/illustrations';
import { choosePlan, programme } from '../src/logic';
import { alternatives, nextStep, nextWeight, sessionPrs } from '../src/session';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';
import { progressAll } from './progressall';

// Exercises done with your own weight, and holds. Found on 22 December 2026: the home plan ("no equipment") told
// people to take "the next dumbbell" for calf raises and to put "a plate on your back" in a wall sit, said "No new
// bests" after more push-ups than ever, and its exercises were missing wherever only the gym list was read.

let train: typeof import('../src/views/train'), progress: typeof import('../src/views/progress');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {} });
  train = await import('../src/views/train');
  progress = await import('../src/views/progress');
  vi.unstubAllGlobals();
});
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});
const sets = (n: number, kg: number | '', r: number): SetRow[] => Array.from({ length: n }, () => ({ kg, r, ok: 1 }));
const open = (n: number, kg: number | '' = ''): SetRow[] => Array.from({ length: n }, () => ({ kg, r: '', ok: 0 }));
const t = today();
const past = (id: string, ago: number, plan: Session['plan'], ex: Session['ex'], name = 'Home A'): Session => {
  const date = addDays(t, -ago);
  return { id, day: 'HA', date, name, plan, ex, t0: Date.parse(date + 'T18:00'), t1: Date.parse(date + 'T18:25'), done: 1 };
};
/** The card of one exercise in a workout that is open now. */
const card = (plan: NonNullable<Session['plan']>, k: string, kg: number | '' = '') => {
  const s: Session = { id: 'now', day: 'HA', date: t, name: 'Home A', plan, t0: Date.now(), done: 0, ex: Object.fromEntries(plan.map((x) => [x[0], open(x[1], x[0] === k ? kg : '')])) };
  S.lifts.now = s;
  S.active = 'now';
  const h = train.vSession(s);
  return h.slice(h.indexOf(`id="ex-${k}"`)).split(/<div class="ex(?: [a-z ]+)?" id=/)[0];
};

describe('what to do next time', () => {
  it('is reps, then a harder version, for calf raises, pull-ups and split squats done with no weight', () => {
    choosePlan('home');
    const plan = programme().s.HB.x;
    S.lifts.p = past('p', 7, plan, { calf: sets(3, '', 20), wallsit: sets(3, '', 45) }, 'Home B');
    expect(card(plan, 'calf')).toContain('Today, try a harder version or 2 more reps on each set');
    expect(card(plan, 'calf')).toContain('<span>kg, if any</span>');
    expect(card(plan, 'wallsit')).toContain('Today, try 10 s longer<');
    for (const k of ['pullup', 'bss', 'knee', 'calf']) {
      S.lifts = { p: past('p', 7, [[k, 2, '8-12', 90]], { [k]: sets(2, '', 12) }) };
      expect(card([[k, 2, '8-12', 90]], k), k).not.toMatch(/kg more|Use [\d.]+ kg/);
    }
  });
  it('is kilos once some are added, on one line, never both', () => {
    S.lifts.p = past('p', 7, [['pushup', 3, '5-15', 60]], { pushup: sets(3, 10, 15) });
    const c = card([['pushup', 3, '5-15', 60]], 'pushup', 10);
    expect(c).toContain('Today, try 2.5 kg more');
    expect(c).toContain('Use 12.5&nbsp;kg for all sets');
    expect(c).not.toContain('harder version');
  });
  it('asks for no dumbbell on a barbell lift, and no plate on the back in a hold', () => {
    expect(nextStep(sets(3, 60, 12), 3, 12, false)).toBe('Today, try 2.5 kg more');
    expect(nextStep(sets(3, 60, 12).map((x) => ({ ...x, rir: 2 })), 3, 12, false)).toBe('Today, try 5 kg more');
    expect(nextStep(sets(3, '', 45), 3, 45, true)).toBe('Today, try 10 s longer');
  });
  it('is reps for an exercise of your own that never had a weight', () => {
    S.lifts.p = past('p', 7, [['u:Burpees', 2, '8-12', 90]], { 'u:Burpees': sets(2, '', 12) });
    const s: Session = { id: 'now', day: 'HA', date: t, name: 'X', plan: [['u:Burpees', 2, '8-12', 90]], t0: Date.now(), done: 0, ex: { 'u:Burpees': open(2) } };
    expect(train.vSession(s)).toContain('Today, try a harder version or 2 more reps on each set');
    // A bench press with the weight left out is still a bench press.
    S.lifts = { p: past('p', 7, [['bench', 2, '8-12', 90]], { bench: sets(2, '', 12) }) };
    expect(card([['bench', 2, '8-12', 90]], 'bench')).toContain('Today, try 2.5 kg more');
  });
  it('the first time, a hold is until your form slips, not until 2 reps are left', () => {
    expect(card([['plank', 1, '20-40 s', 45]], 'plank')).toContain('First time: one set is one hold of 20–40\u00a0s. Stop when you can’t keep the position.');
    expect(card([['pushup', 1, '5-15', 45]], 'pushup')).toContain('First time: one set is 5–15 in a row. Stop when you could still do 2 more.');
    expect(card([['bench', 1, '5-15', 45]], 'bench')).toContain('First time: start light. One set is 5–15 in a row. Stop when you could still do 2 more.');
  });
  it('gives no weight to use for reps alone', () => {
    expect(nextWeight(sets(3, '', 12), 3, 12, false)).toBeNull();
  });
});

describe('a new personal best', () => {
  const push: Session['plan'] = [['pushup', 3, '5-15', 60], ['plank', 1, '30-45 s', 45]];
  it('is also the most reps with your own weight, and the longest hold', () => {
    S.lifts = { a: past('a', 7, push, { pushup: sets(3, '', 10), plank: sets(1, '', 40) }), b: past('b', 0, push, { pushup: [...sets(2, '', 12), ...sets(1, '', 14)], plank: sets(1, '', 55) }) };
    expect(sessionPrs(S.lifts.b, Object.values(S.lifts), push!)).toEqual([
      { k: 'pushup', kg: 0, r: 14 },
      { k: 'plank', kg: 0, r: 55, timed: true },
    ]);
    const h = train.doneSheet(S.lifts.b).body;
    expect(h).toContain('New personal bests');
    expect(h).toContain('<span>Push-up</span><b class="num">14 reps</b>');
    expect(h).toContain('<span>Plank</span><b class="num">55 s</b>');
    expect(h).not.toContain('No new bests');
  });
  it('is not fewer reps than were done with weight added, nor reps against seconds', () => {
    const b = past('b', 0, push, { pushup: sets(1, '', 14), plank: sets(1, '', 55) });
    expect(sessionPrs(b, [past('a', 7, push, { pushup: sets(1, 5, 20), plank: sets(1, '', 60) }), b], push!)).toEqual([]);
    // The plank was set up in reps back then, so 12 was a number of reps.
    expect(sessionPrs(b, [past('a', 7, [['plank', 1, '8-12', 45]], { plank: sets(1, '', 12) }), b], push!)).toEqual([]);
  });
  it('is not claimed for reps of a lift whose weight was left out', () => {
    const p: Session['plan'] = [['bench', 1, '5-8', 150]],
      b = past('b', 0, p, { bench: sets(1, '', 12) });
    expect(sessionPrs(b, [past('a', 7, p, { bench: sets(1, '', 8) }), b], p!)).toEqual([]);
  });
  it('keeps the quarter kilos', () => {
    const p: Session['plan'] = [['bench', 1, '5-8', 150]];
    S.lifts = { a: past('a', 7, p, { bench: sets(1, 60, 8) }), b: past('b', 0, p, { bench: sets(1, 61.25, 8) }) };
    expect(train.doneSheet(S.lifts.b).body).toContain('<b class="num">61.25 kg × 8</b>');
  });
  it('is said when there is one, and nothing is said when there is none', () => {
    S.lifts = { a: past('a', 0, push, { pushup: sets(3, '', 10) }), b: past('b', 7, push, { pushup: sets(3, '', 12) }) };
    expect(train.doneSheet(S.lifts.a).body).not.toMatch(/best/i);
  });
});

describe('Strength on Progress', () => {
  it('one rep is the weight itself', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 2)).toBeGreaterThan(100);
  });
  it('is never more than 12 reps would say, and 20 reps still beat 15 of the same weight', () => {
    expect(e1rm(10, 20)).toBe(e1rm(10, 12));
    expect(e1rm(10, 20)).toBeCloseTo(14, 5);
    expect(liftScore(10, 20)).toBeGreaterThan(liftScore(10, 15));
    expect(liftScore(10, 20)).toBeLessThan(liftScore(12.5, 8));
    S.lifts = { a: past('a', 0, [['bench', 1, '8-12', 90]], { bench: sets(1, 10, 20) }), b: past('b', 7, [['bench', 1, '8-12', 90]], { bench: sets(1, 10, 15) }) };
    expect(sessionPrs(S.lifts.a, Object.values(S.lifts), [['bench', 1, '8-12', 90]]).map((p) => p.r)).toEqual([20]);
  });
  it('leaves holds out: a plank with a plate is no lift', async () => {
    const p: Session['plan'] = [['plank', 1, '30-45 s', 45], ['bench', 1, '5-8', 150]];
    S.lifts = { a: past('a', 1, p, { plank: sets(1, 10, 45), bench: sets(1, 60, 8) }) };
    expect(progress.liftChoices().map((c) => c.k)).toEqual(['bench']);
    expect((await import('../src/history')).liftHistory('plank')).toEqual([]);
  });
  it('is not shown to people who train at home or walk while no weight was lifted', () => {
    const p: Session['plan'] = [['pushup', 1, '5-15', 45]];
    S.lifts = { a: past('a', 1, p, { pushup: sets(1, '', 12) }) };
    S.prefs.move = 'home';
    expect(progressAll(progress)).not.toContain('<h2>Strength</h2>');
    S.prefs.move = 'walk';
    expect(progressAll(progress)).not.toContain('<h2>Strength</h2>');
    S.lifts.b = past('b', 0, p, { pushup: sets(1, 10, 12) });
    expect(progressAll(progress)).toContain('<h2>Strength</h2>');
  });
  it('says what is missing in the gym when workouts were finished with no weights typed', () => {
    const p: Session['plan'] = [['bench', 1, '5-15', 45]];
    expect(progressAll(progress)).toContain('Finish a workout to start tracking your main lifts.');
    S.lifts = { a: past('a', 1, p, { bench: sets(1, '', 12) }) };
    const h = progressAll(progress);
    expect(h).not.toContain('Finish a workout to start');
    expect(h).toContain('Type the kilos you lift in a workout to see them here.');
  });
  it('names a home exercise in its history', async () => {
    S.lifts = { a: past('a', 1, [['pushup', 1, '5-15', 45]], { pushup: sets(1, 10, 12) }) };
    expect((await import('../src/views/exercise')).exerciseSheet('pushup').title).toBe('Push-up');
  });
});

describe('the exercises to choose from', () => {
  it('have the home ones too, for the same muscles and in the full list', () => {
    expect(Object.keys(LIB)).toEqual([...Object.keys(EX), ...Object.keys(HOME_EX), ...Object.keys(MORE_EX)]);
    expect(alternatives('pushup')).toContain('bench');
    expect(alternatives('bench')).toContain('pushup');
    const h = train.exchangeSheet(past('a', 0, [['pushup', 1, '5-15', 45]], { pushup: open(1) }), 'pushup').body;
    for (const k of ['chairdip', 'superman', 'wallsit', 'bench']) expect(h, k).toContain(`data-k="${k}"`);
    expect(h).toContain('<b>Chair dip</b>');
  });
  it('start with the ones that need no equipment for people who train at home', () => {
    S.prefs.move = 'home';
    const h = train.exchangeSheet(past('a', 0, [['pushup', 1, '5-15', 45]], { pushup: open(1) }), null).body;
    expect(h.indexOf('data-k="superman"')).toBeLessThan(h.indexOf('data-k="squat"'));
    expect(alternatives('bwsquat', ['chair'])[0]).toBe('revlunge');
    expect(alternatives('squat')[0]).toBe('legpress');
  });
  it('are known by the name typed, whatever the capitals, spaces and plurals', () => {
    for (const [typed, k] of [['Lat pulldown', 'pulldown'], ['push ups', 'pushup'], ['Pushup', 'pushup'], ['  PLANK ', 'plank'], ['Bench press', 'bench'], ['Side plank', 'sideplank'], ['Shrugs', 'u:Shrugs']]) expect(typedExercise(typed), typed).toBe(k);
    expect(typedExercise(' ')).toBeNull();
  });
  it('stay the person\'s own when that name is already in their workouts, so its history goes on', () => {
    S.lifts = { a: past('a', 1, [['u:Lat pulldown', 1, '5-15', 45]], { 'u:Lat pulldown': sets(1, 40, 12) }) };
    expect(typedExercise('Lat pulldown')).toBe('u:Lat pulldown');
  });
});

describe('the drawing', () => {
  it('shows no gym equipment for an exercise that needs none', () => {
    const own = Object.fromEntries(Object.entries(HOME_EX).map(([k, e]) => [k, movementOf(e.n, e.m)]));
    expect(own).toEqual({ pushup: 'pushup', bwsquat: 'bwsquat', revlunge: 'bwlunge', bridge: 'bridge', chairdip: 'dip', superman: 'superman', wallsit: 'wallsit' });
  });
  it('is a raise for an upright row, and standing for a farmer\'s walk', () => {
    expect(movementOf('Upright row', '')).toBe('raise');
    expect(movementOf("Farmer's walk", '')).toBe('stand');
    expect(movementOf('Incline walk', '')).toBe('cardio');
    expect(movementOf('Dumbbell lunge', '')).toBe('lunge');
    expect(movementOf('Bulgarian split squat', '')).toBe('lunge');
  });
});
