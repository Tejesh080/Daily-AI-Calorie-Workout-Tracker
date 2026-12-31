import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { addDays, today } from '../src/util';
import { NKEYS } from '../src/nutrients';
import type { Food } from '../src/foods';

// Opening a sheet draws into the page, which a test has none of.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' ? () => {} : t[k as string]) });
});

// The food views register page listeners when loaded, so give them a page to register on.
let mod: typeof import('../src/views/food');
const inputListeners: ((e: unknown) => void)[] = [];
const typeInSearch = (value: string) => {
  vi.stubGlobal('window', { setTimeout: () => 0 });
  for (const f of inputListeners) try { f({ target: { id: 'fq', value } }); } catch { /* other screens' listeners need a page */ }
};
beforeAll(async () => {
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('document', { addEventListener: (t: string, f: (e: unknown) => void) => void (t === 'input' && inputListeners.push(f)), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
  mod = await import('../src/views/food');
});
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T19:40:00'), toFake: ['Date'] }); // before five in the morning the sheet has a line more
  setState(defaultState());
});
afterEach(() => void vi.useRealTimers());

describe('the log sheet', () => {
  // "There is hell lot of text everywhere" (the owner): each of the other ways has its name and no line about it.
  it('names each other way to add, and has the barcode in the box as well', () => {
    const { body } = mod.foodSheet(),
      ways = body.slice(body.indexOf('aria-label="Other ways to add food"'));
    expect([...ways.matchAll(/<button class="fway"[^>]*>([^<]+)<\/button>/g)].map((m) => m[1])).toEqual(['Type barcode', 'Food label', 'Calories only', 'Home recipe', 'Your food log', 'Another day']);
    expect(ways).not.toContain('<small>');
    expect(body).toMatch(/<div class="ffield"><label for="fq">What did you eat\?<\/label><input id="fq"[^>]*><button id="fscan"[^>]*data-k="scan" aria-label="Type barcode">/);
  });

  it('shows the other ways to add until something is typed, then gives their room to the results', () => {
    mod.setQuery('');
    expect(mod.foodSheet().body).toMatch(/<div id="fmore">[\s\S]*Food label/);
    mod.setQuery('paneer');
    expect(mod.foodSheet().body).toMatch(/<div id="fmore" hidden>/);
    expect(mod.foodSheet().body).toMatch(/id="fscan"[^>]* hidden>/); // the clear button stands there
    expect(readFileSync('src/styles.css', 'utf8')).toContain('.ffield input[type=search]:not(:placeholder-shown){padding-right:20px}'); // and not 58 px in from the edge
    mod.setQuery('');
  });

  // One tap on the + and the foods are there (owner, 31 December 2026). The day is right nearly every time, so it is one button at the end;
  // on another day than today it stands on top, where the food goes.
  it('has the four meals as its head, then the thali, the field and the foods; the days come when they are asked for', () => {
    const y = addDays(today(), -1);
    mod.openLog('d');
    expect(mod.foodSheet().title).toBe('Log dinner'); // read out only
    expect(mod.foodSheet().head).toMatch(/^<div class="seg fmeals" role="group" aria-label="Meal">/);
    expect(mod.foodSheet().head).toContain('data-k="d" aria-pressed="true">Dinner</button>');
    const order = ['id="fthali"', 'id="fq"', 'id="fres"', 'aria-label="Other ways to add food"'].map((x) => mod.foodSheet().body.indexOf(x));
    expect(order.every((x) => x > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(mod.foodSheet().body).not.toContain('aria-label="Day"');
    const tap = (a: string, k = '') => {
      try {
        ACT[a](k, {} as never, {} as never);
      } catch {
        /* drawing the sheet needs a page */
      }
    };
    tap('fwhen');
    expect(mod.foodSheet().body).toMatch(/^<div id="fabove"><div class="chips fday" role="group" aria-label="Day">/);
    tap('fday', y);
    tap('fslot', 'l');
    expect(mod.foodSheet().title).toBe('Log lunch');
    expect(mod.foodSheet().body).toContain(`data-k="${y}" aria-pressed="true">Yesterday</button>`);
    // Opened for another day, the days are there from the start.
    mod.openLog('b', y);
    expect(mod.foodSheet().body).toContain(`data-k="${y}" aria-pressed="true">Yesterday</button>`);
    mod.openLog('b');
    expect(mod.foodSheet().body).not.toContain('aria-label="Day"');
    // “Another day” is a switch: a second tap puts the days away again. A screen reader hears which way it stands.
    const open = () => mod.foodSheet().body.match(/data-act="fwhen" aria-expanded="(\w+)"/)![1];
    expect(open()).toBe('false');
    tap('fwhen');
    expect(mod.foodSheet().body).toContain('aria-label="Day"');
    expect(open()).toBe('true');
    tap('fwhen');
    expect(mod.foodSheet().body).not.toContain('aria-label="Day"');
    mod.openLog('b', y); // another day: the days always stand there
    expect(open()).toBe('true');
    // There the button is at the end of the sheet and the days at its top: every tap goes up to them, not every second one.
    const sheet = { scrollTop: 0 };
    const found = vi.spyOn(document, 'querySelector').mockImplementation((q: string) => (q === '.sheet-b' ? (sheet as never) : null));
    for (const n of [1, 2]) {
      sheet.scrollTop = 400;
      tap('fwhen');
      expect(sheet.scrollTop, `tap ${n}`).toBe(0);
    }
    found.mockRestore();
  });
  it('says on its button how many calories go into the log, and where to on another day than today', () => {
    S.myFoods = [{ id: 'u-1', name: 'Poha', src: 'u', v: NKEYS.map((k) => (k === 'kcal' ? 125 : 1)), portions: [['1 plate', 200]] }];
    const take = (n = 1) => { for (mod.foodSheet(); n; n--) ACT.ftake('f:u-1', {} as never, {} as never); }; // prettier-ignore
    const says = () => mod.foodSheet().foot!.replace(/<small>/g, ' ').replace(/<[^>]+>/g, '');
    mod.openLog('d');
    take();
    expect(says()).toBe('Add 250 calories');
    take();
    expect(says()).toBe('Add 500 calories');
    mod.openLog('d', addDays(today(), -1));
    take();
    expect(says()).toBe('Add 250 calories to yesterday’s dinner');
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

  it('has water, steps, weight and workouts at its end where the + opened it, each a thing with one word', () => {
    S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
    mod.openLog('b');
    expect(mod.foodSheet().body).not.toContain('Log something else');
    mod.openLog('b', today(), { plus: true });
    const { body } = mod.foodSheet(),
      end = body.slice(body.indexOf('aria-label="Log something else"'));
    expect(body.indexOf('aria-label="Other ways to add food"')).toBeLessThan(body.indexOf('aria-label="Log something else"'));
    expect([...end.matchAll(/<b>([^<]+)<\/b><\/button>/g)].map((m) => m[1])).toEqual(['Water', 'Steps', 'Weight', 'Start workout', 'Log a walk or sport']);
    expect(end).not.toContain('<small>');
  });

  it('logs water, steps, weight and a walk to the day the sheet is for', async () => {
    const quick = readFileSync('src/views/quick.ts', 'utf8');
    expect(quick).toContain('const day = () => logSheetDay() ?? logDay();');
    for (const [a, f] of [['qweight', 'openWeight'], ['qwater', 'openWater'], ['qsteps', 'openSteps'], ['qactivity', 'openActivity']]) expect(quick).toContain(`${a}: () => ${f}(day()),`);
  });

  it('shows the person’s own foods as tiles, a short name on each and nothing about where the amounts come from', () => {
    const rec = food('i1', 'Dal tadka', 'i');
    const mine = food('u1', 'My bar', 'u');
    const home = food('r1', 'Home curry', 'r');
    const usda = food('s1', 'Rice, white, cooked', 's');
    S.myFoods = [mine, home];
    S.recent = [rec, usda] as never;
    S.used = { s1: [3, 300, 1], u1: [3, 40, 1] };
    mod.openLog('b');
    const { body } = mod.foodSheet();
    expect([...body.matchAll(/data-act="ftake"[^>]*>(?:<span class="fface">.*?<\/span>)?<b>([^<]*)<\/b>/g)].map((m) => m[1]).sort()).toEqual(['Dal tadka', 'Home curry', 'My bar', 'Rice']);
    for (const no of ['Your foods', 'last amount', 'as last time', 'USDA', 'INDB', 'class="tag"', 'Recipe estimate']) expect(body).not.toContain(no);
    expect(body).toMatch(/aria-label="Rice, white, cooked, 300\sg, 3 calories\. Add"/);
  });

  it('tags only your own foods in a search', () => {
    S.myFoods = [food('u1', 'Zzz bar', 'u'), food('r1', 'Zzz curry', 'r')];
    mod.openLog('b');
    mod.setQuery('zzz');
    const { body } = mod.foodSheet();
    expect(body).toMatch(/<b>Zzz bar ?<span class="tag">Yours<\/span><\/b>/);
    expect(body).not.toContain('Recipe estimate');
    mod.setQuery('');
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
    // A long one was cut at 30 letters: “paneer butter masala with two ”.
    expect(mod.noMatchHtml('paneer butter masala with two rotis', true)).toContain('Add “paneer butter masala with two…”, calories only');
    expect(mod.noMatchHtml('x'.repeat(40), true)).toContain(`Add “${'x'.repeat(30)}…” from a food label`);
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
    expect(body(food('9000022', 'Jowar roti (sorghum)', 'r'))).toMatch(/^<div class="fhero"><img class="fhp"[^>]* src="[^"]*jowar-roti[^"]*"[^>]*><div id="fprev">/);
    expect(body(food('x1', 'Something nobody drew', 'r'))).toMatch(/^<div class="fhero"><div id="fprev">/);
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

// "Cooked bean sprouts" read "Cooked bean…" at 320 px (31 December 2026): a tile is 91 px wide there, and the name had 79 of them.
describe('the name on a tile', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  it('is a little smaller when it is long, and keeps off the rim, 4 px wide, of a food that was taken', async () => {
    const { tile } = await import('../src/views/thali'),
      names = (n: string) => tile({ id: 'u-x', name: n, src: 'u', v: NKEYS.map(() => 1), portions: [] } as never, n, undefined).match(/<b(?: [^>]*)?>/)![0];
    expect(['Roti', 'Dal tadka', 'Paneer bhurji'].map(names)).toEqual(['<b>', '<b>', '<b>']);
    expect(['Cooked bean sprouts', 'Strawberries', 'Cauliflower'].map(names)).toEqual(Array(3).fill('<b class="longn">'));
    expect(css).toContain('.fmain .longn{font-size:var(--fs-label);letter-spacing:-.03em}');
    expect(+css.match(/\n\.fmain\{[^}]*padding:9px (\d+)px 11px/)![1]).toBeGreaterThan(4);
  });
  it('has wider tiles on a narrow phone', () => {
    expect(css).toContain('@media(max-width:359px){.fgrid{gap:5px}}');
  });
});
