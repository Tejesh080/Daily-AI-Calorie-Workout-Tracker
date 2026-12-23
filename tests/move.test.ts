import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { defaultState } from '../src/state';

vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'render' || k === 'save' || k === 'toast' ? none : t[k as string]) });
});

// Phase 2 of the product plan (21 December 2026): the welcome asks how the person likes to move, Today plans for
// it, and with AI logging on the + menu leads with "What did you eat?".
let ACT: typeof ActMap;
let app: typeof import('../src/app');
let settings: typeof import('../src/views/settings');
let today: typeof import('../src/views/today');
let quick: typeof import('../src/views/quick');
let ai: typeof import('../src/ai');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, getElementById: () => null });
  vi.stubGlobal('window', { addEventListener: () => {} });
  app = await import('../src/app');
  ACT = app.ACT;
  settings = await import('../src/views/settings');
  today = await import('../src/views/today');
  quick = await import('../src/views/quick');
  ai = await import('../src/ai');
});
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  ai.resetAiTransport();
});
/** A stand-in for a tapped button in a group of three. */
const tapped = () => {
  const b = (k: string) => ({ dataset: { k }, setAttribute: vi.fn() });
  return { parentElement: { classList: { remove() {} }, querySelectorAll: () => [b('walk'), b('home'), b('gym')] } } as unknown as HTMLElement;
};

describe('how do you like to move', () => {
  it('is asked on the welcome, with walking, home workouts and gym, and nothing chosen yet', () => {
    const h = settings.vWelcome();
    expect(h).toContain('How do you like to move?');
    expect([...h.matchAll(/data-act="pmove" data-k="(\w+)" aria-pressed="(true|false)"/g)].map((m) => [m[1], m[2]])).toEqual([
      ['walk', 'false'],
      ['home', 'false'],
      ['gym', 'false'],
    ]);
    // the welcome will not finish without an answer
    expect(readSrc('src/views/settings.ts')).toMatch(/if \(!movePick\) return refuse\('Choose how you like to move: walking, home workouts or gym'\);/);
  });
  it('can be changed in Settings, and is kept at once', () => {
    expect(settings.vSettings()).toMatch(/data-act="pmove" data-k="gym" aria-pressed="true"/);
    ACT.pmove('walk', tapped(), new Event('click'));
    expect(app.S.prefs.move).toBe('walk');
    ACT.pmove('swim', tapped(), new Event('click'));
    expect(app.S.prefs.move).toBe('walk');
  });
  it('gives walkers a way to log a walk and their steps on Today, not a gym day they did not choose', () => {
    const t = new Date().toISOString().slice(0, 10);
    expect(today.trainCard(t)).not.toContain('Move today');
    app.S.prefs.move = 'walk';
    const h = today.trainCard(t);
    expect(h).toContain('<h2>Move today</h2>');
    expect(h).toContain('>Log steps</button>');
    expect(h, 'the steps themselves are on the tile below').not.toMatch(/of [\d,]+ steps/);
    expect(h).toContain('data-act="qactivity"');
    expect(h).not.toContain('Gym day');
    // home exercisers have a home plan now (Phase 4): their workout, called a workout day, not a gym day
    app.S.prefs.move = 'home';
    expect(today.trainCard(t)).not.toContain('Move today');
  });
});

