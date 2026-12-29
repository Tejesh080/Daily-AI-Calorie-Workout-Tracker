import { beforeEach, describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';
import type { Prescription } from '../src/data/workouts';
import { afterTick, carryWeight, fillWeight, setText, restLeft, sessionMinutes, sessionProgress, sessionPrs, nextOpenSet, nextStep, nextWeight, restAlert, restNext, rirOf, sessionSummary, tookMinutes } from '../src/session';
import { PROG } from '../src/data/workouts';

beforeEach(() => setState(defaultState())); // a workout without its own list of exercises reads the programme's
const PLAN: Prescription[] = [
  ['bench', 2, '5-8', 150],
  ['row', 2, '6-10', 120],
  ['plank', 2, '30-45 s', 45],
];
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const sess = (id: string, date: string, ex: Session['ex'], done: 0 | 1 = 1, t0 = 0, t1?: number): Session => ({ id, day: 'UA', date, ex, t0, t1, done });

describe('session progress', () => {
  it('counts ticked sets against all sets and finds the first exercise with work left', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8), set(60, 7)], row: [set(50, 10), set(50, '', 0)], plank: [set('', '', 0), set('', '', 0)] }, 0);
    const p = sessionProgress(s, PLAN);
    expect(p.done).toBe(3);
    expect(p.total).toBe(6);
    expect(p.current).toBe('row');
  });
  it('leaves timed holds out of the volume', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], row: [set(50, 10)], plank: [set(10, 45)] }, 0);
    expect(sessionProgress(s, PLAN).volume).toBe(60 * 8 + 50 * 10);
  });
  it('has no current exercise once every set is ticked', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], row: [set(50, 10)], plank: [set('', 30)] }, 0);
    expect(sessionProgress(s, PLAN).current).toBeNull();
  });
  it('ignores sets of exercises that are not in the plan', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], curl: [set(10, 12)] }, 0);
    const p = sessionProgress(s, PLAN);
    expect(p.total).toBe(1);
    expect(p.volume).toBe(480);
  });
});

describe('last time without reps', () => {
  it('gives no advice to add a rep to them', () => {
    expect([nextStep([set(40, ''), set(40, '')], 2, null, false), nextStep([set('', '')], 1, null, true)]).toEqual(['', '']);
    expect(nextStep([set(40, 8), set(40, '')], 2, null, false)).toBe('Today, try one more rep on any set');
  });
});

describe('personal bests', () => {
  it('are the first weight added to an exercise done with your own weight before', () => {
    const plan: Prescription[] = [['pullup', 1, '5-8', 90], ['bench', 1, '5-8', 90]],
      old = [sess('old', '2026-11-20', { pullup: [set('', 8)], bench: [set('', 8)] })],
      now = sess('new', '2026-11-26', { pullup: [set(5, 6)], bench: [set(40, 6)] }, 0);
    expect(sessionPrs(now, old, plan)).toEqual([{ k: 'pullup', kg: 5, r: 6 }]); // the bench press only had its weight left out
    expect(sessionPrs(now, [], plan)).toEqual([]);
  });
  const history = [sess('old', '2026-11-20', { bench: [set(60, 8)], row: [set(50, 10)] })];
  it('flags a lift whose best estimated one-rep max beats every earlier session', () => {
    const s = sess('new', '2026-11-26', { bench: [set(62.5, 8), set(60, 8)], row: [set(50, 9)] }, 0);
    expect(sessionPrs(s, history, PLAN)).toEqual([{ k: 'bench', kg: 62.5, r: 8 }]);
  });
  it('does not call a first-ever log a personal best', () => {
    const s = sess('new', '2026-11-26', { bench: [set(40, 8)], row: [set(70, 10)] }, 0);
    expect(sessionPrs(s, [], PLAN)).toEqual([]);
  });
  it('skips unticked sets, timed holds, unfinished sessions and the session itself', () => {
    const s = sess('new', '2026-11-26', { bench: [set(100, 8, 0)], plank: [set(20, 60)] }, 0);
    const hist = [...history, sess('open', '2026-11-25', { bench: [set(10, 1)] }, 0), s];
    expect(sessionPrs(s, hist, PLAN)).toEqual([]);
  });
  it('does not count a tie as a personal best', () => {
    const s = sess('new', '2026-11-26', { bench: [set(60, 8)] }, 0);
    expect(sessionPrs(s, history, PLAN)).toEqual([]);
  });
});

