import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { ACT, setState } from '../src/app';
import { FEEDBACK_EMAIL } from '../src/config';
import { defaultState } from '../src/state';

// What a person can tell us from inside the app (owner, 30 December 2026): a food the search does not have, feedback by
// email, and the switch that stops the counting.
const said: string[] = [];
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' || k === 'render' || k === 'save' ? none : k === 'toast' ? (text: string) => void said.push(text) : t[k as string]) });
});
vi.mock('../src/foods', async (orig) => ({ ...(await orig<Record<string, unknown>>()), dbReady: () => true, findFoods: () => [] }));
const asked: string[] = [];
let how: 'sent' | 'offline' | 'failed' = 'sent';
vi.mock('../src/tally', async (orig) => ({ ...(await orig<Record<string, unknown>>()), askForFood: async (q: string) => (asked.push(q), how) }));

const results = { innerHTML: '' };
standIn();
const app = await import('../src/app');
const stored = new Map<string, string>();
let food: typeof import('../src/views/food'), settings: typeof import('../src/views/settings');
beforeAll(async () => {
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
  const find = document.querySelector.bind(document);
  document.querySelector = ((q: string) => (q === '#fres' ? results : find(q))) as typeof document.querySelector;
  food = await import('../src/views/food');
  settings = await import('../src/views/settings');
});
beforeEach(() => {
  said.length = asked.length = 0;
  stored.clear();
  results.innerHTML = '';
  how = 'sent';
  const s = defaultState();
  s.profile = { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});
const tap = (a: string) => ACT[a]('', { disabled: false } as never, {} as Event);

describe('a food the search does not have', () => {
  it('can be asked for, with only the words typed, and says it went', async () => {
    food.setQuery('  paneer kathi roll ');
    expect(results.innerHTML).toContain('data-act="askfood"');
    expect(results.innerHTML).toContain('Only these words are sent, without your name');
    await tap('askfood');
    expect(asked).toEqual(['paneer kathi roll']);
    expect(results.innerHTML).toContain('Sent. It’s on the list of foods to add.');
    expect(results.innerHTML).not.toContain('data-act="askfood"');
  });
  it('says what to do when it could not be sent, and offers it again', async () => {
    how = 'offline';
    food.setQuery('ragi mudde bowl');
    await tap('askfood');
    expect(said.at(-1)).toBe('You’re offline. Try again when you have a connection.');
    how = 'failed';
    await tap('askfood');
    expect(said.at(-1)).toBe('Couldn’t send it. Try again later.');
    expect(results.innerHTML).toContain('data-act="askfood"');
  });
});

describe('Settings', () => {
  const part = (k: string) => {
    vi.stubGlobal('location', { hash: `#settings?${k}` });
    app.route();
    return settings.vSettings();
  };
  it('has a switch that stops the counting, on until it is turned off', async () => {
    expect(part('app')).toMatch(/data-act="counttoggle"[^>]*aria-pressed="true"/);
    await tap('counttoggle');
    expect(part('app')).toMatch(/data-act="counttoggle"[^>]*aria-pressed="false"/);
  });
  it('sends feedback to the address the privacy policy gives', () => {
    expect(readFileSync(new URL('../docs/privacy-policy.md', import.meta.url), 'utf8')).toContain(`mailto:${FEEDBACK_EMAIL}`);
    expect(part('about')).toContain(`href="mailto:${FEEDBACK_EMAIL}?subject=Cals%20and%20Reps%20feedback&body=`);
  });
});
