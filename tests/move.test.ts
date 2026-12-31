import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { defaultState } from '../src/state';

vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'render' || k === 'save' || k === 'toast' || k === 'openSheet' ? none : t[k as string]) });
});

// Phase 2 of the product plan (21 December 2026): the welcome asks how the person likes to move, Today plans for
// it, and with AI logging on the + menu leads with "What did you eat?".
let ACT: typeof ActMap;
let app: typeof import('../src/app');
let settings: typeof import('../src/views/settings');
let food: typeof import('../src/views/food');
let ai: typeof import('../src/ai');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
  vi.stubGlobal('window', { addEventListener: () => {} });
  app = await import('../src/app');
  ACT = app.ACT;
  settings = await import('../src/views/settings');
  food = await import('../src/views/food');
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
    expect(readSrc('src/views/settings.ts')).toMatch(/if \(!movePick\) return refuse\('Choose how you like to move: walking, home workouts or gym', '\[aria-labelledby="movel"\]'\);/);
  });
  it('can be changed in Settings, and is kept at once', () => {
    expect(settings.settingsAll()).toMatch(/data-act="pmove" data-k="gym" aria-pressed="true"/);
    ACT.pmove('walk', tapped(), new Event('click'));
    expect(app.S.prefs.move).toBe('walk');
    ACT.pmove('swim', tapped(), new Event('click'));
    expect(app.S.prefs.move).toBe('walk');
  });
});

describe('the + menu', () => {
  // The owner, 26 December 2026: "I'm not able to find the main feature of this app, logging through AI". On a friend's phone
  // it was not there at all without a tester code.
  /** What the + opens: the log sheet, with everything else that can be logged at its end. */
  const plus = () => (food.openLog('d', undefined, { plus: true }), food.foodSheet().body);
  it('leads with "What did you eat?" and Photo also before AI logging is on, because an account turns it on; no Pro badges', () => {
    const h = plus();
    expect(h.indexOf('What did you eat?')).toBeLessThan(h.indexOf('id="fres"'));
    expect(h.match(/data-act="logsnap"/g)).toHaveLength(1);
    expect(h).not.toContain('PRO');
    expect(h).not.toMatch(/What did you train|tellopen/); // AI logging is for meals only (owner, 29 December 2026)
    for (const a of ['fmode" data-k="scan', 'qweight', 'qwater', 'qsteps', 'qtrain', 'qactivity']) expect(h).toContain(`data-act="${a}"`);
  });
  it('takes the typed words to the AI from the same field, first of all that comes up under it', () => {
    ai.setAiTransport(async () => ({ items: [], note: '' }) as never);
    expect(plus()).not.toContain('Estimate with AI');
    food.setQuery('2 roti and dal');
    const h = food.foodSheet().body;
    expect(h).toContain('data-act="fask"');
    expect(h).toContain('“2 roti and dal”');
    expect(h.indexOf('data-act="fask"')).toBeLessThan(h.indexOf('No match') > 0 ? h.indexOf('No match') : h.length);
    food.setQuery('');
  });
  it('says what is sent before the first words go to the AI, and nothing more once it has read a meal', async () => {
    const { WORDS_ONLY } = await import('../src/views/pro');
    ai.setAiTransport(async () => ({ items: [], note: '' }) as never);
    plus();
    food.setQuery('2 roti and dal');
    expect(food.foodSheet().body).toContain(`<p class="note faskn">${WORDS_ONLY}</p>`);
    app.S.recent = [{ id: 'ai-1', name: 'Roti and dal', src: 'u', v: [], portions: [] }];
    expect(food.foodSheet().body).not.toContain(WORDS_ONLY);
    app.S.recent = [];
    food.setQuery('');
  });
});

const readSrc = (f: string) => readFileSync(f, 'utf8');