describe('session summary', () => {
  it('reports sets, volume, whole minutes and personal bests', () => {
    const s = sess('new', '2026-11-26', { bench: [set(65, 6), set(60, 8)], row: [set(50, '', 0)] }, 1, 0, 47.4 * 60000);
    const sum = sessionSummary(s, [sess('old', '2026-11-20', { bench: [set(60, 8)] })], PLAN, 99e9);
    expect(sum).toEqual({ sets: 2, volume: 65 * 6 + 60 * 8, minutes: 47, prs: [{ k: 'bench', kg: 65, r: 6 }] });
  });
  it('times an unfinished session up to now and never reports zero minutes', () => {
    const s = sess('new', '2026-11-26', {}, 0, 1000);
    expect(sessionSummary(s, [], PLAN, 1000 + 20000).minutes).toBe(1);
  });
});

describe('how long a session takes', () => {
  it('adds up every set with its rest, about 40 seconds a set, to the nearest 5 minutes', () => {
    expect(sessionMinutes([])).toBe(0);
    // 2 x (150 + 40) + 2 x (120 + 40) + 2 x (45 + 40) seconds is 14.5 minutes.
    expect(sessionMinutes(PLAN)).toBe(15);
    expect(sessionMinutes(PROG.UA.x)).toBe(50);
    expect(sessionMinutes(PROG.LA.x)).toBe(45);
  });
  it('takes no rest after the first exercise of a superset', () => {
    // Apart: 2 x 3 x (90 + 40) s is 13 minutes. Paired: 3 x 40 + 3 x 130 s is 8.5 minutes.
    expect(sessionMinutes([['bench', 3, '8-12', 90], ['pushdown', 3, '10-15', 90]])).toBe(15);
    expect(sessionMinutes([['bench', 3, '8-12', 90, 1], ['pushdown', 3, '10-15', 90]])).toBe(10);
    // A pair flag on the last exercise has nothing to pair with, so its rest counts.
    expect(sessionMinutes([['bench', 3, '8-12', 90], ['pushdown', 3, '10-15', 90, 1]])).toBe(15);
  });
  it('never says 0 minutes for a session with a set in it, and ignores numbers it cannot read', () => {
    expect(sessionMinutes([['plank', 1, '30 s', 0]])).toBe(5);
    expect(sessionMinutes([['x', NaN, '8-12', 90], ['y', -2, '8-12', 90], ['z', 'lots' as unknown as number, '8-12', 90]])).toBe(0);
    expect(sessionMinutes([['bench', 3, '8-12', NaN]])).toBe(5);
  });
  it('times a finished workout in whole minutes, or not at all when it has no end or was left open', () => {
    expect(tookMinutes(sess('a', '2026-11-26', {}, 1, 0, 52 * 60000 + 30000))).toBe(52);
    expect(tookMinutes(sess('a', '2026-11-26', {}, 1, 0, 20000))).toBe(1);
    expect(tookMinutes(sess('a', '2026-11-26', {}, 1, 0))).toBeNull();
    expect(tookMinutes(sess('a', '2026-11-26', {}, 1, 0, 241 * 60000))).toBeNull();
    expect(tookMinutes(sess('a', '2026-11-26', {}, 1, 5000, 1000))).toBeNull();
  });
});

