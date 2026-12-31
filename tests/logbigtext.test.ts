import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import type { Food } from '../src/foods';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';

// At large text the log sheet had the day, the meal and the other ways to add above the search box, so the most used
// foods started near the bottom of the screen (audit finding 5 in #237). Now the foods stand right under the field at every
// size and the other ways after them; from large text up the foods are rows, and the thali leaves its room to them.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' || k === 'render' || k === 'save' || k === 'toast' ? none : t[k as string]) });
});

let big = false;
let mod: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('document', {
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null,
    documentElement: { classList: { contains: (c: string) => c === 'bigtext' && big } },
  });
  vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
  mod = await import('../src/views/food');
});
beforeEach(() => setState(defaultState()));

const order = (body: string) => ['aria-label="Meal"', 'id="fthali"', 'id="fq"', 'id="fres"', 'aria-label="Other ways to add food"'].map((x) => body.indexOf(x));
const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 100), portions: [['1 bowl', 150]] };

describe('the log sheet at large text', () => {
  it('has the foods as tiles under the thali at normal text, and the meals in its header', () => {
    big = false;
    S.myFoods = [oats];
    mod.openLog('b');
    const { body, head } = mod.foodSheet(),
      [meals, thali, q, res, ways] = order(body);
    expect(head).toContain('aria-label="Meal"');
    expect(meals).toBe(-1);
    expect(thali).toBeLessThan(q);
    expect(q).toBeLessThan(res);
    expect(res).toBeLessThan(ways);
    expect(body).toContain('<div class="fgrid">');
  });
  it('has them as rows from large text up, without the thali, and the meals on top of the page', () => {
    big = true;
    S.myFoods = [oats];
    mod.openLog('b');
    const { body, head, title } = mod.foodSheet(),
      [meals, thali, q, res, ways] = order(body);
    expect(head).toBeUndefined();
    expect(title).toBe('Log breakfast'); // in sight there
    expect(meals).toBeGreaterThan(-1);
    expect(thali).toBe(-1);
    expect(meals).toBeLessThan(q);
    expect(q).toBeLessThan(res);
    expect(res).toBeLessThan(ways);
    expect(body).not.toContain('class="fgrid"');
    // As on Today: how much and the calories under the name, and a + that says what it takes.
    expect(body).toMatch(/<div class="rq" data-cell="f:u-oats">[\s\S]*<b>Oats[\s\S]*1 bowl<[\s\S]*150&nbsp;calories[\s\S]*data-act="ftake"/);
    expect(body).not.toContain('data-act="fless"');
    ACT.ftake('f:u-oats', {} as HTMLElement, {} as Event);
    expect(mod.foodSheet().body).toMatch(/<div class="rq has" data-cell="f:u-oats">[\s\S]*data-act="fless"/);
  });
});

// A food found by search has no place among the nine. It was counted on the button and logged, and stood nowhere once the
// search was cleared (31 December 2026).
describe('a food taken that is not among the ones shown', () => {
  const many = Array.from({ length: 12 }, (_, i): Food => ({ ...oats, id: `u-${i}`, name: `Food ${String.fromCharCode(65 + i)}` }));
  const take = (f: Food) => {
    mod.setQuery(f.name);
    mod.foodSheet();
    ACT.ftake(`f:${f.id}`, {} as HTMLElement, {} as Event);
    mod.setQuery('');
    return mod.foodSheet().body;
  };
  const listed = (body: string, f: Food) => body.includes(`data-cell="f:${f.id}"`);
  it('is listed under the field at large text, where there is no thali', () => {
    big = true;
    S.myFoods = many;
    mod.openLog('b');
    expect(listed(mod.foodSheet().body, many[11])).toBe(false);
    expect(listed(take(many[11]), many[11])).toBe(true);
  });
  it('is listed at normal text once the thali is full', () => {
    big = false;
    S.myFoods = many;
    mod.openLog('b');
    for (const f of many.slice(0, 8)) ACT.ftake((mod.foodSheet(), `f:${f.id}`), {} as HTMLElement, {} as Event);
    expect(listed(take(many[11]), many[11])).toBe(false); // nine: it lies on the thali
    expect(listed(take(many[10]), many[11])).toBe(true);
  });
});
