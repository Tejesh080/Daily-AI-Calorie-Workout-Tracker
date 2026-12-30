import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Entry } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { today } from '../src/util';
import type { Food } from '../src/foods';

// Where the app counts (src/tally.ts): each way of logging a first food, a search that finds nothing, sync that fails.
const counted: string[] = [];
vi.mock('../src/tally', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  countFirstFood: (way: string) => void counted.push(`first_food_${way}`),
  countDaily: (e: string) => void counted.push(e),
  countOnce: (e: string) => void counted.push(e),
}));
vi.mock('../src/sync/account', () => ({ signIn: async () => 'Sign-in cancelled' }));
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client' }));
vi.mock('../src/foods', async (orig) => ({ ...(await orig<Record<string, unknown>>()), dbReady: () => true, loadDB: async () => {} }));

standIn();
const app = await import('../src/app');
const { setSyncStatus } = await import('../src/sync/hook');
const { menuDish } = await import('../src/menu');
await import('../src/views/settings');
let food: typeof import('../src/views/food'), menudish: typeof import('../src/views/menudish');
beforeAll(async () => {
  food = await import('../src/views/food');
  menudish = await import('../src/views/menudish');
  await import('../src/views/saved');
});

const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] };
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.myFoods = [oats];
  s.favs = [{ id: 'f1', name: 'Oats', t: 0, es: [{ fid: 'u-oats', name: 'Oats', g: 100, v: NKEYS.map(() => 1), id: 'e1', t: 0, slot: 'b' } as unknown as Entry] }];
  app.setState(s);
  app.closeSheet();
  vi.stubGlobal('FormData', class { constructor(private f: Record<string, string>) {} get(k: string) { return this.f[k] ?? ''; } }); // prettier-ignore
  counted.length = 0;
});
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, disabled: false } as never, {} as Event);
const logged = () => Object.values(app.S.days).flatMap((d) => d.e).length;

describe('the first food, by the way it was logged', () => {
  const ways: [string, string, () => unknown][] = [
    ['the + on a search row', 'first_food_search', () => (food.openLog('b'), food.setQuery('oat'), tap('fquick', '0'))],
    ['one of their own meals', 'first_food_saved', () => tap('ownlog', 'u-oats')],
    ['a favourite', 'first_food_saved', () => (food.openLog('b'), tap('favlog', 'f1'))],
    ['calories typed in', 'first_food_typed', () => (food.openLog('b'), app.FORMS.quick({ kcal: '300' } as never))],
    ['one of the app’s dishes', 'first_food_dish', () => menudish.logDishTo(today(), 'l', menuDish('Moong dal chilla with low-fat hung curd and papaya')!)],
  ];
  it.each(ways)('%s', (_what, event, log) => {
    log();
    expect(logged()).toBeGreaterThan(0);
    expect(counted).toContain(event);
  });
});

describe('a search that finds nothing', () => {
  it('is counted once it stays, not while the word is being typed', () => {
    vi.useFakeTimers();
    food.openLog('b');
    food.setQuery('zzq');
    vi.advanceTimersByTime(500);
    food.setQuery('oat');
    vi.advanceTimersByTime(2000);
    expect(counted).toEqual([]);
    food.setQuery('zzqx bowl');
    vi.advanceTimersByTime(2000);
    expect(counted).toEqual(['search_none']);
    vi.useRealTimers();
  });
});

describe('signing in', () => {
  it('counts a sign-in that did not happen', async () => {
    tap('signinok');
    await vi.waitFor(() => expect(counted).toContain('signin_failed'));
  });
});

describe('the app’s start', () => {
  it('counts from before the first screen is drawn, and knows whether there was a log already', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const at = main.indexOf('startTally(!!data.profile)');
    expect(at).toBeGreaterThan(main.indexOf('setState(data);'));
    expect(at).toBeLessThan(main.indexOf('route();'));
    expect(main).toContain('noteDay();');
  });
});

describe('sync', () => {
  it('counts a sync that failed, not being offline', () => {
    setSyncStatus({ state: 'offline' });
    expect(counted).toEqual([]);
    setSyncStatus({ state: 'error', error: 'x' });
    expect(counted).toEqual(['sync_failed']);
  });
});