describe('rest timer', () => {
  it('reports seconds left and the share of the rest still to go', () => {
    expect(restLeft({ end: 60_000, total: 120 }, 0)).toEqual({ left: 60, frac: 0.5 });
    expect(restLeft({ end: 60_000, total: 120 }, 70_000)).toEqual({ left: -10, frac: 0 });
  });
});

describe('training week strip', () => {
  it('is the last seven days ending today, oldest first, with done, missed and upcoming gym days', async () => {
    const { trainWeek } = await import('../src/views/train');
    // Thursday 26 November 2026: the strip runs Fri 20 to Thu 26. Gym Mon, Tue, Thu, Sat; trained Mon 23.
    const w = trainWeek('2026-11-26', [0, 1, 3, 5], new Set(['2026-11-23']));
    expect(w.map((d) => d.date)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    expect(w.map((d) => d.letter)).toEqual(['F', 'S', 'S', 'M', 'T', 'W', 'T']);
    expect(w.map((d) => d.cls)).toEqual(['', 'gym miss', '', 'did', 'gym miss', '', 'gym']);
    expect(w.map((d) => d.now)).toEqual([false, false, false, false, false, false, true]);
    expect(w[4].label).toBe('Tuesday, workout day, missed');
    expect(w[3].day).toBe(23);
  });
});

describe('training week before the person started', () => {
  it('never marks a gym day before the start as missed', async () => {
    const { trainWeek } = await import('../src/views/train');
    const w = trainWeek('2026-12-11', [0, 1, 3, 4], new Set(), '2026-12-11');
    expect(w.some((d) => d.cls.includes('miss') || d.label.includes('missed'))).toBe(false);
    const later = trainWeek('2026-12-11', [0, 1, 3, 4], new Set(), '2026-12-01');
    expect(later.some((d) => d.cls === 'gym miss')).toBe(true);
  });
});

describe('sets and reps label', () => {
  it('is said in words, with the numbers kept on one line', async () => {
    const { setsReps } = await import('../src/views/train');
    expect(setsReps(4, '5-8')).toBe('4 sets of <span class="nw">5–8</span>');
    expect(setsReps(4, '5-8', true)).toBe('4 sets of <span class="nw">5–8&nbsp;reps</span>');
    expect(setsReps(3, '8-12 each leg')).toBe('3 sets of <span class="nw">8–12</span> each leg');
    expect(setsReps(3, '8-12 each leg', true)).toBe('3 sets of <span class="nw">8–12&nbsp;reps</span> each leg');
    expect(setsReps(3, '30-45 s', true)).toBe('3 sets of <span class="nw">30–45\u00a0s</span>');
    // typed by the person, in any way
    expect(setsReps(1, '1 min', true)).toBe('1 set of <span class="nw">1\u00a0min</span>');
    expect(setsReps(3, '10 to 12', true)).toBe('3 sets of <span class="nw">10 to 12&nbsp;reps</span>');
    expect(setsReps(3, '10 reps', true)).toBe('3 sets of <span class="nw">10</span> reps');
    expect(setsReps(3, '12, 10, 8', true)).toBe('3 sets of 12, 10, 8');
    expect(setsReps(2, 'max <b>', true)).toBe('2 sets, max &lt;b&gt;');
    expect(setsReps(2, '', true)).toBe('2 sets');
  });
});

describe('changing a workout while doing it', () => {
  const rows = (n: number) => Array.from({ length: n }, () => ({ kg: '' as const, r: '' as const, ok: 0 as const }));
  const start = async () => {
    const { PROG } = await import('../src/data/workouts');
    // planOf() and the change helpers read the person's programme from the shared state, so it must exist.
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    setState(defaultState());
    const s: import('../src/state').Session = { id: 'x', day: 'UA', date: '2026-11-26', ex: {}, t0: 0, done: 0 };
    for (const [k, n] of PROG.UA.x) s.ex[k] = rows(n);
    return s;
  };

  it('uses the programme until something is changed, then the workout keeps its own list', async () => {
    const { planOf, removeExercise } = await import('../src/session');
    const { PROG } = await import('../src/data/workouts');
    const s = await start();
    expect(planOf(s)).toEqual(PROG.UA.x);
    removeExercise(s, 'curl');
    expect(planOf(s).map((x) => x[0])).not.toContain('curl');
    expect(PROG.UA.x.map((x) => x[0])).toContain('curl'); // the programme itself is untouched
  });

  it('swaps an exercise in place, keeping its sets, reps and rest, with empty rows to fill', async () => {
    const { planOf, swapExercise } = await import('../src/session');
    const s = await start();
    s.ex.bench[0] = { kg: 60, r: 8, ok: 1 };
    expect(swapExercise(s, 'bench', 'incline')).toBe(true);
    expect(planOf(s)[0]).toEqual(['incline', 4, '5-8', 150]);
    expect(s.ex.bench).toBeUndefined();
    expect(s.ex.incline).toHaveLength(4);
    expect(s.ex.incline.every((x) => !x.ok && x.r === '')).toBe(true);
  });

  it('refuses a swap to an exercise already in the workout, or from one that is not', async () => {
    const { swapExercise } = await import('../src/session');
    const s = await start();
    expect(swapExercise(s, 'bench', 'row')).toBe(false);
    expect(swapExercise(s, 'squat', 'legpress')).toBe(false);
    expect(Object.keys(s.ex)).toHaveLength(7);
  });

  it('removes an exercise and its sets, but never the last one', async () => {
    const { planOf, removeExercise } = await import('../src/session');
    const s = await start();
    for (const k of ['row', 'ohp', 'pulldown', 'lateral', 'pushdown', 'curl']) expect(removeExercise(s, k)).toBe(true);
    expect(planOf(s).map((x) => x[0])).toEqual(['bench']);
    expect(Object.keys(s.ex)).toEqual(['bench']);
    expect(removeExercise(s, 'bench')).toBe(false);
  });

  it('adds an exercise at the end with three sets to fill, once', async () => {
    const { addExercise, planOf } = await import('../src/session');
    const s = await start();
    expect(addExercise(s, 'facepull')).toBe(true);
    expect(planOf(s).at(-1)).toEqual(['facepull', 3, '8-12', 90]);
    expect(s.ex.facepull).toHaveLength(3);
    expect(addExercise(s, 'facepull')).toBe(false);
  });

  it('takes an exercise of your own by name', async () => {
    const { addExercise, customKey, exOf, planOf } = await import('../src/session');
    expect(customKey('  cable   fly ')).toBe('u:Cable fly');
    expect(customKey('   ')).toBeNull();
    // Only plain characters are kept, so a name can never break the page or the "exercise|set|field" keys.
    expect(customKey('<b>Fly</b> "45" | 30°')).toBe('u:BFly/b 45 30');
    expect(customKey('<>|"')).toBeNull();
    expect(customKey('x'.repeat(80))!.length).toBe(42);
    const s = await start();
    addExercise(s, customKey('cable fly')!);
    expect(exOf(planOf(s).at(-1)![0]).n).toBe('Cable fly');
    expect(exOf('bench').n).toBe('Barbell bench press');
  });

  it('suggests swaps that work the same muscles first', async () => {
    const { alternatives } = await import('../src/session');
    expect(alternatives('bench')[0]).toBe('incline');
    expect(alternatives('pulldown')[0]).toBe('pullup');
    expect(alternatives('cablerow').slice(0, 3)).toEqual(['dbrow', 'bandrow', 'row']);
    expect(alternatives('deadlift').slice(0, 3)).toEqual(['rdl', 'sumo', 'dbrdl']); // a hip bridge on the floor came first
    expect(alternatives('u:Preacher curl')[0]).toBe('curl'); // one of their own has some too, by the muscles in its name
    expect(alternatives('legcurl')).toContain('rdl');
    expect(alternatives('bench')).not.toContain('bench');
    expect(alternatives('bench')).not.toContain('squat');
    expect(alternatives('bench')).not.toContain('facepull'); // rear delts are no stand-in for a chest press
  });

  it('counts progress against the changed list', async () => {
    const { planOf, removeExercise, sessionProgress } = await import('../src/session');
    const s = await start();
    const before = sessionProgress(s, planOf(s)).total;
    removeExercise(s, 'curl');
    expect(sessionProgress(s, planOf(s)).total).toBe(before - 2);
  });
});

describe('rest alert while the app is in the background', () => {
  it('plans an alert at the end of a rest that is still running', () => {
    expect(restAlert({ end: 100_000, total: 90, name: 'Bench press' }, 40_000)).toEqual({ at: 100_000, title: 'Rest over', body: 'Next: Bench press' });
    // After the last set of all, the rest leads to the walk, which has no sets.
    expect(restAlert({ end: 100_000, total: 90, name: 'the walk' }, 40_000)?.body).toBe('Next: the walk');
  });
  it('plans nothing when there is no rest, it is over, or it was already shown', () => {
    expect(restAlert(null, 0)).toBeNull();
    expect(restAlert({ end: 100_000, total: 90, name: 'Squat' }, 100_000)).toBeNull();
    expect(restAlert({ end: 100_000, total: 90, name: 'Squat', done: true }, 50_000)).toBeNull();
  });
});

describe('what comes after a ticked set', () => {
  const plan: Prescription[] = [
    ['bench', 4, '5-8', 150],
    ['row', 3, '6-10', 120],
  ];
  // `done` of `n` sets ticked, in order.
  const rows = (done: number, n: number): SetRow[] => Array.from({ length: n }, (_, i) => set(60, 8, i < done ? 1 : 0));

  it('names the next exercise once the one just done has no sets left', () => {
    const s = sess('a', '2026-12-10', { bench: rows(4, 4), row: rows(0, 3) }, 0);
    expect(restNext(s, plan, 'bench')).toBe('row');
  });
  it('stays on the exercise just done while it has sets left', () => {
    const s = sess('a', '2026-12-10', { bench: rows(2, 4), row: rows(0, 3) }, 0);
    expect(restNext(s, plan, 'bench')).toBe('bench');
  });
  it('in a superset, goes back to the first exercise after the second, and on to the second after the first', () => {
    const ss: Prescription[] = [['bench', 3, '5-8', 150, 1], ['row', 3, '6-10', 120], ['curl', 3, '8-12', 60]];
    const s = sess('a', '2026-12-10', { bench: rows(1, 3), row: rows(1, 3), curl: rows(0, 3) }, 0);
    expect(restNext(s, ss, 'row')).toBe('bench');
    expect(restNext(s, ss, 'bench')).toBe('row');
    // Once the first is done, the second carries on by itself, then the workout moves on.
    s.ex.bench = rows(3, 3);
    expect(restNext(s, ss, 'row')).toBe('row');
    s.ex.row = rows(3, 3);
    expect(restNext(s, ss, 'row')).toBe('curl');
  });
  it('in three or more exercises paired in a row, goes back to the first after the last', () => {
    const ss: Prescription[] = [['bench', 3, '5-8', 150, 1], ['row', 3, '6-10', 120, 1], ['curl', 3, '8-12', 60]];
    const s = sess('a', '2026-12-10', { bench: rows(1, 3), row: rows(1, 3), curl: rows(1, 3) }, 0);
    expect(restNext(s, ss, 'bench')).toBe('row');
    expect(restNext(s, ss, 'row')).toBe('curl');
    expect(restNext(s, ss, 'curl')).toBe('bench');
    // One that is done is passed over.
    s.ex.row = rows(3, 3);
    expect(restNext(s, ss, 'bench')).toBe('curl');
  });
  it('comes back to a skipped exercise once the one just done is finished, and names nothing when all are done', () => {
    const s = sess('a', '2026-12-10', { bench: rows(0, 4), row: rows(3, 3) }, 0);
    expect(restNext(s, plan, 'row')).toBe('bench');
    s.ex.bench = rows(4, 4);
    expect(restNext(s, plan, 'bench')).toBeNull();
  });
  it('finds the next set to do, on the exercise asked for first', () => {
    const s = sess('a', '2026-12-10', { bench: rows(1, 4), row: rows(0, 3) }, 0);
    expect(nextOpenSet(s, plan)).toEqual(['bench', 1]);
    // Bench was left for later: the next set of the row comes before going back to it.
    s.ex.bench = rows(0, 4);
    s.ex.row = rows(1, 3);
    expect(nextOpenSet(s, plan, 'row')).toEqual(['row', 1]);
    expect(nextOpenSet(s, plan)).toEqual(['bench', 0]);
    s.ex.row = rows(3, 3);
    expect(nextOpenSet(s, plan, 'row')).toEqual(['bench', 0]);
    s.ex.bench = rows(4, 4);
    expect(nextOpenSet(s, plan)).toBeNull();
  });

  // What the screen does after a tick: rest or go straight on, what the rest names, and where the page goes.
  it('within one exercise, rests, names it and brings its next set into view under the open question', () => {
    const s = sess('a', '2026-12-10', { bench: rows(1, 4), row: rows(0, 3) }, 0);
    expect(afterTick(s, plan, 'bench', true)).toEqual({ to: 'bench', name: 'Barbell bench press', jump: false, show: ['bench', 1], wait: false });
  });
  it('after the last set of an exercise, keeps the reps left question in view until it is answered', () => {
    const s = sess('a', '2026-12-10', { bench: rows(4, 4), row: rows(0, 3) }, 0);
    // The next set is the row's first, far below: moving there now would leave the question unanswered off screen.
    expect(afterTick(s, plan, 'bench', true)).toEqual({ to: 'row', name: 'Bent over barbell row', jump: false, show: ['row', 0], wait: true });
    // A timed exercise asks nothing, so the page moves on straight away.
    expect(afterTick(s, plan, 'bench', false).wait).toBe(false);
  });
  it('in a superset, goes straight on after the first without a rest, and rests after the second, both waiting on the question', () => {
    const ss: Prescription[] = [['bench', 3, '5-8', 150, 1], ['row', 3, '6-10', 120], ['curl', 3, '8-12', 60]];
    const s = sess('a', '2026-12-10', { bench: rows(1, 3), row: rows(0, 3), curl: rows(0, 3) }, 0);
    expect(afterTick(s, ss, 'bench', true)).toEqual({ to: 'row', name: 'Bent over barbell row', jump: true, show: ['row', 0], wait: true });
    s.ex.row = rows(1, 3);
    expect(afterTick(s, ss, 'row', true)).toEqual({ to: 'bench', name: 'Barbell bench press', jump: false, show: ['bench', 1], wait: true });
    // Answered, the page goes on to the first exercise's next set.
    expect(afterTick(s, ss, 'row', false).wait).toBe(false);
  });
  it('after the very last set, the rest leads to the walk and the page to the Finish button', () => {
    const s = sess('a', '2026-12-10', { bench: rows(4, 4), row: rows(3, 3) }, 0);
    // Even with the question open: waiting on it would leave Finish under the rest bar, and the question is optional.
    expect(afterTick(s, plan, 'row', true)).toEqual({ to: null, name: 'the walk', jump: false, show: null, wait: false });
    expect(afterTick(s, plan, 'row', false).wait).toBe(false);
  });
});

describe('reps left in the tank', () => {
  it('reads 0 to 3 from a set, and nothing from old sets or bad values', () => {
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 2 })).toBe(2);
    expect(rirOf({ kg: 60, r: 8, ok: 1 })).toBeNull();
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 9 } as never)).toBeNull();
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 'x' } as never)).toBeNull();
  });
});

