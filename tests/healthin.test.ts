import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import type { Session } from '../src/state';

// Weigh-ins and workouts from Health Connect (owner, 27 December 2026: "in different app we get so many options").
const hc = vi.hoisted(() => ({ may: [] as string[], grants: [] as string[], there: true, weights: [] as unknown[], workouts: [] as unknown[], asked: [] as unknown[], from: '' }));
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true } }));
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    isAvailable: async () => ({ available: hc.there }),
    checkAuthorization: async () => ({ readAuthorized: hc.may }),
    requestAuthorization: async (o: unknown) => (hc.asked.push(o), (hc.may = hc.grants), { readAuthorized: hc.may }),
    queryAggregated: async () => ({ samples: [] }),
    readSamples: async () => ({ samples: hc.weights }),
    queryWorkouts: async (o: { startDate: string }) => ((hc.from = o.startDate), { workouts: hc.workouts }),
    openHealthConnectSettings: async () => undefined,
  },
}));
const page = standIn();
const app = await import('../src/app');
const { takeWeights, takeWorkouts, workoutName } = await import('../src/healthin');
const health = await import('../src/views/healthconnect');
const { defaultState, migrate } = await import('../src/state');
const { trainedDates } = await import('../src/logic');
const { toRecords } = await import('../src/sync/records');
const { vToday } = await import('../src/views/today');
const { settingsAll } = await import('../src/views/settings');

const T = '2026-12-21',
  at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const w = (id: string, type: string, from: number, min: number, o = {}) => ({ id, type, from, to: from + min * 60_000, km: 0, kcal: 0, ...o });
const tap = async (a: string) => {
  app.ACT[a]('', {} as HTMLElement, {} as Event);
  await new Promise((r) => setTimeout(r, 15));
};
const kept = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 20), toFake: ['Date'] });
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  Object.assign(hc, { may: [], grants: [], there: true, weights: [], workouts: [], asked: [], from: '' });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
});
afterEach(() => vi.useRealTimers());

describe('weigh-ins', () => {
  it('fill in the days without one, with the first of the day, and leave what was typed', () => {
    app.S.weights = { '2026-12-19': 81 };
    expect(takeWeights(app.S, [{ at: at(20, 21), kg: 83 }, { at: at(20, 7), kg: 81.64 }, { at: at(19, 7), kg: 90 }, { at: at(18, 7), kg: 4 }])).toBe(1);
    expect(app.S.weights).toEqual({ '2026-12-19': 81, '2026-12-20': 81.6 });
  });
  it('are offered once: one that was deleted or changed does not come back', () => {
    const got = [{ at: at(20, 7), kg: 81.6 }, { at: at(21, 7), kg: 81.4 }];
    expect(takeWeights(app.S, got)).toBe(2);
    delete app.S.weights['2026-12-20'];
    app.S.weights[T] = 80;
    expect(takeWeights(app.S, got)).toBe(0);
    expect(app.S.weights).toEqual({ [T]: 80 });
    expect(migrate(JSON.parse(JSON.stringify(app.S))).hc).toEqual(app.S.hc);
  });
});

