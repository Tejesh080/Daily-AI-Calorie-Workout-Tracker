import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { addDays, grams, today } from '../src/util';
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
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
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
/** The tile or row of a food, as it stands in the sheet. */
const cellOf = (name: string) => mod.foodSheet().body.split('data-cell="').slice(1).find((r) => r.includes(name)) ?? '';
const kOf = (f: Food) => `f:${f.id}`;
/** The sheet opened at a meal, and drawn: only what stands in it can be tapped. */
const open = () => (mod.openLog('b'), mod.foodSheet());

// A tap on a food takes it: it lies on the thali and has its number, and the log is written once, with the button (owner, 31 December 2026,
// on the look that works this way: "Yes this looks good"). Before, every + logged by itself and the row said "Added 2".
describe('a food that was taken in the log sheet', () => {
  it('says what a tap adds as long as nothing is taken', () => {
    open();
    expect(cellOf('Oats')).toContain(`aria-label="Oats, ${grams(100)}, 1 calorie. Add"`);
    expect(mod.foodSheet().body).not.toContain('class="fcell has');
    expect(mod.foodSheet().foot).toContain('class="fput none"');
  });
  it('has its number after a tap and one piece more after the next; the other foods and the log stay as they were', () => {
    const roti: Food = { ...oats, id: 'u-roti', name: 'Roti', portions: [['1 chapati', 36]] };
    S.myFoods = [roti, dal];
    open();
    tap('ftake', kOf(roti));
    expect(cellOf('Roti')).toContain('aria-label="Roti, 1 chapati. Add one more"');
    tap('ftake', kOf(roti));
    expect(cellOf('Roti')).toContain('aria-label="Roti, 2 chapatis. Add one more"');
    expect(cellOf('Roti')).toMatch(/class="fnum[^>]*aria-label="2: change how much Roti">2</);
    expect(cellOf('Dal')).toContain('. Add"');
    expect(S.days[today()]).toBeUndefined();
    expect(mod.foodSheet().foot).toContain('data-act="fput"');
    expect(mod.foodSheet().foot).not.toContain('class="fput none"');
  });
  // A row's + said "One more Roti" after every tap: the amount was in the row's small text only, and the focus is on the +.
  it('says on the + of a list row how much is taken, as a tile does', () => {
    const roti: Food = { ...oats, id: 'u-roti', name: 'Roti', portions: [['1 chapati', 36]] };
    S.myFoods = [roti];
    open();
    mod.setQuery('roti');
    const plus = () => /data-act="ftake"[^>]*aria-label="([^"]*)">/.exec(cellOf('Roti'))?.[1];
    tap('ftake', kOf(roti));
    expect(plus()).toBe('Roti, 1 chapati. Add one more');
    tap('ftake', kOf(roti));
    expect(plus()).toBe('Roti, 2 chapatis. Add one more');
    mod.setQuery('');
  });
  it('starts at the amount it was had last time', () => {
    const roti: Food = { ...oats, id: 'u-roti', name: 'Roti', portions: [['1 chapati', 36]] };
    S.myFoods = [roti];
    S.used = { 'u-roti': [3, 72, 1] };
    open();
    expect(cellOf('Roti')).toContain('aria-label="Roti, 2 chapatis, 1 calorie. Add"');
    tap('ftake', kOf(roti));
    expect(cellOf('Roti')).toMatch(/">2<\/button>/);
  });
  // It added 10 g: the rule is “a second tap one more” (docs/rules/today.md).
  it('has one more helping after a second tap where it is not counted in pieces, and one − takes a tap back', () => {
    open();
    tap('ftake', kOf(oats));
    tap('ftake', kOf(oats));
    expect(cellOf('Oats')).toContain(`aria-label="Oats, ${grams(200)}. Add one more"`);
    tap('fless', kOf(oats));
    expect(cellOf('Oats')).toContain(`aria-label="Oats, ${grams(100)}. Add one more"`);
    tap('fless', kOf(oats));
    expect(cellOf('Oats')).toContain('. Add"');
    expect(mod.foodSheet().foot).toContain('class="fput none"');
  });
  it('goes into the log with everything else that was taken, as one thing done with one Undo', () => {
    open();
    tap('ftake', kOf(oats));
    tap('ftake', kOf(dal));
    said.length = 0;
    tap('fput', '');
    expect(S.days[today()].e.map((e) => [e.name, e.slot])).toEqual([['Oats', 'b'], ['Dal', 'b']]);
    expect(said).toEqual(['Added to breakfast']);
    open();
    expect(mod.foodSheet().foot).toContain('class="fput none"'); // nothing is left from the last time
  });
});