describe('what to do next time', () => {
  const set = (r: number, rir?: number) => ({ kg: 60, r, ok: 1 as const, ...(rir != null ? { rir } : {}) });
  it('adds weight once every set reached the top of the range', () => {
    expect(nextStep([set(12), set(12), set(12)], 3, 12, false)).toBe('Today, try 2.5 kg more');
  });
  it('adds more when every set had 2 or more reps left', () => {
    expect(nextStep([set(12, 2), set(12, 3), set(12, 2)], 3, 12, false)).toBe('Today, try 5 kg more');
  });
  it('keeps the weight when the top was not reached', () => {
    expect(nextStep([set(12), set(10), set(9)], 3, 12, false)).toBe('Today, try one more rep on any set');
  });
  it('suggests the same weight again when the last set went to failure short of the range', () => {
    expect(nextStep([set(9, 1), set(8, 0), set(6, 0)], 3, 12, false)).toBe('Today, try the same weight and one more rep. Rest longer if reps drop.');
  });
  it('adds time for timed exercises', () => {
    expect(nextStep([set(45), set(45), set(45)], 3, 45, true)).toBe('Today, try 10 s longer');
    // your own weight: reps, then a harder version, never kilos
    expect(nextStep([set(15), set(15), set(15)], 3, 15, false, true)).toBe('Today, try a harder version or 2 more reps on each set');
    expect(nextStep([set(12), set(10), set(9)], 3, 15, false, true)).toBe('Today, try one more rep on any set');
    expect(nextStep([set(12), set(10), set(9)], 3, 15, false, true)).not.toMatch(/kg/);
  });
  it('talks in seconds, not reps, for a hold short of the top of the range', () => {
    const hold = { kg: '' as const, r: 40, ok: 1 as const };
    const tip = nextStep([hold, hold, hold], 3, 45, true);
    expect(tip).toBe('Today, try holding 5 s longer on one set');
    expect(tip).not.toMatch(/rep/);
    // Even when the last hold had nothing left, there is no rep to add.
    expect(nextStep([hold, hold, { ...hold, rir: 0 }], 3, 45, true)).not.toMatch(/rep/);
  });
});

