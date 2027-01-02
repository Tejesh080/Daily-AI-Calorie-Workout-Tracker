import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { addDays, today } from '../src/util';
import { NKEYS } from '../src/nutrients';
import type { Food } from '../src/foods';

// Opening a sheet draws into the page, which a test has none of.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' ? () => {} : t[k as string]) });
});

// The food views register page listeners when loaded, so give them a page to register on.
let mod: typeof import('../src/views/food');
const inputListeners: ((e: unknown) => void)[] = [];
const typeInSearch = (value: string) => {
  vi.stubGlobal('window', { setTimeout: () => 0 });
  for (const f of inputListeners) try { f({ target: { id: 'fq', value } }); } catch { /* other screens' listeners need a page */ }
};
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: (t: string, f: (e: unknown) => void) => void (t === 'input' && inputListeners.push(f)), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
  mod = await import('../src/views/food');
});
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T19:40:00'), toFake: ['Date'] }); // before five in the morning the sheet has a line more
  setState(defaultState());
});
afterEach(() => void vi.useRealTimers());

describe('the log sheet', () => {
  it('says of each other way to add when it is the right one, and has the barcode in the search box', () => {
    const { body } = mod.foodSheet();
    for (const w of ['Food label</b><small>Copy it from a packet', 'Calories only</b><small>If you know the number', 'Home recipe</b><small>From its ingredients']) expect(body).toContain(w);
    expect(body).toMatch(/<div class="fbox"><input id="fq"[^>]*><button id="fscan"[^>]*data-k="scan" aria-label="Type barcode">/);
    expect(body).toContain('aria-label="Other ways to add"');
    expect(body).not.toContain('class="ghost sm"');
  });

  it('shows the other ways to add until something is typed, then gives their room to the results', () => {
    mod.setQuery('');
    expect(mod.foodSheet().body).toMatch(/<div id="fmore">[\s\S]*Food label/);
    mod.setQuery('paneer');
    expect(mod.foodSheet().body).toMatch(/<div id="fmore" hidden>/);
    expect(mod.foodSheet().body).toMatch(/id="fscan"[^>]* hidden>/); // the clear button stands there
    mod.setQuery('');
  });

  // The owner, 25 December 2026, on idea 2: "search first". The first food started halfway down the screen, under a row for the
  // day and one for the meal that are right already nearly every time.
  it('says the day in one line under its title and starts with the search; the day and the meal open from that line', () => {
    const y = addDays(today(), -1);
    mod.openLog('d');
    const read = (h = '') => h.replace(/<[^>]+>/g, '');
    expect(mod.foodSheet().title).toBe('Log dinner');
    expect(read(mod.foodSheet().sub)).toBe('Today. Change day or meal');
    expect(mod.foodSheet().sub).toContain('data-act="fwhen" aria-expanded="false"');
    expect(mod.foodSheet().body.trimStart()).toMatch(/^<div id="fai">(?:(?!<input)[\s\S])*<\/div><div class="fbox"><input id="fq"/); // only the way into AI logging before it
    expect(mod.foodSheet().body).not.toMatch(/aria-label="(?:Day|Meal)"/);
    const tap = (a: string, k = '') => {
      try {
        ACT[a](k, {} as never, {} as never);
      } catch {
        /* drawing the sheet needs a page */
      }
    };
    tap('fwhen');
    expect(mod.foodSheet().sub).toContain('aria-expanded="true"');
    expect(mod.foodSheet().body).toMatch(/^<div class="fwhen"><div class="chips fday" role="group" aria-label="Day">[\s\S]*aria-label="Meal"[\s\S]*<input id="fq"/);
    // They stay open for both to be changed, and what was chosen is what the lines say.
    tap('fday', y);
    tap('fslot', 'l');
    expect(mod.foodSheet().title).toBe('Log lunch');
    expect(read(mod.foodSheet().sub)).toBe('Yesterday. Change day or meal');
    expect(mod.foodSheet().body).toContain('class="fwhen"');
    // A second tap, or the sheet opened anew, puts them away.
    tap('fwhen');
    expect(mod.foodSheet().body).not.toContain('class="fwhen"');
    tap('fwhen');
    mod.openLog('b', y);
    expect(mod.foodSheet().body).not.toContain('class="fwhen"');
  });

  it('closes the keyboard on the Search key in the food and ingredient boxes only', () => {
    expect(mod.closesKeyboardOn('Enter', 'fq')).toBe(true);
    expect(mod.closesKeyboardOn('Enter', 'fq', true)).toBe(false);
    expect(mod.closesKeyboardOn('Enter', 'rq')).toBe(true);
    expect(mod.closesKeyboardOn('a', 'fq')).toBe(false);
    expect(mod.closesKeyboardOn('Enter', 'fg')).toBe(false);
  });
});

