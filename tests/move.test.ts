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
    expect(h.indexOf('What did you eat?')).toBeLessThan(h.indexOf('class="qgrid"'));
    expect(h.match(/data-act="qsnap"/g)).toHaveLength(1);
    expect(h.match(/data-act="qdescribe"/g)).toHaveLength(1);
    expect(h).toContain('data-act="qsearch"');
  });
});

const readSrc = (f: string) => readFileSync(f, 'utf8');