describe('the + menu', () => {
  it('offers nothing about AI without AI logging: no locked tiles, no Pro badges', () => {
    const h = quick.quickSheet().body;
    expect(h).not.toContain('What did you eat?');
    expect(h).not.toContain('data-act="qsnap"');
    expect(h).not.toContain('data-act="qdescribe"');
    expect(h).not.toContain('PRO');
    for (const a of ['qsearch', 'qscan', 'qweight', 'qwater', 'qsteps', 'qtrain', 'qactivity']) expect(h).toContain(`data-act="${a}"`);
  });
  it('leads with "What did you eat?" when AI logging is on, and offers snap and describe only there', () => {
    ai.setAiTransport(async () => ({ items: [], note: '' }) as never);
    const h = quick.quickSheet().body;
    expect(h.indexOf('What did you eat?')).toBeLessThan(h.indexOf('data-act="qsearch"'));
    expect(h.match(/data-act="qsnap"/g)).toHaveLength(1);
    expect(h.match(/data-act="qdescribe"/g)).toHaveLength(1);
    expect(h).toContain('data-act="qsearch"');
  });
  // It was seven tiles of one size, so nothing was the thing to tap, and none said anything about the day.
  it('has one filled button: the search, or "What did you eat?" where the AI can read a meal', () => {
    const filled = () => [...quick.quickSheet().body.matchAll(/<button class="qask" data-act="(\w+)"/g)].map((m) => m[1]);
    expect(filled()).toEqual(['qsearch']);
    ai.setAiTransport(async () => ({ items: [], note: '' }) as never);
    expect(filled()).toEqual(['qdescribe']);
    expect(quick.quickSheet().body).toMatch(/<button class="card qfind" data-act="qsearch"/);
  });
  it('puts the barcode beside the search, and the rest in one card under them', () => {
    const h = quick.quickSheet().body;
    expect(h).toMatch(/<div class="qtop">.*data-act="qsearch".*data-act="qscan".*<\/div><div class="card led qlist">/s);
    // With the AI on, both rows are parted at one place: they stood 26 px apart, the camera narrower than the barcode.
    ai.setAiTransport(async () => ({ items: [], note: '' }) as never);
    expect(quick.quickSheet().body).toMatch(/^<div class="qtop">(?:(?!<\/div>).)*data-act="qdescribe".*data-act="qsnap".*data-act="qsearch".*data-act="qscan"(?:(?!<\/div>).)*<\/div><div class="card led qlist">/s);
    expect(h.split('class="card led qlist">')[1].match(/<div class="lrow"><button class="lgo" data-act="(\w+)"/g)).toHaveLength(5);
  });
  it('says beside each what the day has of it already, and nothing where it has none', async () => {
    const { S } = await import('../src/app');
    const { addDays, today } = await import('../src/util');
    const T = today(), Y = addDays(T, -1);
    S.weights[T] = 84.5;
    S.days[T] = { e: [], w: 1750, st: 7820 };
    delete S.days[Y];
    const say = (d: string) => quick.quickLines(d).map((l) => [l.act, l.value]);
    expect(say(T).slice(0, 3)).toEqual([['qweight', '84.5 kg'], ['qwater', '1.75 L'], ['qsteps', '7,820']]);
    expect(say(T)[3]).toEqual(['qtrain', 'Upper body A']);
    expect(say(T)[4]).toEqual(['qactivity', 'Walk, run or sport']);
    // The menu logs for the day that is looked at, so its numbers are that day's.
    expect(say(Y).slice(0, 3)).toEqual([['qweight', ''], ['qwater', ''], ['qsteps', '']]);
    // A day ticked before there were counts reads as on Today: the goal, reached.
    S.days[Y] = { e: [], steps: 1 } as never;
    expect(say(Y)[2]).toEqual(['qsteps', '10,000']);
    S.weights = {};
    S.days = {};
  });
  it('opens with the numbers of the day on screen, not of today', async () => {
    const { S } = await import('../src/app');
    const { showDay } = await import('../src/views/today');
    const { addDays, today } = await import('../src/util');
    const T = today(), Y = addDays(T, -1);
    S.days[T] = { e: [], st: 7820 };
    S.days[Y] = { e: [], st: 3410 };
    showDay(Y);
    const then = quick.quickSheet().body;
    showDay(null);
    expect(then).toContain('3,410');
    expect(then).not.toContain('7,820');
    expect(quick.quickSheet().body).toContain('7,820');
    S.days = {};
  });
});

const readSrc = (f: string) => readFileSync(f, 'utf8');