describe('workouts', () => {
  const all = () => Object.values(app.S.lifts);
  it('come in with their name, how far and what was burned, and read the same after a restart', () => {
    expect(takeWorkouts(app.S, [w('a', 'running', at(20, 7), 32, { km: 5.24, kcal: 310.4 }), w('b', 'badminton', at(20, 18), 60, { km: 2, kcal: 0 })])).toBe(2);
    expect(all().map((s) => [s.name, s.min, s.date, s.km, s.kcal, s.done])).toEqual([['Run', 32, '2026-12-20', 5.2, 310, 1], ['Badminton', 60, '2026-12-20', undefined, undefined, 1]]);
    expect(migrate(JSON.parse(JSON.stringify(app.S))).lifts).toEqual(app.S.lifts);
    expect([...toRecords(app.S).keys()].filter((k) => k.startsWith('session/'))).toHaveLength(2);
    expect(JSON.stringify([...toRecords(app.S).values()])).not.toContain('"hc":{'); // what was offered is this phone's own
  });
  it('are offered once, and a short one or one that is not over is left out', () => {
    const got = [w('a', 'walking', at(20, 7), 25), w('b', 'walking', at(20, 9), 6), w('c', 'cycling', at(21, 19, 50), 30)];
    expect(takeWorkouts(app.S, got)).toBe(1);
    app.S.lifts = {};
    expect(takeWorkouts(app.S, got)).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 21, 22));
    expect(takeWorkouts(app.S, got)).toBe(1); // the ride is over now
  });
  it('are not there twice: from two apps, beside a workout logged here, or typed in by hand', () => {
    const gym: Session = { id: 'g', day: 'upperA', date: '2026-12-20', ex: {}, t0: at(20, 18), t1: at(20, 19), done: 1 },
      typed: Session = { id: 't', day: 'other', name: 'walk', min: 30, date: '2026-12-19', ex: {}, t0: at(20, 9), t1: at(20, 9), done: 1 };
    app.S.lifts = { g: gym, t: typed };
    expect(takeWorkouts(app.S, [w('a', 'strengthTraining', at(20, 18, 5), 50), w('b', 'walking', at(19, 7), 31), w('c', 'running', at(18, 7), 30), w('d', 'running', at(18, 7, 1), 29)])).toBe(1);
    expect(all().map((s) => s.name)).toEqual([undefined, 'walk', 'Run']);
  });
  it('wait while a workout is open here, and are the same one once it is finished', () => {
    const open: Session = { id: 'g', day: 'upperA', date: T, ex: {}, t0: at(21, 18), done: 0 };
    app.S.lifts = { g: open };
    const got = [w('a', 'strengthTraining', at(21, 18), 45)];
    expect(takeWorkouts(app.S, got)).toBe(0);
    Object.assign(open, { done: 1, t1: at(21, 18, 50) });
    expect(takeWorkouts(app.S, got)).toBe(0);
    expect(all()).toHaveLength(1);
  });
  it('a walk the phone noticed counts for someone who walks, not as a workout of someone who trains', () => {
    takeWorkouts(app.S, [w('a', 'walking', at(20, 7), 25), w('b', 'strengthTraining', at(19, 7), 25)]);
    app.S.prefs.move = 'gym';
    expect([...trainedDates(T)]).toEqual(['2026-12-19']);
    app.S.prefs.move = 'walk';
    expect(trainedDates(T).size).toBe(2);
  });
  it('have names in plain words', () => {
    expect(['tableTennis', 'soccer', 'yoga', 'martialArts', 'other', 'swimmingPool'].map(workoutName)).toEqual(['Table tennis', 'Football', 'Yoga', 'Martial arts', 'Workout', 'Swim']);
  });
});

describe('connecting', () => {
  const look = () => health.lookForHealth();
  it('is offered over Today until it is put away, and asks for all five to read and none to write', async () => {
    await look();
    expect(vToday()).toContain('Steps, weight and workouts, from Health Connect');
    hc.grants = ['steps', 'weight', 'workouts', 'distance', 'calories'];
    hc.weights = [{ startDate: new Date(at(20, 7)).toISOString(), value: 81.6 }];
    hc.workouts = [{ platformId: 'a', workoutType: 'running', startDate: new Date(at(20, 7)).toISOString(), endDate: new Date(at(20, 7, 40)).toISOString(), duration: 2400, totalDistance: 6000 }];
    await tap('sthcon');
    expect(hc.asked).toEqual([{ read: ['steps', 'weight', 'workouts', 'distance', 'calories'], write: [] }]);
    expect([app.S.prefs.health, app.S.weights, Object.values(app.S.lifts)[0].km]).toEqual([true, { '2026-12-20': 81.6 }, 6]);
    expect(page.message()).toContain('Filled in 1 weigh-in and 1 workout');
    expect(vToday()).not.toContain('Health Connect');
    expect(settingsAll()).toMatch(/Weight<\/b>[\s\S]*?hcs on">On/);
  });
  it('tells who gave it steps before there was more about the rest, once', async () => {
    await look();
    app.S.prefs.health = true;
    hc.may = ['steps'];
    await health.syncHealth();
    expect(vToday()).toContain('It can fill in your weight and workouts too');
    expect(settingsAll()).toContain('Allow more');
    await tap('hclater');
    expect(vToday()).not.toContain('Health Connect');
  });
  it('says so when nothing was allowed, and connects nothing', async () => {
    await tap('sthcon');
    expect(app.S.prefs.health).toBeUndefined();
    expect(page.message()).toContain('Nothing was allowed');
  });
  it('looks 30 days back the first time, and later only from the last look', async () => {
    app.S.prefs.health = true;
    hc.may = ['workouts'];
    await health.syncHealth();
    expect(hc.from).toBe(new Date(2026, 10, 22).toISOString());
    await health.syncHealth();
    expect(hc.from).toBe(new Date(2026, 11, 18).toISOString());
  });
  it('puts nothing into the log of whoever comes after someone who signed out meanwhile', async () => {
    app.S.prefs.health = true;
    hc.may = ['weight'];
    hc.weights = [{ startDate: new Date(at(20, 7)).toISOString(), value: 81.6 }];
    const reading = health.syncHealth();
    app.setState(defaultState());
    await reading;
    expect(app.S.weights).toEqual({});
  });
});