describe('what stands on the screen after another tap', () => {
  // Banana and apple found by search, then the eight tiles: banana was not on the thali, not on a tile and not in the list, but counted.
  it('lists a food that the thali no longer draws and that has no tile, also when the tenth food came from a tile', () => {
    S.myFoods = Array.from({ length: 10 }, (_, i) => ({ ...oats, id: `u-${i}`, name: `Food number ${i}` }));
    const banana: Food = { ...oats, id: 'u-banana', name: 'Banana' },
      apple: Food = { ...oats, id: 'u-apple', name: 'Apple' };
    S.myFoods.push(banana, apple);
    const fres = { innerHTML: '' };
    Object.assign(document, { querySelector: (q: string) => (q === '#fres' ? fres : null) });
    open();
    for (const f of [banana, apple]) {
      mod.setQuery(f.name);
      tap('ftake', kOf(f));
    }
    mod.setQuery('');
    const tiles = [...fres.innerHTML.matchAll(/class="fmain" data-act="ftake" data-k="([^"]+)"/g)].map((m) => m[1]);
    expect(tiles).toHaveLength(8);
    expect(fres.innerHTML).not.toContain(kOf(banana));
    for (const k of tiles) tap('ftake', k);
    expect(fres.innerHTML).toContain(`data-cell="${kOf(banana)}"`);
    Object.assign(document, { querySelector: () => null });
  });
  // At large text there is no thali: a food put on it from its amount screen was drawn on the list only after the next redraw.
  it('lists a food that "Add and pick another" put on the thali, at large text', () => {
    Object.assign(document, { documentElement: { classList: { contains: (c: string) => c === 'bigtext' } } });
    const banana: Food = { ...oats, id: 'u-banana', name: 'Banana' };
    S.myFoods = [...Array.from({ length: 10 }, (_, i) => ({ ...oats, id: `u-${i}`, name: `Food number ${i}` })), banana];
    const fres = { innerHTML: '' };
    Object.assign(document, { querySelector: (q: string) => (q === '#fres' ? fres : null) });
    open();
    mod.pick(banana);
    tap('faddmore', '');
    expect(fres.innerHTML).toContain(`data-cell="${kOf(banana)}"`);
    Object.assign(document, { querySelector: () => null, documentElement: undefined });
  });
  const at = (q: (s: string) => unknown, all: (s: string) => unknown[] = () => []) => Object.assign(document, { querySelector: q, querySelectorAll: all });
  const clear = () => at(() => null);
  it('names the meal on the button as soon as another one is chosen for another day', () => {
    const button = { innerHTML: '' },
      box = { classList: { toggle: () => {} }, querySelector: () => button };
    mod.openLog('b', addDays(today(), -1));
    mod.foodSheet();
    tap('ftake', kOf(oats));
    at((q) => (q === '#fput' ? box : null));
    tap('fslot', 'd');
    clear();
    expect(button.innerHTML).toContain('to yesterday’s dinner');
  });
  it('opens a food from its name also when what lies on the thali is a copy of the one found', () => {
    open();
    mod.setQuery('oats');
    mod.foodSheet();
    tap('ftake', kOf(oats));
    S.myFoods = [{ ...oats }, dal]; // the same food read again, as a recent food is a copy of it
    mod.setQuery('oats');
    mod.foodSheet();
    let drawn = '';
    const cell = { classList: { contains: () => false }, set outerHTML(v: string) { drawn = v; } }; // prettier-ignore
    at(() => null, (q) => (q.includes('data-cell') ? [cell] : []));
    tap('ftake', kOf(oats));
    clear();
    mod.setQuery('');
    expect(drawn).toContain('data-act="fpick" data-k="0"');
  });
});

// With large text a food found by search stands first among the rows. Taken back off the thali, its row stays until the rows are drawn again,
// and the question before leaving draws the sheet again but leaves the rows: a tap on “Paneer bhurji” opened the food after it (31 December 2026).
describe('a row that was drawn before the sheet was worked out again', () => {
  it('opens its own food, and its + still takes it', () => {
    const seen: Food = { ...oats, id: 'u-seen', name: 'Seen' };
    S.myFoods = [oats, dal];
    open();
    const onRow = (f: Food) => ({ closest: () => ({ dataset: { cell: kOf(f) } }) }) as unknown as HTMLElement;
    // Every place says another food than the row does.
    ACT.fpick('1', onRow(oats), {} as Event);
    expect(mod.selectedFood()?.name).toBe('Oats');
    ACT.fpick('0', onRow(dal), {} as Event);
    expect(mod.selectedFood()?.name).toBe('Dal');
    // A row whose food the list no longer holds.
    S.myFoods = [seen, oats, dal];
    open();
    S.myFoods = [oats, dal];
    open();
    tap('ftake', kOf(seen));
    expect(mod.foodSheet().foot).not.toContain('class="fput none"');
  });
});

// The thali keeps its own copy of a food. “Edit recipe” from the amount screen showed the new numbers, and the thali logged the old ones.
describe('a recipe changed while it lies on the thali', () => {
  it('counts and opens as it was saved', () => {
    open();
    tap('ftake', kOf(oats));
    const saved: Food = { ...oats, v: NKEYS.map(() => 3) };
    S.myFoods = [saved, dal];
    mod.showFood(saved); // as saving the recipe does
    tap('fback', '');
    expect(mod.foodSheet().foot).toContain('>3</span> calories');
    ACT.fpick('0', { closest: () => ({ dataset: { cell: kOf(oats) } }) } as unknown as HTMLElement, {} as Event);
    expect(mod.selectedFood()?.v).toBe(saved.v);
  });
});
