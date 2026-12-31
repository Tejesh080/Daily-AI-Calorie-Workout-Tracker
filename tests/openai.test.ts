import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// Opening AI logging, whose code is loaded the first time it is wanted. Found on 22 December 2026: what came late on a slow
// connection was drawn over the sheet open by then, emptying the box being typed in.
const page = standIn();
const load = vi.hoisted(() => ({ wait: Promise.resolve() as Promise<unknown>, opened: [] as unknown[][] }));
vi.mock('../src/views/ai', () => ({ openAi: (...a: unknown[]) => void load.opened.push(a) }));
const app = await import('../src/app');
const { loadAi } = await import('../src/views/pro');
const food = await import('../src/views/food');
const { openWeight } = await import('../src/views/weight');
const ai = await import('../src/ai');

const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};
function gate<T = void>() {
  let open!: (v: T) => void, fail!: (e: unknown) => void;
  const p = new Promise<T>((r, x) => ((open = r), (fail = x)));
  return { p, open: (v: T) => open(v), fail: (e: unknown) => fail(e) };
}
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  app.setState(defaultState());
  app.closeSheet();
  ai.resetAiTransport();
  page.clear();
  page.doc.activeElement = null;
  load.opened.length = 0;
  loadAi.from = () => import('../src/views/ai');
});

describe('opening AI logging while its code is still loading', () => {
  beforeEach(() => ai.setAiTransport(async () => ({ items: [], note: '' })));
  it('opens the sheet that was asked for', async () => {
    food.openLog('l', '2026-12-21');
    food.setQuery('2 roti and dal');
    act('fask');
    await settle();
    expect(load.opened).toEqual([['describe', 'l', '2026-12-21', '2 roti and dal']]);
  });
  it('does not open over a sheet opened meanwhile, or once the log sheet was closed', async () => {
    const file = gate();
    loadAi.from = async () => (await file.p, import('../src/views/ai'));
    food.openLog('l', '2026-12-21');
    act('logsnap');
    app.closeSheet();
    openWeight('2026-12-21');
    file.open();
    await settle();
    expect(app.sheet).toBe('weight');
    expect(load.opened).toEqual([]);
  });
  it('says so when it cannot be loaded, and leaves the log sheet open with the words in it', async () => {
    loadAi.from = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    food.openLog('l', '2026-12-21');
    food.setQuery('2 roti and dal');
    act('fask');
    await settle();
    expect(app.sheet).toBe('food');
    expect(food.foodSheet().body).toContain('value="2 roti and dal"');
    expect(page.message()).toContain('open AI logging. Check your connection');
  });
});
