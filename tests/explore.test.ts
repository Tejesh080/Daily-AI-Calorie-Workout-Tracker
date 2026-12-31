import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { setDB } from '../src/foods';
import { NKEYS } from '../src/nutrients';
import { SLOTS, SLOT_NAME, defaultState } from '../src/state';

// Explore, the first part of Meals, and the lists that open from it (25 December 2026): finding a dish. What must hold:
// every list is in the order it says, by the numbers on its rows; nobody is shown a dish they do not eat; and nothing here
// logs or changes a target by itself.
const page = standIn();
const app = await import('../src/app');
const meals = await import('../src/views/meals');
const explore = await import('../src/views/explore');
const { KINDS, canLeaveOut, findDishes, mainFood, menu, menuDish, quarter, logDish, searchDishes, sortDishes } = await import('../src/menu');
const { fitting } = await import('../src/fits');
setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const T = '2026-12-23';
const tap = (a: string, k = '', el: unknown = {}) => app.ACT[a](k, el as never, {} as never);
const read = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<select[\s\S]*?<\/select>/g, '')
    .replace(/<span class="sr">[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.])/g, '$1')
    .trim();
const land = () => explore.exploreHtml();
const list = () => explore.vDishes();
const names = (h: string) => [...h.matchAll(/data-act="mdish" data-k="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
const clock = (t: string) => vi.setSystemTime(new Date(`${T}T${t}`));
const eats = (diet: 'veg' | 'egg' | 'nonveg' | 'jain', kcal = 2240, protein = 156) => {
  app.S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet };
  app.S.targets = { kcal, protein, carbs: 264, fat: 62, fibre: 30 };
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T19:40:00`), toFake: ['Date'] });
  app.setState(defaultState());
  eats('veg');
  app.closeSheet();
  meals.resetMeals();
  page.clear();
  return () => vi.useRealTimers();
});

describe('Explore', () => {
  const chosen = (a: string) => land().match(new RegExp(`data-act="${a}" data-k="(\\w+)" aria-pressed="true"`))![1];
  /** The plates to swipe through, and the rows under them. */
  const shelf = () => names(land().slice(0, land().indexOf('data-act="exby"'))),
    rows = () => names(land().slice(land().indexOf('data-act="exby"')));
  it('opens at the meal of this time of day, and shows another one on a tap', () => {
    for (const [t, slot] of [['08:00', 'b'], ['13:00', 'l'], ['17:00', 's'], ['20:00', 'd']] as const) {
      clock(t);
      meals.resetMeals();
      expect(chosen('exmeal'), t).toBe(slot);
      for (const n of [...shelf(), ...rows()]) expect(menuDish(n)!.slots, `${t} ${n}`).toContain(slot);
    }
    const order = () => [...land().matchAll(/data-act="exmeal" data-k="(\w)"/g)].map((m) => m[1]).join('');
    // In the order of the day, whatever the time is and whatever is chosen: nothing moves under the finger.
    expect(order()).toBe('blsd');
    tap('exmeal', 'l');
    expect(chosen('exmeal')).toBe('l');
    expect(order()).toBe('blsd');
    for (const n of [...shelf(), ...rows()]) expect(menuDish(n)!.slots).toContain('l');
  });

  it('has a few dishes to look at, others tomorrow, and the way to all of them', () => {
    const today = shelf();
    expect(today).toHaveLength(8);
    expect(new Set(today.map((n) => menuDish(n)!.title)).size).toBe(8);
    expect(shelf()).toEqual(today);
    const n = menu().filter((d) => d.slots.includes('d')).length;
    // Those that fit today, which on a day with nothing logged are nearly all; when none does, simply some of all.
    expect(read(land())).toMatch(/Fits today, up to 2,240 kcal All \d+/);
    expect(land().match(/data-act="dishes" data-k="fit d"/g)).toHaveLength(1);
    const at = JSON.stringify(app.S.targets);
    app.S.targets.kcal = 0;
    explore.resetExplore();
    expect(read(land())).toContain(`Today’s picks All ${n}`);
    app.S.targets = JSON.parse(at);
    explore.resetExplore();
    vi.setSystemTime(new Date('2026-12-24T19:40:00'));
    expect(shelf()).not.toEqual(today);
  });

  it('then those with the most protein, or the fewest calories, in order, and a line that is true of all of them', () => {
    for (const [by, slot] of [['protein', 'd'], ['kcal', 'd'], ['protein', 'b'], ['kcal', 's']] as const) {
      tap('exmeal', slot);
      tap('exby', by);
      expect(chosen('exby')).toBe(by);
      // Of the dishes that fit today: "Fits today, up to 730 kcal" stood over a breakfast of 933 (27 December 2026).
      const all = sortDishes(menu().filter((d) => d.slots.includes(slot)), by),
        fit = sortDishes(fitting(slot).list, by),
        shown = rows().map((n) => fit.find((d) => d.name === n)!);
      expect(shown).toHaveLength(5);
      expect(shown).toEqual([...shown].sort((a, b) => (by === 'protein' ? b.protein - a.protein : a.kcal - b.kcal)));
      expect(shown[0]).toBe(fit[0]);
      expect(Math.max(...shown.map((d) => d.kcal))).toBeLessThanOrEqual(fitting(slot).upTo);
      const many = { b: 'Breakfasts', l: 'Lunches', s: 'Snacks', d: 'Dinners' }[slot];
      expect(read(land())).toContain(by === 'protein' ? `${Math.min(...shown.map((d) => d.protein))} g protein or more All ${many.toLowerCase()}` : `${Math.max(...shown.map((d) => d.kcal))} kcal or less All ${many.toLowerCase()}`);
      // "All" opens every dish of that meal in the same order, so what is shown here is never missing there.
      const k = `all ${slot} ${by}`;
      expect(land()).toContain(`data-act="dishes" data-k="${k}"`);
      tap('dishes', k);
      expect(names(explore.vDishes())).toEqual(all.slice(0, 20).map((d) => d.name));
    }
  });

  it('has no dish twice on the screen: the first of the list stood in the row above it too', () => {
    const above = () => [...land().matchAll(/<button class="xco" data-act="mdish" data-k="([^"]*)"/g)].map((m) => m[1]);
    for (const diet of ['veg', 'nonveg', 'jain'] as const)
      for (const slot of ['b', 'l', 's', 'd']) {
        app.S.profile = { ...app.S.profile!, diet };
        tap('exmeal', slot);
        tap('exby', 'protein');
        const row = above();
        expect(row.length, `${diet} ${slot}`).toBeGreaterThanOrEqual(4);
        expect(rows().filter((n) => row.includes(n)), `${diet} ${slot}`).toEqual([]);
        tap('exby', 'kcal');
        expect(above()).toEqual(row); // the row above stays while the list changes
        expect(rows().filter((n) => row.includes(n)), `${diet} ${slot}`).toEqual([]);
      }
  });

  it('starts with a different main food each: four of five veg dinners were tofu, and all five snacks were shakes', () => {
    const kinds = () => rows().map((n) => mainFood(menuDish(n)!));
    for (const [diet, slot, least] of [['veg', 'd', 5], ['veg', 'l', 5], ['veg', 's', 4], ['veg', 'b', 5], ['nonveg', 'd', 5], ['nonveg', 's', 5], ['jain', 'd', 5]] as const) {
      app.S.profile = { ...app.S.profile!, diet };
      tap('exmeal', slot);
      tap('exby', 'protein');
      expect(new Set(kinds()).size, `${diet} ${slot}: ${rows().join(', ')}`).toBeGreaterThanOrEqual(least);
      // None of them has less than half the protein of the first, or it would not be high protein.
      const shown = rows().map((n) => menuDish(n)!.protein);
      expect(Math.min(...shown) * 2).toBeGreaterThanOrEqual(shown[0]);
    }
  });

  it('says so when every dish of a meal has a food they leave out, and keeps the other meals a tap away', () => {
    app.S.prefs.out = canLeaveOut().map((o) => o.k);
    tap('exmeal', 'b');
    const h = land();
    expect(h).not.toContain('Infinity');
    expect(read(h)).toContain('Breakfast Lunch Snacks Dinner Every breakfast here has a food you leave out. Change what you leave out Kinds of dish');
    expect(h).toMatch(/<button class="ghost" data-act="exeats">Change what you leave out<\/button>/);
    expect(read(h)).not.toMatch(/High protein|All 0|Fits today/);
    tap('exmeal', 'l');
    expect(names(land()).length).toBeGreaterThan(5);
    expect(read(land())).toContain('High protein');
  });
  it('shows only what the person eats, says so beside the search, and lets them change it without touching a target', () => {
    const says = () => read(land().match(/<button class="chip xdiet"[\s\S]*?<\/button>/)![0]);
    expect(says()).toBe('Veg');
    expect(land()).toContain('<span class="sr">How you eat and what you leave out: </span><span>Veg</span>');
    const targets = JSON.stringify(app.S.targets);
    tap('exeats');
    expect(page.html()).toContain('data-act="mpdiet" data-k="egg"');
    tap('mpdiet', 'nonveg');
    expect(says()).toBe('Non-veg');
    expect(menu()).toHaveLength(409);
    expect(JSON.stringify(app.S.targets)).toBe(targets);
  });

  it('leaves the plates where they were swiped to when the screen is drawn again, and starts another meal at its first', () => {
    // A tap on "Lighter", or a dish logged from the fifth plate, threw the row back to its beginning.
    const swipe = (x: number) => page.fire('scroll', { target: { scrollLeft: x, classList: { contains: (c: string) => c === 'xshelf' } } });
    /** Where a row that has just been drawn, at its beginning, ends up. */
    const drawnAt = () => {
      const row = { scrollLeft: 0 },
        find = page.doc.querySelector;
      land();
      page.doc.querySelector = ((q: string) => (q === '.xshelf' ? row : null)) as never;
      app.drawn.forEach((f) => f());
      page.doc.querySelector = find;
      return row.scrollLeft;
    };
    expect(drawnAt()).toBe(0);
    swipe(640);
    page.fire('scroll', { target: page.doc }); // the page itself scrolls too, and has no classes
    tap('exby', 'kcal');
    expect(drawnAt()).toBe(640);
    tap('exmeal', 'b');
    expect(drawnAt()).toBe(0);
    swipe(300);
    meals.resetMeals();
    expect(drawnAt()).toBe(0);
    // Another way of eating is another row of dishes.
    swipe(300);
    tap('mpdiet', 'jain');
    expect(drawnAt()).toBe(0);
  });

  it('offers nothing that does not work yet', () => {
    for (const w of ['coming soon', 'Cook with', 'minutes']) expect(land(), w).not.toContain(w);
  });
});

describe('a list of dishes', () => {
  const open = (k: string) => tap('dishes', k);
  const sorted = (ds: ReturnType<typeof menu>) => [...ds].sort((a, b) => b.protein - a.protein || a.kcal - b.kcal || a.name.localeCompare(b.name)).map((d) => d.name);
  const head = () => ({ title: explore.dishesHead().title, sub: explore.dishesHead().sub.replace(/\u00a0/g, ' ') });
  it('opens from "All", with its name in the header, the whole list, and the order it says', () => {
    const dinners = menu().filter((d) => d.slots.includes('d'));
    open('all d');
    expect(head()).toEqual({ title: 'Dinner', sub: `${dinners.length} dishes` });
    expect(names(list())).toEqual(sorted(dinners).slice(0, 20));
    open('protein d');
    const best = quarter('protein', ['d']);
    expect(head()).toEqual({ title: 'High protein', sub: `${best.length} dinners with ${Math.min(...best.map((d) => d.protein))} g protein or more` });
    expect(names(list())).toEqual(best.slice(0, 20).map((d) => d.name));
    open('kcal l');
    const light = quarter('kcal', ['l']);
    expect(head()).toEqual({ title: 'Lighter', sub: `${light.length} lunches with ${Math.max(...light.map((d) => d.kcal))} kcal or less` });
    expect(names(list())).toEqual(light.slice(0, 20).map((d) => d.name));
  });
  it('can be opened to any meal and turned round, and the line under its name stays true', () => {
    open('protein d');
    explore.pickList('dxmeal', '');
    expect(head()).toEqual({ title: 'High protein', sub: `${quarter('protein').length} dishes, the top quarter of each meal` });
    expect(names(list())).toEqual(quarter('protein').slice(0, 20).map((d) => d.name));
    // Where meals are mixed, each row says which it is.
    const first = quarter('protein')[0];
    expect(read(list())).toContain(`${first.kcal} kcal, ${first.slots.map((s) => SLOT_NAME[s].toLowerCase()).join(' or ')}`);
    explore.pickList('dxsort', 'kcal');
    const kcal = names(list()).map((n) => menuDish(n)!.kcal);
    expect(kcal).toEqual([...kcal].sort((a, b) => a - b));
    explore.pickList('dxmeal', 'nonsense');
    expect(names(list())).toHaveLength(20);
    open('kcal d');
    explore.pickList('dxmeal', '');
    expect(head().sub).toBe(`${quarter('kcal').length} dishes, the lightest quarter of each meal`);
  });
  it('counts one dish as one, whatever the meal', () => {
    // A kind of dish of which a meal has a single one, for each meal that has such a kind.
    const said = new Set<string>();
    for (const diet of ['veg', 'egg', 'nonveg', 'jain'] as const) {
      eats(diet);
      for (const { k } of KINDS)
        for (const m of SLOTS) {
          tap('dishes', `k:${k} ${m}`);
          if (names(list()).length === 1) said.add(explore.dishesHead().sub!);
        }
    }
    expect(said.size).toBeGreaterThan(1);
    for (const x of said) expect(x).toMatch(/^1 (breakfast|lunch|snack|dinner)$/);
  });
  it('shows twenty at a time and then the rest', () => {
    open('all d');
    const all = menu().filter((d) => d.slots.includes('d')).length;
    expect(names(list())).toHaveLength(20);
    expect(read(list())).toContain('Show 20 more');
    tap('dxmore');
    tap('dxmore');
    expect(names(list())).toHaveLength(all);
    expect(list()).not.toContain('data-act="dxmore"');
  });
  it('holds every dish when it is opened without a list: a reload, or Android closed the app', () => {
    explore.resetExplore();
    expect(explore.dishesHead().title).toBe('All dishes');
    expect(read(list())).not.toMatch(/undefined|NaN/);
    expect(names(list())).toHaveLength(20);
  });
  it('says on a dish what it has to do with today', () => {
    const d = menu().find((x) => x.slots.includes('d'))!;
    open('all d');
    for (let i = 0; i < 9; i++) tap('dxmore');
    const row = () => read(list().split('<li').find((x) => x.includes(`data-k="${d.name}"`))!.replace(/^[^>]*>/, ''));
    expect(row()).not.toContain('today');
    logDish(T, 'l', d);
    expect(row()).toContain('Logged to lunch today');
  });
  it('gives the dish the meal of its list: a lunch opened from Lunch in the evening is logged to lunch', () => {
    open('all l');
    const k = names(list())[0],
      s = list().match(/data-act="mdish" data-k="[^"]+" data-s="(\w)"/)![1];
    expect(s).toBe('l');
    tap('mdish', k, { dataset: { s } });
    expect(read(page.html())).toContain('Log to lunch');
    app.closeSheet();
    // In a list of any meal the clock decides.
    open('protein');
    tap('mdish', names(list())[0], { dataset: {} });
    expect(read(page.html())).toContain('Log to dinner');
  });
});

describe('searching for a dish', () => {
  const type = (q: string) => explore.setSearch(q);
  it('shows the dishes with it in their name or among their foods, the most protein first, in place of the rest', () => {
    type('paneer');
    const want = findDishes('paneer');
    expect(names(land())).toEqual(want.slice(0, 20).map((d) => d.name));
    expect(read(land())).toContain(`${want.length} dishes with paneer`);
    expect(read(land())).toContain('Most protein first');
    expect(land()).not.toContain('data-act="exby"');
    // The dishes called that come first. Where those begin that only have it beside them, a line says so.
    const { named } = searchDishes('paneer');
    expect(named.length).toBeGreaterThan(20);
    expect(read(land())).not.toContain('More with paneer');
    // What was typed stands out in the names, and a food that is not in the name is told.
    expect(land()).toMatch(/<mark>paneer<\/mark>/i);
    tap('exmore');
    expect(names(land())).toHaveLength(40);
    const [before, after] = land().split('<h3 class="xthen">More with paneer</h3>');
    expect(names(before)).toEqual(named.map((d) => d.name));
    expect(names(after)).toEqual(want.slice(named.length, 40).map((d) => d.name));
    type('whey'); // in no name at all: one list, and each row says why it is in it
    expect(read(land())).toContain('Made with whey protein');
    expect(land()).not.toContain('xthen');
    type('');
    expect(land()).toContain('data-act="exby"');
  });
  it('keeps the words while a dish is open and when the screen is drawn again, and gives them back to the box', () => {
    type('paneer roti');
    tap('mdish', names(land())[0]);
    app.closeSheet();
    app.render(true);
    expect(land()).toContain('value="paneer roti"');
    meals.resetMeals();
    expect(land()).toContain('value=""');
  });
  it('when no dish has it, says so and searches all foods with the same words', () => {
    type('paratha');
    expect(read(land())).toContain('No dish with “paratha”');
    tap('exfoods');
    expect(page.html()).toMatch(/id="fq"[^>]*value="paratha"/);
    expect(page.html()).toContain('What did you eat?'); // the log sheet, where paratha is found
    app.closeSheet();
    type('<img src=x onerror=alert(1)>');
    expect(land()).not.toContain('<img src=x');
  });
  it('names what is left out by how they eat, and never shows eggplant for egg', () => {
    for (const [diet, q] of [['veg', 'egg'], ['veg', 'chicken'], ['jain', 'egg'], ['egg', 'fish']] as const) {
      eats(diet);
      type(q);
      expect(names(land()), `${diet} ${q}`).toEqual([]);
      expect(read(land()), `${diet} ${q}`).toMatch(new RegExp(`Dishes with ${q} are left out, because you eat (veg|veg \\+ egg|Jain)\\.`));
      expect(land()).toContain('data-act="exeats"');
    }
    eats('nonveg');
    type('egg');
    expect(names(land()).length).toBeGreaterThan(5);
    eats('veg');
    type('eggp'); // still being typed
    expect(names(land()).length).toBeGreaterThan(0);
  });
  it('is one step that Back takes back, before it leaves Meals', () => {
    type('paneer');
    expect(meals.mealsInside()).toBe(true);
    expect(meals.mealsBack()).toBe(true);
    expect(land()).toContain('data-act="exby"');
    expect(meals.mealsBack()).toBe(false);
  });
});

it('nothing on Explore or in a list logs or changes a target by itself', () => {
  const was = () => JSON.stringify([app.S.days, app.S.targets, app.S.myFoods]);
  const before = was();
  land();
  for (const k of ['protein', 'kcal', ...SLOTS.map((s) => `all ${s}`)]) {
    tap('dishes', k);
    list();
  }
  for (const s of SLOTS) {
    tap('exmeal', s);
    explore.pickList('dxmeal', s);
  }
  explore.setSearch('paneer');
  tap('mdish', menu()[0].name);
  expect(was()).toBe(before);
  expect(SLOT_NAME.d).toBe('Dinner');
  expect(NKEYS[0]).toBe('kcal');
});
