import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { choosePlan, progAddExercise, progAddSession, progRemoveSession, programme } from '../src/logic';
import { plates, plateText } from '../src/plates';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

const said: string[] = [];
const drawn: string[] = [];
vi.mock('../src/feedback', async (orig) => ({ ...(await orig<Record<string, unknown>>()), refuse: (m: string) => void said.push(m) }));
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const fake: Record<string, unknown> = {
    render: () => {},
    save: () => {},
    toast: (t: string) => void said.push(t),
    go: () => {},
    openSheet: (k: string) => void drawn.push(`open ${k}`),
    closeSheet: () => {},
    renderSheet: () => void drawn.push('sheet'),
    keepFocus: (f: () => void) => f(),
    drawSheet: () => () => void drawn.push('part of the sheet'),
  };
  return new Proxy(m, { get: (t, k) => fake[k as string] ?? t[k as string] });
});

// Small things found in Training on 22 December 2026.
let app: typeof import('../src/app'), ACT: typeof ActMap;
let train: typeof import('../src/views/train');
beforeAll(async () => {
  const el = { innerHTML: '', setAttribute() {}, addEventListener() {}, scrollIntoView() {}, closest: () => null, querySelector: () => null, querySelectorAll: () => [], classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {} };
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' })); // the wall of a workout changes colour with the rest
  vi.stubGlobal('window', { addEventListener: () => {}, scrollTo() {}, setInterval: () => 0, setTimeout, clearTimeout, matchMedia: () => ({ matches: true, addEventListener() {} }) });
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => el, querySelectorAll: () => [], getElementById: () => null, body: { classList: el.classList, dataset: {} }, documentElement: { dataset: {} } });
  app = await import('../src/app');
  ACT = app.ACT;
  train = await import('../src/views/train');
  await import('../src/views/progress'); // its buttons
});
beforeEach(() => {
  said.length = drawn.length = 0;
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
});
const tap = (a: string, k = '') => ACT[a](k, {} as HTMLElement, {} as Event);
/** Types in the search box of the list of exercises. */
const type = (name: string) => void (train.pickPlace.f.q = name);
const t = today();
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 0): SetRow => ({ kg, r, ok });
const open = (ex: Session['ex'], o: Partial<Session> = {}): Session => {
  const s: Session = { id: 'now', day: 'UA', date: t, name: 'Upper A', plan: Object.keys(ex).map((k) => [k, 2, k === 'plank' ? '30-45 s' : '5-8', 0]), t0: Date.now(), done: 0, ex, ...o };
  app.S.lifts.now = s;
  app.S.active = 'now';
  return s;
};

describe('finishing a workout', () => {
  it('counts sets with their reps typed in but not ticked', () => {
    const s = open({ bench: [set(60, 8, 1), set(60, 7)], row: [set(50, '')] });
    tap('finish');
    expect(s.done).toBe(1);
    expect(s.ex.bench.map((x) => x.ok)).toEqual([1, 1]);
    expect(s.ex.row[0].ok).toBe(0); // only the weight, filled in from last time
  });
  /** Not the second of two fast taps. */
  const later = () => vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
  it('does not count a set whose tick was taken off again', () => {
    const s = open({ bench: [set(60, 8), set(60, ''), set(60, 5)] });
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|1');
    expect(s.ex.bench[1].r).toBe(8); // what was done in the set before
    later();
    tap('tickset', 'bench|1');
    expect(s.ex.bench[1]).toEqual(set(60, '')); // back to how it was
    tap('tickset', 'bench|2');
    later();
    tap('tickset', 'bench|2');
    expect(s.ex.bench[2].r).toBe(5); // typed by the person, so it stays in the box
    tap('finish');
    expect(s.ex.bench.map((x) => x.ok)).toEqual([1, 0, 0]);
  });
  it('is refused with nothing done, which would count as a workout and move the plan on', () => {
    const s = open({ bench: [set(60, ''), set(60, '')] });
    tap('finish');
    expect(s.done).toBe(0);
    expect(app.S.active).toBe('now');
    expect(said).toEqual(['Tick the sets you did first. If you did none, tap Delete workout.']);
    open({ bench: [set(60, ''), set(60, '')] }, { done: 1 });
    tap('finish');
    expect(said[1]).toBe('Tick the sets you did. To remove this workout, tap Delete workout.');
  });
});

describe('the progress of a workout', () => {
  it('counts one set as one', () => {
    open({ bench: [set(60, '')] });
    expect(train.vTrain()).toContain('<span>of 1 set</span>');
    open({ bench: [set(60, ''), set(60, '')] });
    expect(train.vTrain()).toContain('<span>of 2 sets</span>');
  });
});

