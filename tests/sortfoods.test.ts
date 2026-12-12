import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { I, NKEYS } from '../src/nutrients';
import { sortFoods, type Food } from '../src/foods';

vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' || k === 'render' || k === 'save' || k === 'toast' ? none : t[k as string]) });
});

const food = (id: string, kcal: number | null, protein: number | null, fibre: number | null): Food => {
  const v = NKEYS.map(() => 1) as (number | null)[];
  v[I.kcal] = kcal;
  v[I.protein] = protein;
  v[I.fibre] = fibre;
  return { id, name: id, src: 'u', v, portions: [] };
};
const ids = (l: Food[]) => l.map((f) => f.id).join(',');

describe('sortFoods', () => {
  const a = food('a', 200, 10, 1);
  const b = food('b', 100, 20, null);
  const c = food('c', 300, 20, 5);
  const d = food('d', 100, null, 2);
  const e = food('e', 200, 10, 1);
  const list = [a, b, c, d, e];

  it('keeps the search order for best match', () => expect(ids(sortFoods(list, 'best'))).toBe('a,b,c,d,e'));
  it('puts the most protein first, then more protein per calorie, unknown last, ties in search order', () =>
    expect(ids(sortFoods(list, 'protein'))).toBe('b,c,a,e,d'));
  it('puts the fewest calories first, ties in search order', () => expect(ids(sortFoods(list, 'kcal'))).toBe('b,d,a,e,c'));
  it('puts the most fibre first, unknown last', () => expect(ids(sortFoods(list, 'fibre'))).toBe('c,d,a,e,b'));
  it('does not change the list it is given', () => {
    sortFoods(list, 'kcal');
    expect(ids(list)).toBe('a,b,c,d,e');
  });
});

describe('sort chips in the log sheet', () => {
  let mod: typeof import('../src/views/food');
  beforeAll(async () => {
    vi.stubGlobal('CSS', { escape: (s: string) => s });
    vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
    vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
    mod = await import('../src/views/food');
  });
  beforeEach(() => {
    setState(defaultState());
    S.myFoods = [food('Oats', 300, 5, 3), food('Oat bar', 200, 9, 1)];
    mod.openLog('b');
  });
  const tap = (k: string) => ACT.fsort(k, {} as HTMLElement, {} as Event);
  const search = (q: string) => mod.setQuery(q);

  it('show only with search results, not on the quick list', () => {
    expect(mod.foodSheet().body).not.toContain('aria-label="Sort"');
    search('oat');
    const body = mod.foodSheet().body;
    expect(body).toContain('role="group" aria-label="Sort"');
    expect(body).toContain('data-k="best" aria-pressed="true"');
    search('zzzzqq');
    expect(mod.foodSheet().body).not.toContain('aria-label="Sort"');
  });
  it('reorder the same results when tapped and reset when the sheet opens again', () => {
    search('oat');
    const first = (b: string) => b.split('<div class="rq">')[1];
    tap('kcal');
    let body = mod.foodSheet().body;
    expect(body).toContain('data-k="kcal" aria-pressed="true"');
    expect(body).toContain('Sorted per 100 g');
    expect(first(body)).toContain('Oat bar');
    mod.openLog('b');
    search('oat');
    body = mod.foodSheet().body;
    expect(body).toContain('data-k="best" aria-pressed="true"');
    expect(body).not.toContain('Sorted per 100 g');
  });
});