describe('the weight to use next time', () => {
  const set = (kg: number | '', r: number, rir?: number) => ({ kg, r, ok: 1 as const, ...(rir != null ? { rir } : {}) });
  it('adds 2.5 kg to last time when every set reached the top of the range', () => {
    expect(nextWeight([set(62.5, 8), set(62.5, 8), set(62.5, 8), set(62.5, 8)], 4, 8, false)).toBe(65);
  });
  it('adds 5 kg when every set had 2 or more reps left', () => {
    expect(nextWeight([set(60, 12, 2), set(60, 12, 3), set(60, 12, 2)], 3, 12, false)).toBe(65);
  });
  it('starts from the heaviest set', () => {
    expect(nextWeight([set(60, 8), set(62.5, 8), set(60, 8)], 3, 8, false)).toBe(65);
  });
  it('adds about a tenth at most: 1 kg to a light weight, never 5 kg to an 8 kg raise', () => {
    // An 8 kg lateral raise with reps to spare was told to try 5 kg more (27 December 2026).
    const three = (kg: number, rir?: number) => [set(kg, 12, rir), set(kg, 12, rir), set(kg, 12, rir)];
    expect([5, 8, 9].map((kg) => nextWeight(three(kg, 3), 3, 12, false))).toEqual([6, 9, 10]);
    expect(nextStep(three(8, 3), 3, 12, false)).toBe('Today, try 1 kg more');
    expect([10, 20, 40, 47.5].map((kg) => nextWeight(three(kg, 3), 3, 12, false))).toEqual([12.5, 22.5, 42.5, 50]);
    expect([50, 60, 100].map((kg) => nextWeight(three(kg, 3), 3, 12, false))).toEqual([55, 65, 105]);
    expect([50, 60, 100].map((kg) => nextWeight(three(kg), 3, 12, false))).toEqual([52.5, 62.5, 102.5]);
  });
  it('suggests nothing when the advice is not to add weight', () => {
    expect(nextWeight([set(60, 12), set(60, 10), set(60, 9)], 3, 12, false)).toBeNull(); // short of the top
    expect(nextWeight([set(60, 12), set(60, 12)], 3, 12, false)).toBeNull(); // a set was missed
    expect(nextWeight([set(10, 45), set(10, 45)], 2, 45, true)).toBeNull(); // a hold
    expect(nextWeight([set('', 12), set('', 12)], 2, 12, false)).toBeNull(); // body weight only
    expect(nextWeight([set(60, 12)], 1, null, false)).toBeNull(); // no range to reach
  });
});

