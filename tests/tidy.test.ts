import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { S, setState } from '../src/app';
import { defaultState, type Session } from '../src/state';
import { progressAll } from './progressall';

// The 21 December tidy-up: things on screen that said nothing, were wrong for half the people, or offered what the
// app cannot do yet.

const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' as const };

async function load<T>(f: () => Promise<T>): Promise<T> {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return await f();
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { ...profile };
  setState(s);
});

describe('the workout list on Progress', () => {
  it('says how long a workout took, not a total of kilos, and a bodyweight workout shows no "0 kg"', async () => {
    const progress = await load(() => import('../src/views/progress'));
    const t0 = Date.UTC(2026, 11, 18, 13, 0);
    const gym: Session = { id: 'g', day: 'UA', date: '2026-12-18', t0, t1: t0 + 52 * 60000, done: 1, ex: { bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }] } };
    const home: Session = { id: 'h', day: 'HA', date: '2026-12-17', t0, t1: t0 + 25 * 60000, done: 1, name: 'Home A', plan: [['pushup', 3, '8-15', 60]], ex: { pushup: [{ kg: '', r: 12, ok: 1 }] } };
    S.lifts = { g: gym, h: home };
    const html = progressAll(progress);
    expect(html).not.toContain('kg moved');
    expect(html).toContain('2 sets<br><small>52 min</small>');
    expect(html).toContain('1 set<br><small>25 min</small>');
  });
  it('leaves kilos out of a past bodyweight workout, and keeps them for one with weights', async () => {
    const { pastSets } = await load(() => import('../src/views/pastworkout'));
    const home: Session = { id: 'h', day: 'HA', date: '2026-12-17', t0: 0, t1: 20 * 60000, done: 1, plan: [['pushup', 2, '8-15', 60]], ex: { pushup: [{ kg: '', r: 12, ok: 1 }, { kg: '', r: 10, ok: 1 }] } };
    expect(pastSets(home)).not.toContain('kg in total');
    const gym: Session = { ...home, plan: [['bench', 1, '5-8', 150]], ex: { bench: [{ kg: 60, r: 8, ok: 1 }] } };
    expect(pastSets(gym)).toContain('>kg in total<');
  });
});

describe('the workout screen while lifting', () => {
  it('says what is next, without a running total of kilos', () => {
    const train = readFileSync('src/views/train.ts', 'utf8');
    expect(train).not.toContain('kg moved');
  });
});

describe('Settings', () => {
  it('names the days by how the person moves, and has none for walkers', async () => {
    const { settingsAll: vSettings } = await load(() => import('../src/views/settings'));
    S.prefs.move = 'gym';
    expect(vSettings()).toContain('>Gym days</p>');
    S.prefs.move = 'home';
    expect(vSettings()).toContain('>Workout days</p>');
    S.prefs.move = 'walk';
    const w = vSettings();
    expect(w).not.toContain('>Gym days</p>');
    expect(w).not.toContain('>Workout days</p>');
  });
  it('opens with the targets in use, not an advert, and keeps what AI logging is in About', async () => {
    const { settingsAll: vSettings } = await load(() => import('../src/views/settings'));
    const h = vSettings();
    expect(h).not.toContain('Cals and Reps Pro');
    expect(h.indexOf('data-act="pro"')).toBeGreaterThan(h.indexOf('class="note about-v"'));
    expect(h).not.toMatch(/[Cc]urrency|[Gg]rocer/);
  });
});

describe('the + menu', () => {
  it('logs water and steps too, as its spoken name promises', async () => {
    const q = await load(() => import('../src/views/quick'));
    const body = q.quickSheet().body;
    expect(body).toContain('<b>Log water</b>');
    expect(body).toContain('<b>Log steps</b>');
    expect(readFileSync('index.html', 'utf8')).toContain('aria-label="Add: food, weight, water, steps or a workout"');
  });
  it('takes someone in the middle of a workout to it, instead of offering to start one', async () => {
    const q = await load(() => import('../src/views/quick'));
    const { S } = await import('../src/app');
    expect(q.quickSheet().body).toContain('<b>Start workout</b>');
    S.lifts.s1 = { id: 's1', day: 'UA', date: '2026-12-22', ex: {}, t0: 1, done: 0 };
    S.active = 's1';
    expect(q.quickSheet().body).toContain('<b>Open workout</b>');
    expect(q.quickSheet().body).not.toContain('Start workout');
    // A past workout open to be fixed is not a workout in progress.
    S.lifts.s1.done = 1;
    expect(q.quickSheet().body).toContain('<b>Start workout</b>');
    S.active = null;
    delete S.lifts.s1;
  });
});

describe('Train', () => {
  it('keeps Add a workout under the list, with no Reset that would swap a home plan for the gym one', async () => {
    const { vTrain } = await load(() => import('../src/views/train'));
    const html = vTrain();
    expect(html).toContain('data-act="progadd"');
    expect(html).not.toContain('Reset to default');
    expect(html.indexOf('data-act="progadd"')).toBeGreaterThan(html.indexOf('<h2>Your workouts</h2>'));
  });
});

describe('the food log', () => {
  it('names protein, carbs and fat in words, never "24 P"', async () => {
    const { factLine, macroFacts } = await import('../src/foodlog');
    const v = new Array(40).fill(0);
    v[1] = 24;
    v[2] = 41;
    v[3] = 19;
    expect(factLine(macroFacts(v))).toBe('<b>24&nbsp;g</b>&nbsp;protein, <b>41&nbsp;g</b>&nbsp;carbs, <b>19&nbsp;g</b>&nbsp;fat');
  });
});
