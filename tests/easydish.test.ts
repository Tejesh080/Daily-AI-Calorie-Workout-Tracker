import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { PLAN_FOODS, mealNutrients } from '../src/data/plan';
import { setDB } from '../src/foods';
import { defaultState, migrate, type Slot } from '../src/state';

// Finding a dish and logging it with as few taps as there can be (25 December 2026): a + on every dish, the dishes that
// fit what is left of today, how many kinds of dish, and foods to leave out.
const page = standIn();
const app = await import('../src/app');
const meals = await import('../src/views/meals');
const explore = await import('../src/views/explore');
const { KINDS, OUT, dishGrams, findDishes, logDish, menu, menuDish, ofKind, serve } = await import('../src/menu');
const { fitting, room } = await import('../src/fits');
const { dayTotals } = await import('../src/logic');
const { val } = await import('../src/nutrients');
setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const T = '2026-12-23';
const tap = (a: string, k = '', data: Record<string, string> = {}) => app.ACT[a](k, { dataset: data } as never, {} as never);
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
const eats = (diet: 'veg' | 'egg' | 'nonveg' | 'jain', kcal = 2240, protein = 156) => {
  app.S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet };
  app.S.targets = { kcal, protein, carbs: 264, fat: 62, fibre: 30 };
};
const kcal = () => Math.round(val(dayTotals(T), 'kcal'));
const eat = (slot: Slot, n: number, more: Record<number, number> = {}) => {
  (app.S.days[T] ??= { e: [] } as never).e.push({ id: `e${Math.random()}`, slot, name: 'Food', fid: null, g: 100, v: Array.from({ length: 29 }, (_, i) => (i === 0 ? n : (more[i] ?? 0))), t: Date.now() } as never);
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

describe('a + on every dish', () => {
  const plus = (h: string) => [...h.matchAll(/<button class="radd" data-act="dadd" data-k="([^"]+)" data-s="(\w)"(?: data-n="([\d.]+)")? aria-label="([^"]+)"/g)];
  // The dishes to look through have one button for the one on show (owner, 31 December 2026, on the look with it: "Yes this looks good").
  it('stands on every row of Explore, of a search and of a list, and on the one button of the large dish, and names the dish and its meal', () => {
    const opens = (h: string) => h.match(/class="xrow" data-act="mdish"/g)!.length;
    expect(explore.exploreHtml()).toMatch(/<div id="xadd"><button class="btn wide" data-act="dadd" data-k="([^"]+)" data-s="d" aria-label="Add to dinner: \1">Add to dinner</);
    for (const h of [explore.exploreHtml(), (explore.setSearch('paneer'), explore.exploreHtml()), (tap('dishes', 'all l'), explore.vDishes())]) {
      expect(plus(h).length).toBeGreaterThanOrEqual(5);
      expect(plus(h)).toHaveLength(opens(h));
      for (const [, k, s, , label] of plus(h)) expect(label).toBe(`Add to ${{ b: 'breakfast', l: 'lunch', s: 'snacks', d: 'dinner' }[s]}: ${k}`);
    }
  });
  it('logs that dish once, to the meal on the screen, and then stands as a tick that opens it', () => {
    tap('exmeal', 'l');
    const [, k, s, n] = plus(explore.exploreHtml())[0];
    tap('dadd', k, { s, n: n ?? '' });
    expect(app.S.days[T].e).toHaveLength(1);
    expect(app.S.days[T].e[0]).toMatchObject({ slot: 'l', plan: menuDish(k)!.name });
    // A second tap, by a finger that bounced or a person who is not sure, must not log a second lunch.
    tap('dadd', k, { s, n: n ?? '' });
    expect(app.S.days[T].e).toHaveLength(1);
    tap('dishes', 'all l');
    for (let i = 0; i < 9; i++) tap('dxmore');
    const row = explore.vDishes().split('<li').find((x) => x.includes(`data-k="${k}"`))!;
    expect(row).toContain(`<button class="radd ok" data-act="mdish" data-k="${k}" data-s="l" aria-label="Added to lunch: ${k}"`);
    expect(row).not.toContain('data-act="dadd"');
  });
});