describe('the history of a lift', () => {
  it('shows 5 workouts, then 20 more each time, however many there are', async () => {
    const { exerciseSheet } = await import('../src/views/exercise');
    for (let i = 0; i < 55; i++) app.S.lifts[`w${i}`] = { id: `w${i}`, day: 'UA', date: addDays(t, -i), name: 'Upper A', plan: [['bench', 1, '5-8', 90]], ex: { bench: [set(60, 8, 1)] }, t0: 1, t1: 2, done: 1 };
    const rows = () => exerciseSheet('bench').body.match(/data-act="pastw"/g)?.length;
    tap('lifthist', 'bench');
    expect(rows()).toBe(5);
    drawn.length = 0;
    tap('exolder');
    expect(rows()).toBe(25);
    expect(drawn).toEqual(['sheet']); // the whole sheet: the rows are what changed, not only the button
    tap('exolder');
    expect(rows()).toBe(45);
    tap('exolder');
    expect(rows()).toBe(55);
  });
});

describe('the programme', () => {
  it('says "1 exercise", not "1 exercises"', () => {
    const k = progAddSession('Arms');
    progAddExercise(k, 'curl');
    expect(train.vTrain()).toContain('1 exercise, ');
    for (const d of ['UA', 'LA', 'UB', 'LB']) progRemoveSession(d);
    expect(train.vTrain()).toContain('1 exercise, about\u00a05\u00a0min');
    expect(train.vTrain()).not.toContain('1 exercises');
  });
  it('never gives a new workout the name of another one', () => {
    const a = progAddSession();
    expect(programme().s[a].n).toBe('Workout 5');
    progRemoveSession('UA');
    expect(programme().s[progAddSession()].n).toBe('Workout 6');
  });
  it('asks for a second tap before an exercise is removed from it', () => {
    choosePlan('gym3');
    tap('progedit', 'FA');
    tap('pexchg', 'squat');
    vi.useFakeTimers();
    tap('pexdrop');
    expect(programme().s.FA.x.map((x) => x[0])).toContain('squat');
    vi.advanceTimersByTime(600);
    tap('pexdrop');
    vi.useRealTimers();
    expect(programme().s.FA.x.map((x) => x[0])).not.toContain('squat');
  });
});

describe('plates', () => {
  it('for a quarter kilo leave exactly what they cannot make', () => {
    expect(plates(61.25)).toEqual({ side: [20], left: 1.25 });
    expect(plateText(61.25)).toBe('Each side: 20\u00a0kg, on a 20\u00a0kg\u00a0bar, 1.25\u00a0kg short of\u00a061.25');
    for (let kg = 20; kg <= 250; kg += 0.25) {
      const p = plates(kg)!;
      expect(20 + 2 * p.side.reduce((a, x) => a + x, 0) + p.left, String(kg)).toBeCloseTo(kg, 6);
    }
  });
});

describe('swapping an exercise for one typed in', () => {
  const form = (name: string) => {
    tap('exown', name);
  };
  beforeEach(() => {
    vi.useFakeTimers();
    app.disarm();
    return () => {
      app.disarm();
      vi.useRealTimers();
    };
  });
  it('takes a second tap when sets are done, as the rows of the list do', () => {
    const s = open({ bench: [set(60, 8, 1), set(60, 7, 1)], row: [set(50, '')] });
    tap('exchg', 'bench');
    form('Cable swim');
    expect(Object.keys(s.ex).sort()).toEqual(['bench', 'row']);
    type('Cable swim');
    expect(train.exchangeSheet(s, 'bench').body).toContain('>Tap again to swap and delete 2 done sets</button>');
    type('');
    vi.advanceTimersByTime(app.ARM_MIN_MS);
    form('Cable swim');
    expect(Object.keys(s.ex).sort()).toEqual(['row', 'u:Cable swim']);
  });
  it('goes ahead at once with no set done, and when it is added', () => {
    const s = open({ bench: [set('', '')], row: [set('', '')] });
    tap('exchg', 'bench');
    form('Cable swim');
    expect(Object.keys(s.ex).sort()).toEqual(['row', 'u:Cable swim']);
    s.ex.row[0].ok = 1;
    tap('exadd');
    form('Face pull');
    expect(Object.keys(s.ex).sort()).toEqual(['facepull', 'row', 'u:Cable swim']);
  });
  it('says at once that an exercise is already in the workout', () => {
    const s = open({ bench: [set(60, 8, 1)], row: [set(50, '')] });
    tap('exchg', 'bench');
    form('Bent over row');
    expect(said).toEqual(['That exercise is already in this workout']);
    expect(train.exchangeSheet(s, 'bench').body).not.toContain('Tap again');
  });
});
