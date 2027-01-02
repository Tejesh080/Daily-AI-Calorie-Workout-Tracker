import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { today } from '../src/util';
import type { Food } from '../src/foods';

// Opening or redrawing a sheet draws into the page, which a test has none of. What a message says is kept.
const said: string[] = [];
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' || k === 'render' || k === 'save' ? none : k === 'toast' ? (text: string) => void said.push(text) : t[k as string]) });
});

let mod: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  // At large text the usual foods are rows, as in a search; as tiles they are in tests/foodtiles.test.ts.
  vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => c === 'bigtext' } }, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
  vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
  mod = await import('../src/views/food');
});

const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] };
const dal: Food = { id: 'u-dal', name: 'Dal', src: 'u', v: NKEYS.map(() => 1), portions: [] };
beforeEach(() => {
  setState(defaultState());
  S.myFoods = [oats, dal];
});
const tap = (a: string, k: string) => ACT[a](k, {} as HTMLElement, {} as Event);
const rowOf = (body: string, name: string) => body.split('<div class="rq">').find((r) => r.includes(`<b>${name}`)) ?? '';

describe('the added mark on log sheet rows', () => {
  it('shows a plain + before anything is added', () => {
    mod.openLog('b');
    const row = rowOf(mod.foodSheet().body, 'Oats');
    expect(row).toContain('aria-label="Add ');
    expect(row).not.toContain('Added');
  });

  it('shows Added after one tap and Added 2 after two, with a name that holds the words shown', () => {
    mod.openLog('b');
    mod.foodSheet();
    tap('fquick', '0');
    let body = mod.foodSheet().body;
    const oatsRow = rowOf(body, 'Oats');
    expect(oatsRow).toContain('>Added<');
    expect(oatsRow).toContain('aria-label="Added: add Oats again"');
    expect(rowOf(body, 'Dal')).not.toContain('Added');
    tap('fquick', String(0));
    body = mod.foodSheet().body;
    expect(rowOf(body, 'Oats')).toContain('>Added 2<');
    expect(rowOf(body, 'Oats')).toContain('aria-label="Added 2: add Oats again"');
    expect(S.days[today()].e).toHaveLength(2);
  });

  it('says the amount in the words of the row that was tapped', () => {
    // The row read "2 chapatis (72 g)" and the message after its + "Added 72 g to breakfast".
    const roti: Food = { ...oats, id: 'u-roti', name: 'Roti', portions: [['1 chapati', 36]] };
    S.myFoods = [roti];
    said.length = 0;
    mod.openLog('b');
    expect(mod.foodSheet().body).toContain('>1 chapati, ');
    tap('fquick', '0');
    expect(said.pop()).toBe('Added 1 chapati to breakfast');
    S.used = { 'u-roti': [3, 72, 1] };
    mod.openLog('b');
    expect(mod.foodSheet().body).toContain('2 chapatis (72\u00a0g), ');
    tap('fquick', '0');
    expect(said.pop()).toBe('Added 2 chapatis (72\u00a0g) to breakfast');
  });

  it('adds again through the same path when the tick is tapped, and never removes', () => {
    mod.openLog('b');
    mod.foodSheet();
    tap('fquick', '0');
    expect(rowOf(mod.foodSheet().body, 'Oats')).toContain('data-act="fquick"');
    tap('fquick', '0');
    expect(S.days[today()].e).toHaveLength(2);
  });

  it('counts down with Undo last', () => {
    mod.openLog('b');
    mod.foodSheet();
    tap('fquick', '0');
    tap('fquick', '0');
    tap('fundo', '');
    expect(rowOf(mod.foodSheet().body, 'Oats')).toContain('>Added<');
    tap('fundo', '');
    expect(rowOf(mod.foodSheet().body, 'Oats')).not.toContain('Added');
  });

  it('clears when the sheet is opened again', () => {
    mod.openLog('b');
    mod.foodSheet();
    tap('fquick', '0');
    mod.openLog('b');
    expect(rowOf(mod.foodSheet().body, 'Oats')).not.toContain('Added');
  });
});