describe('what fits today', () => {
  it('goes by what is left: all of it for the last meal, a fair share while others are to come', () => {
    eat('b', 490);
    eat('l', 751);
    eat('s', 188);
    expect(room('d')).toEqual({ left: 811, upTo: 810 });
    app.S.days = {};
    const b = room('b');
    expect(b.left).toBe(2240);
    expect(b.upTo).toBeGreaterThan(500);
    expect(b.upTo).toBeLessThan(750);
    // Lunch with breakfast eaten and dinner still to come does not get the whole rest of the day.
    eat('b', 600);
    expect(room('l').upTo).toBeLessThan(room('l').left * 0.5);
  });
  it('shows only dishes that stay inside it, the most protein first, and never more than one serving', () => {
    for (const [diet, target, eaten] of [['veg', 2240, 1430], ['jain', 1500, 900], ['nonveg', 3000, 2300], ['egg', 1800, 1100]] as const) {
      app.S.days = {};
      eats(diet, target);
      eat('l', eaten);
      const f = fitting('d');
      expect(f.list.length, diet).toBeGreaterThan(4);
      for (const d of f.list) {
        expect(d.kcal, d.name).toBeLessThanOrEqual(f.upTo);
        expect(d.n ?? 1).toBeLessThanOrEqual(1);
        expect(d.slots).toContain('d');
      }
      const p = f.list.map((d) => d.protein);
      expect(p).toEqual([...p].sort((a, b) => b - a));
    }
  });
  it('offers less of a dish only when too few fit whole, and says how many grams on the dish', () => {
    eat('l', 1430);
    expect(fitting('d').list.every((d) => !d.n)).toBe(true);
    eat('s', 420);
    meals.resetMeals(); // 390 left: no dinner of this person is that small
    const f = fitting('d');
    expect(f.upTo).toBe(390);
    expect(f.list.length).toBeGreaterThan(4);
    expect(f.list.some((d) => d.n === 0.5)).toBe(true);
    const part = f.list.find((d) => d.n)!;
    expect(read(explore.exploreHtml())).toMatch(/\d+ g, [\d,]+ calories, \d+ g protein/);
    expect(read(explore.exploreHtml())).not.toMatch(/serving|[¼½¾]/);
    expect(part.meal.items.reduce((t, x) => t + x[1], 0)).toBe(Math.round(dishGrams(menuDish(part.name)!) * part.n!));
    // The + logs what the card says.
    const m = explore.exploreHtml().match(/data-act="dadd" data-k="([^"]+)" data-s="d" data-n="([\d.]+)"/)!,
      d = serve(menuDish(m[1])!, +m[2]),
      was = kcal();
    tap('dadd', m[1], { s: 'd', n: m[2] });
    expect(kcal() - was).toBe(d.kcal);
  });
  it('leaves out what would take saturated fat or sodium over the limit, while enough other dishes fit', () => {
    eat('l', 1000, { 4: 20 }); // of 25 g saturated fat
    const f = fitting('d');
    expect(f.list.length).toBeGreaterThan(4);
    expect(f.kept).toBe(true);
    for (const d of f.list) expect(Math.round(20 + val(d.meal.v, 'satfat')), d.name).toBeLessThanOrEqual(25); // as Today shows it
  });
  it('stands first on Explore with its number, and "All" opens the whole list', () => {
    eat('l', 1430);
    const f = fitting('d');
    expect(explore.exploreHtml()).toContain(`data-act="dishes" data-k="fit d"><span>All ${f.list.length}<span class="sr"> dinners that fit today</span>`);
    tap('dishes', 'fit d');
    expect(explore.dishesHead()).toMatchObject({ title: 'Fits today' });
    expect(explore.dishesHead().sub.replace(/\u00a0/g, ' ')).toBe(`${f.list.length} dinners up to 810 kcal`);
    // "Any meal" has no share of the day: choosing it shows all dishes.
    explore.pickList('dxmeal', '');
    expect(explore.dishesHead().title).toBe('All dishes');
  });
  it('leaves the dishes where they are when one of them is added, and the last tile no longer says that they fit', () => {
    eat('l', 1430);
    const cards = () => [...explore.exploreHtml().matchAll(/class="xdish[^"]*" data-act="mdish" data-k="([^"]+)"/g)].map((m) => m[1]),
      was = cards();
    tap('dadd', was[0], { s: 'd' });
    expect(cards()).toEqual(was);
    expect(explore.exploreHtml()).toContain('data-k="all d"><span>All ');
    expect(explore.exploreHtml()).not.toContain('data-k="fit d"');
    app.S.days[T].e.pop(); // Undo
    expect(explore.exploreHtml()).toContain('data-k="fit d"');
    // On the way back to Meals it is worked out anew: with dinner eaten, no half of a second one.
    tap('dadd', was[0], { s: 'd' });
    explore.refit();
    expect(explore.exploreHtml()).not.toContain('data-n=');
  });
  it('is worked out anew when a food is taken out of the day: "up to 440 kcal" stood under "2,240 kcal left"', () => {
    eat('l', 1800);
    const said = () => +explore.exploreHtml().match(/data-k="fit d"><span>All (\d+)/)![1],
      few = fitting('d');
    expect(few.upTo).toBe(440);
    expect(said()).toBe(few.list.length);
    app.S.days[T].e = [];
    expect(said()).toBe(fitting('d').list.length);
    expect(said()).not.toBe(few.list.length);
  });
  it('keeps its list as it is when a dish of it is logged, until it is opened again', () => {
    eat('l', 1430);
    tap('dishes', 'fit d');
    const rows = () => [...explore.vDishes().matchAll(/class="xrow" data-act="mdish" data-k="([^"]+)"/g)].map((m) => m[1]),
      was = rows(),
      says = explore.dishesHead().sub;
    tap('dadd', was[2], { s: 'd' });
    expect(rows()).toEqual(was);
    expect(explore.dishesHead().sub).toBe(says);
    tap('dishes', 'fit d');
    expect(rows()).toEqual([]);
    expect(read(explore.vDishes())).toContain('No dish is small enough for what is left of today.');
  });
  it('says nothing fits by saying nothing: the day is over its target, and there are still dishes to look at', () => {
    eat('l', 2400);
    expect(fitting('d').list).toEqual([]);
    const page_ = explore.exploreHtml(),
      h = read(page_);
    expect(page_.match(/class="xdish[ "]/g)).toHaveLength(8);
    expect(page_).toContain('data-k="all d"><span>All ');
    expect(page_).not.toContain('data-k="fit d"');
    expect(h).not.toContain('Fits today');
    expect(h).not.toMatch(/undefined|NaN|-\d/);
  });
  it('tells what is left under the title of Meals, the same number as on Today', () => {
    app.S.prefs.meals = 'explore';
    eat('l', 1430, { 1: 94 });
    expect(meals.mealsSub().replace(/\u00a0/g, ' ')).toBe('810 kcal and 62 g protein left');
    eat('d', 1156);
    expect(meals.mealsSub().replace(/\u00a0/g, ' ')).toBe('346 kcal over today’s target');
  });
});