describe('a new weight carried to the later sets', () => {
  const row = (kg: number | '', ok: 0 | 1 = 0): SetRow => ({ kg, r: ok ? 8 : '', ok });
  it('moves every later set that still had the old weight', () => {
    const rows = [row(65), row(62.5), row(62.5), row(62.5)];
    expect(carryWeight(rows, 0, 62.5, 65)).toEqual([1, 2, 3]);
    expect(rows.map((x) => x.kg)).toEqual([65, 65, 65, 65]);
  });
  it('leaves done sets, earlier sets and a set changed on purpose alone, and fills empty ones', () => {
    const rows = [row(62.5), row(65), row(62.5, 1), row(50), row(''), row(62.5)];
    expect(carryWeight(rows, 1, 62.5, 65)).toEqual([4, 5]);
    expect(rows.map((x) => x.kg)).toEqual([62.5, 65, 62.5, 50, 65, 65]);
  });
  it('carries a weight typed into an empty set to the empty sets after it', () => {
    const rows = [row(40), row(''), row('')];
    expect(carryWeight(rows, 0, '', 40)).toEqual([1, 2]);
    expect(rows.map((x) => x.kg)).toEqual([40, 40, 40]);
  });
  it('carries nothing when the weight was cleared', () => {
    const rows = [row(''), row(62.5), row('')];
    expect(carryWeight(rows, 0, 62.5, '')).toEqual([]);
    expect(rows.map((x) => x.kg)).toEqual(['', 62.5, '']);
  });
});