describe('the words on the log sheet', () => {
  const food = (id: string, name: string, src: Food['src'], extra: Partial<Food> = {}): Food => ({ id, name, src, v: NKEYS.map(() => 1), portions: [], ...extra });

  it('names the + menu Add and keeps only the short lines that say something', async () => {
    const q = await import('../src/views/quick');
    const s = q.quickSheet();
    expect(s.title).toBe('Add');
    expect(s.sub).toBeFalsy();
    const subs = Object.fromEntries(q.QUICK.map((t) => [t.name, t.sub]));
    expect(subs['Search food']).toBe('');
    expect(subs['Scan barcode']).toBe('');
    expect(subs['Log weight']).toBe('');
    expect(subs['Log water']).toBe('');
    expect(subs['Log steps']).toBe('');
    expect(subs['Start workout']).toBe('');
    expect(subs['Log a walk or sport']).toBe(''); // one name for it everywhere, and it says all there is to say
    // AI logging is not a tile: without it nothing about it shows, with it the menu leads with "What did you eat?".
    expect(subs['Snap a meal']).toBeUndefined();
    expect(subs['Describe meal']).toBeUndefined();
    expect(s.body).not.toContain('Indian foods, recents');
    expect(s.body).not.toContain('training plan');
  });

  it('still says which day the + menu will log to when it is not today', async () => {
    const q = await import('../src/views/quick');
    const { showDay } = await import('../src/views/today');
    showDay(addDays(today(), -1));
    expect(q.quickSheet().sub).toBe('For yesterday');
    showDay(today());
  });

  it('tags only your own foods in the list, and does not explain where the amounts come from', () => {
    const rec = food('i1', 'Dal tadka', 'i');
    const mine = food('u1', 'My bar', 'u');
    const home = food('r1', 'Home curry', 'r');
    const usda = food('s1', 'Rice', 's');
    S.myFoods = [mine, home];
    S.recent = [rec, usda] as never;
    S.used = { s1: [3, 300, 1], u1: [3, 40, 1] };
    mod.openLog('b');
    const { body } = mod.foodSheet();
    expect(body).toContain('Your foods');
    expect(body).not.toMatch(/as last time|last amount/);
    expect(body).not.toContain('USDA');
    expect(body).not.toContain('INDB');
    expect(body).not.toContain('Home recipe</span>');
    expect(body).not.toContain('class="tag"'); // a tile has no room for it, a row of the search says it
    mod.setQuery('My bar');
    expect(mod.foodSheet().body).toContain('<span class="tag">Yours</span>');
    expect(body).not.toContain('<span class="tag">Recipe estimate</span>');
    expect(body).not.toContain('<span class="tag">Indian recipe</span>');
    expect(body).toContain('300\u00a0g, ');
  });

  it('uses plain words for the empty and loading states', () => {
    expect(mod.noMatchHtml('paneer tikka', true)).toContain('No match. Try fewer words.');
    expect(mod.noMatchHtml('paneer tikka', true)).toContain('Add “paneer tikka” from a food label');
    expect(mod.noMatchHtml('x', true)).not.toContain('nutrition label');
    expect(mod.loadingNote(false)).toBe('Loading foods…');
    expect(mod.loadingNote(true)).toBe('The food list didn’t load. Check your connection. Foods you saved still work.');
  });

  it('offers adding by calories beside a food label when nothing matches, and the form opens with the query as its name', () => {
    const nm = mod.noMatchHtml('nani ka <kadhi>', true);
    expect(nm).toContain('data-act="fmode" data-k="quick">Add “nani ka &lt;kadhi&gt;”, calories only</button>');
    expect(nm).toContain('data-k="custom">Add “nani ka &lt;kadhi&gt;” from a food label');
    expect(nm).toContain('class="chips wrapc nomatch"');
    // The query is carried in the sheet's state: open the log sheet, search, then open Quick add.
    mod.openLog('b');
    typeInSearch('nani ka kadhi chawal');
    expect(mod.quickBody()).toContain('name="name" maxlength="60" value="nani ka kadhi chawal"');
    typeInSearch('a"><b');
    expect(mod.quickBody()).toContain('value="a&quot;&gt;&lt;b"');
  });

  it('is headed by the name of the food, with where its numbers come from under it', () => {
    // "How much?" stood in the largest letters, and what it was about in small ones under it.
    const head = (f: Food) => (mod.showFood(f), [mod.foodSheet().title, mod.foodSheet().sub]);
    expect(head(food('i1', 'Dal <tadka>', 'i'))).toEqual(['Dal &lt;tadka&gt;', 'Indian recipe']);
    expect(head(food('f1', 'Butter', 'f', { diet: 'v' }))[1]).toMatch(/^<i class="diet dv" role="img" aria-label="Veg" title="Veg"><\/i>US food data$/);
    expect(head(food('o1', 'Bar', 'o', { brand: 'Yoga & Co' }))[1]).toBe('Yoga &amp; Co, from its barcode');
    expect(head(food('u1', 'Mine', 'u'))[1]).toBe('Your own food');
    mod.openLog('b', addDays(today(), -1));
    expect(head(food('u1', 'Mine', 'u'))[1]).toBe('Your own food, for yesterday');
    mod.openLog('b', today());
    mod.showFood(food('u1', 'Mine', 'u'));
    expect(mod.foodSheet().body).not.toContain('Mine');
  });

  it('shows the food’s picture beside its calories, outside of what is drawn again as the amount is typed', () => {
    const body = (f: Food) => (mod.showFood(f), mod.foodSheet().body);
    expect(body(food('9000022', 'Jowar roti (sorghum)', 'r'))).toMatch(/<div class="ftw"><div id="fprev">.*<\/div><img class="ftp" src="[^"]*jowar-roti[^"]*" alt=""/s);
    expect(body(food('x1', 'Something nobody drew', 'r'))).not.toContain('ftp');
  });

  it('has the four numbers of Calories only two by two, with none alone on a row', () => {
    expect(mod.quickBody()).toContain('<form data-form="quick" class="form two"');
  });

  it('labels the amount box the same for a new food and in Edit food, and heads the list Micronutrients', () => {
    const detail = (f: Food) => (mod.showFood(f), mod.foodSheet().body);
    const dtl = detail(food('i1', 'Dal tadka', 'i'));
    expect(dtl).toContain('>Amount (g)<');
    expect(dtl).not.toContain('Amount in grams');
    expect(dtl).toContain('Micronutrients');
    expect(dtl).not.toContain('>Vitamins and minerals<');
    expect(dtl).toContain('Estimate for a standard recipe (Indian Nutrient Databank). Your oil and ghee may differ. No vitamin B12 data.');
    expect(detail(food('r1', 'Curry', 'r'))).toContain('Estimate for a typical home recipe.');
    expect(detail(food('o1', 'Bar', 'o'))).toContain('From Open Food Facts, added by users. Check it against the pack.');
    expect(detail(food('n1', 'Paneer', 'n'))).toContain('Measured, from the official Indian food tables. What was not measured is left blank.');
    S.myFoods = [food('u1', 'Mine', 'u')];
    expect(detail(S.myFoods[0])).toContain('Delete from your foods');
  });
});