// The owner, 26 December 2026: "completely eliminate option of 1/2, 3/4 all such silly measurements. Just leave the grams".
describe('how much of a dish', () => {
  const box = () => page.html().match(/<input id="dg"[^>]*value="([^"]*)"/)?.[1];
  const type = (v: string) => page.type('dg', v);
  const dinner = () => menu().find((x) => x.slots.includes('d') && x.meal.items.some(([id]) => id === 'roti' || /roti/.test(x.name)))!;
  it('is in grams, and its foods add up to exactly that; the numbers are those of its foods', () => {
    for (const d of menu())
      for (const n of [0.5, 0.75, 1.3]) {
        const s = serve(d, n),
          g = s.meal.items.map((i) => i[1]);
        expect(g.reduce((a, b) => a + b, 0), d.name).toBe(Math.round(dishGrams(d) * n));
        expect(g.every(Number.isInteger), d.name).toBe(true);
        // Editing it later works the numbers out from the foods: they must not jump then.
        expect(Math.abs(s.kcal - val(mealNutrients(s.meal.items), 'kcal')), d.name).toBeLessThanOrEqual(0.5);
      }
    const d = menu()[0];
    expect(serve(d, 1)).toBe(d);
    expect(serve(d, 2).meal.items.map((i) => i[1])).toEqual(d.meal.items.map((i) => i[1] * 2));
  });
  it('is typed or stepped on the opened dish, and that is what is logged', () => {
    const d = dinner();
    tap('mdish', d.name, { s: 'd' });
    expect(box()).toBe(String(dishGrams(d)));
    tap('dserv', '-1');
    expect(+box()!).toBeLessThan(dishGrams(d));
    type('150');
    tap('dlog');
    const e = app.S.days[T].e[0];
    expect(e.g).toBe(150);
    expect(e.items!.reduce((t, x) => t + x[1], 0)).toBe(150);
    expect(kcal()).toBe(serve(d, 150 / dishGrams(d)).kcal);
    // The next dish begins at its own amount again.
    tap('mdish', menu()[1].name, { s: 'd' });
    expect(box()).toBe(String(dishGrams(menu()[1])));
  });
  it('is not logged while the box is empty, and says why', () => {
    tap('mdish', dinner().name, { s: 'd' });
    type('');
    tap('dlog');
    expect(app.S.days[T]?.e ?? []).toEqual([]);
    expect(page.message() + page.html()).toMatch(/amount/i);
  });
  it('shows a dish that is logged with the grams it was logged with', () => {
    const d = dinner();
    logDish(T, 'd', serve(d, 0.5));
    tap('mdish', d.name, { s: 'd' });
    const half = Math.round(dishGrams(d) / 2);
    expect(read(page.html())).toContain(`Added to dinner, ${half} g`);
    // No box for the amount: 500 typed over "Edit" was lost (27 December 2026). Edit is where it is changed.
    expect(box()).toBeUndefined();
    expect(page.html()).not.toContain('data-act="dslot"');
  });
  it('is asked again for another helping, which goes to the meal that is chosen', () => {
    const d = dinner();
    logDish(T, 'd', serve(d, 0.5));
    tap('mdish', d.name, { s: 'd' });
    tap('dmore');
    expect(app.S.days[T].e).toHaveLength(1);
    type('200');
    tap('dslot', 's');
    expect(read(page.html())).toContain('Add again to snacks');
    tap('dagain');
    expect(app.S.days[T].e.map((e) => [e.slot, e.g])).toEqual([['d', Math.round(dishGrams(d) / 2)], ['s', 200]]);
  });
  it('has no numbers while the box is empty', () => {
    tap('mdish', dinner().name, { s: 'd' });
    type('');
    tap('dslot', 'd');
    expect(page.html()).toContain('<span class="big">–</span>');
    expect(read(page.html())).toContain('Type the amount to see what is in it');
    expect(page.html().split('class="akmacl num">')[1].split('</p>')[0]).not.toMatch(/\d/);
  });
  it('counts whole rotis and says a part of one in grams alone', () => {
    const d = menu().find((x) => x.meal.items.some(([id, g]) => PLAN_FOODS[String(id)].u?.[1] === 'roti' && g === PLAN_FOODS[String(id)].u![0]))!;
    tap('mdish', d.name, { s: 'd' });
    expect(read(page.html())).toMatch(/Roti[^0-9]*1 \(\d+ g\)/);
    type(String(Math.round(dishGrams(d) * 0.75)));
    tap('dslot', 'd');
    expect(read(page.html())).toMatch(/Roti[^0-9]*\d+ g/);
    expect(read(page.html())).not.toMatch(/[¼½¾]|serving/);
  });
  it('says on the card what would be left of today, before it is logged', () => {
    eat('l', 1430);
    const d = menu().find((x) => x.slots.includes('d') && x.kcal < 800)!;
    tap('mdish', d.name, { s: 'd' });
    expect(read(page.html())).toContain(`Leaves ${810 - d.kcal} calories for today`);
    type(String(dishGrams(d) * 2));
    tap('dslot', 'd');
    expect(read(page.html())).toMatch(/Puts today [\d,]+ calories over target/);
  });
});