describe('one weight for every set left', () => {
  it('fills the sets still to do and leaves done ones as they were', () => {
    const rows: SetRow[] = [{ kg: 62.5, r: 8, ok: 1 }, { kg: 62.5, r: '', ok: 0 }, { kg: '', r: '', ok: 0 }];
    expect(fillWeight(rows, 65)).toBe(2);
    expect(rows.map((x) => x.kg)).toEqual([62.5, 65, 65]);
    expect(fillWeight(rows, 65)).toBe(0);
  });
  it('never lowers a set already heavier than the suggestion', () => {
    const rows = [set(70, '', 0), set('', '', 0), set(60, '', 0)];
    expect(fillWeight(rows, 65)).toBe(2);
    expect(rows.map((x) => x.kg)).toEqual([70, 65, 65]);
  });
});

describe('a done set in words', () => {
  it('reads a lift as kg times reps and a hold in seconds, with any added weight', () => {
    expect(setText(set(62.5, 8), false)).toBe('62.5 kg × 8');
    expect(setText(set('', 40), true)).toBe('40 s');
    expect(setText(set(10, 40), true)).toBe('10 kg × 40 s');
    // no weight typed, or your own weight (home plan, 21 December 2026): the reps alone, never "0 kg × 12"
    expect(setText(set('', 12), false)).toBe('12 reps');
    expect(setText(set(0, 12), false)).toBe('12 reps');
  });
});