describe('kinds of dish', () => {
  it('open a list of that kind, each with a picture, for every way of eating', () => {
    for (const diet of ['veg', 'egg', 'nonveg', 'jain'] as const) {
      eats(diet);
      const h = explore.exploreHtml(),
        shown = [...h.matchAll(/data-act="dishes" data-k="k:(\w+)"[^>]*>([\s\S]*?)<\/button>/g)];
      expect(shown.length, diet).toBeGreaterThan(7);
      for (const [, k, label] of shown) {
        const ds = ofKind(k);
        expect(ds.length, `${diet} ${k}`).toBeGreaterThan(0);
        expect(read(label)).toBe(KINDS.find((x) => x.k === k)!.label);
        expect(label, `${diet} ${k}`).toMatch(/<img class="dpic psm/); // a picture says it faster than a count
        tap('dishes', `k:${k}`);
        expect(explore.dishesHead().title).toBe(KINDS.find((x) => x.k === k)!.label);
        expect(read(explore.vDishes())).toContain(ds.reduce((a, b) => (b.protein > a.protein ? b : a)).title);
      }
    }
  });
  it('hold what they say: no chicken for who eats veg, no egg in Jain, and most dishes are in one', () => {
    eats('veg');
    for (const k of ['egg', 'chicken', 'fish', 'mutton']) expect(ofKind(k), k).toEqual([]);
    eats('nonveg');
    expect(ofKind('paneer').every((d) => /paneer/i.test(d.title))).toBe(true);
    expect(ofKind('chicken').every((d) => /chicken/i.test(d.title))).toBe(true);
    const none = menu().filter((d) => !KINDS.some((k) => ofKind(k.k).includes(d)));
    expect(none.length, none.map((d) => d.title).join(', ')).toBeLessThan(menu().length * 0.08);
  });
});

describe('foods to leave out', () => {
  const out = (k: string) => tap('exout', k);
  it('take every dish with that food off Explore, the lists and the search, and come back on a second tap', () => {
    const all = menu().length,
      targets = JSON.stringify(app.S.targets);
    tap('exeats');
    expect(page.html()).toContain('data-act="exout" data-k="mushroom" aria-pressed="false"');
    out('tofu');
    out('mushroom');
    expect(app.S.prefs.out).toEqual(['tofu', 'mushroom']);
    expect(menu().length).toBeLessThan(all);
    for (const d of menu()) expect(`${d.name} ${findDishes(d.title).length}`).not.toMatch(/tofu|soya|mushroom/i);
    expect(JSON.stringify(app.S.targets)).toBe(targets);
    out('tofu');
    out('mushroom');
    expect(menu()).toHaveLength(all);
    expect(app.S.prefs.out).toBeUndefined();
  });
  it('are named when a search finds nothing because of them', () => {
    out('mushroom');
    explore.setSearch('mushroom');
    const h = explore.exploreHtml();
    expect(read(h)).toContain('You left out dishes with mushroom.');
    expect(h).toContain('data-act="exeats"');
  });
  it('are only offered where there are dishes with them, and never promise anything about an allergy', () => {
    const offered = () => [...page.html().matchAll(/data-act="exout" data-k="(\w+)"/g)].map((m) => m[1]);
    tap('exeats');
    expect(offered()).not.toContain('fish');
    expect(offered()).not.toContain('egg');
    expect(read(page.html())).toContain('not for an allergy');
    eats('nonveg');
    app.renderSheet();
    expect(offered()).toContain('fish');
    expect(offered()).toContain('chicken');
  });
  it('never leave a screen broken, even with everything left out', () => {
    for (const diet of ['jain', 'veg', 'egg', 'nonveg'] as const) {
      eats(diet);
      app.S.prefs.out = OUT.map((o) => o.k);
        for (const part of ['explore', 'saved'] as const) {
        meals.resetMeals();
        app.S.prefs.meals = part;
        expect(read(meals.vMeals()), `${diet} ${part}`).not.toMatch(/undefined|NaN|null|Infinity/);
      }
      for (const k of ['all d', 'protein d', 'kcal s', 'fit d', 'protein', 'k:paneer']) {
        tap('dishes', k);
        expect(read(explore.vDishes()) + explore.dishesHead().sub, `${diet} ${k}`).not.toMatch(/undefined|NaN|Infinity/);
      }
    }
  });
  it('are kept in a save, and what is not a food of the list is dropped', () => {
    const s = migrate({ ...defaultState(), prefs: { ...defaultState().prefs, out: ['mushroom', 'mushroom', 'constructor', 7, 'nonsense'] } });
    expect(s.prefs.out).toEqual(['mushroom']);
    for (const bad of ['mushroom', {}, null, []]) expect(migrate({ ...defaultState(), prefs: { ...defaultState().prefs, out: bad } }).prefs.out).toBeUndefined();
  });
});

it('keeps the keyboard on the button when the + or the one button becomes the way to the dish', () => {
  const d = menu().find((x) => x.slots.includes('d'))!;
  for (const [cls, to] of [['radd', '#view .radd.ok['], ['btn', '#view .xdone[']]) {
    app.setState(defaultState());
    eats('veg');
    const focus = vi.fn(),
      was = page.doc.querySelector.bind(page.doc),
      spy = vi.spyOn(page.doc, 'querySelector').mockImplementation((q: string) => (q.startsWith(to) ? ({ focus } as never) : was(q)));
    const el = { dataset: { s: 'd' }, classList: { contains: (c: string) => c === cls } };
    page.doc.activeElement = el;
    app.ACT.dadd(d.name, el as never, {} as never);
    expect(focus, cls).toHaveBeenCalledOnce();
    spy.mockRestore();
    page.doc.activeElement = null;
  }
});
