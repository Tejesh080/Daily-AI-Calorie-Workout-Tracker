import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAN_FOODS, planFor, scalePlanDay } from '../src/data/plan';
import { dishArt, emptyPlate, foodArt } from '../src/dishart';
import type { MenuDish } from '../src/menu';
import type { Diet } from '../src/nutrients';

// The picture of a dish is drawn from what is in it (src/dishart.ts), so it has to be true: every food of the dish is on the
// plate, as many of each as there are, and nothing else. Nobody looks at 409 pictures again after each change, and at other
// calories every one of them is another picture, so this reads what they are made of.

type Dish = Pick<MenuDish, 'name' | 'meal'>;
type Items = Dish['meal']['items'];
const dish = (name: string, items: Items): Dish => ({ name, meal: { name, text: '', items, v: [] } });
const nameOf = (id: number | string) => PLAN_FOODS[String(id)].l;
const idOf = (name: string) => Object.keys(PLAN_FOODS).find((id) => nameOf(id) === name)!;

const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain'];
/** Every dish of every way of eating, drawn in both sizes: for someone small, for most people, for someone who needs a lot. */
let all: (Dish & { of: string; large: string; small: string })[] = [];
beforeAll(() => {
  all = [1200, 2240, 4000].flatMap((kcal) =>
    DIETS.flatMap((diet) =>
      planFor(diet).flatMap((day) =>
        scalePlanDay(day, kcal).map((meal) => {
          const d = { name: meal.name, meal };
          return { ...d, of: `${d.name}, ${kcal} kcal`, large: dishArt(d), small: dishArt(d, true) };
        }),
      ),
    ),
  );
});

/** Each colour of a picture, and how many times something is drawn in it. */
function marks(svg: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const [, tone, d] of svg.matchAll(/<path (?:fill|stroke)="(#[0-9A-F]{6})"[^>]*? d="([^"]*)"/g)) out.set(tone, (out.get(tone) ?? 0) + d.split('M').length - 1);
  return out;
}
const glasses = (svg: string) => svg.split('stroke="#C6D0CA"').length - 1;
/** Paths in whole numbers, the circles of a plate and of a glass, and not one word more. Hidden from screen readers. */
const CLEAN = /^<svg viewBox="\d+ \d+ \d+ \d+" overflow="visible" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">(?:<path (?:fill|stroke)="(?:#[0-9A-F]{6}|var\(--psh\))"(?: stroke-width="\d+")? d="[MLlqcahz\d -]+"(?: opacity="\.4"| fill-rule="evenodd")?\/>|<circle cx="\d+" cy="\d+" r="\d+" (?:fill="var\(--pl[123]\)"|stroke="#C6D0CA" stroke-width="4\.4" opacity="\.85")\/>)+<\/svg>$/;

describe('the picture of every dish', () => {
  it('has each of its foods on it and nothing else, in both sizes', () => {
    // A food by itself says what its colours are, and each has one at least that nothing else in its dish has.
    const lost: string[] = [],
      alike: string[] = [],
      extra: string[] = [];
    for (const { name, meal, of, large, small } of all) {
      const foods = meal.items.map(([id, g], i) => ({ food: nameOf(id), own: [...marks(foodArt(id, g, i ? '' : name)).keys()] })),
        [big, little] = [marks(large), marks(small)],
        shake = foods.some((f) => f.food === 'whey protein'),
        inGlass = (food: string) => /^(whey protein|toned milk|buttermilk)$/.test(food);
      for (const { food, own } of foods) {
        if (own.every((c) => foods.some((f) => f.food !== food && f.own.includes(c)))) alike.push(`${food} in ${of}`);
        // Whey is stirred into the milk, so the two are one glass in a colour of its own.
        if (!(shake && inGlass(food)) && !own.every((c) => big.has(c) && little.has(c))) lost.push(`${food} in ${of}`);
      }
      const drink = foods.some((f) => inGlass(f.food)) ? 1 : 0;
      if (glasses(large) !== drink || glasses(small) !== drink) lost.push(`the glass of ${of}`);
      const known = new Set(foods.flatMap((f) => f.own));
      if (!shake) for (const c of little.keys()) if (!known.has(c)) extra.push(`${c} in ${of}`);
    }
    expect(all).toHaveLength(3 * 4 * 112);
    expect(alike).toEqual([]);
    expect(lost).toEqual([]);
    expect(extra).toEqual([]);
  });

  it('shows how many there are of what is counted: four rotis are four rotis', () => {
    // The colours that say so are those drawn as many times as often for four as for one. The prototype had one number too
    // many in its layouts and stopped at four eggs, two oranges and six idlis: at 3,000 calories every sixth plate was wrong.
    const NUMBERS = [1, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20],
      counted = Object.keys(PLAN_FOODS).filter((id) => PLAN_FOODS[id].u);
    const tells = new Map(
      counted.map((id) => {
        const plates = NUMBERS.map((n) => marks(dishArt(dish('Counted', [[id, n * PLAN_FOODS[id].u![0]]]), true)));
        return [id, [...plates[0]].filter(([tone, one]) => plates.every((p, i) => p.get(tone) === one * NUMBERS[i]))];
      }),
    );
    expect(counted.length).toBeGreaterThan(15);
    expect([...tells].filter(([, t]) => !t.length).map(([id]) => nameOf(id))).toEqual([]);
    const wrong = new Set<string>();
    for (const { meal, of, large, small } of all)
      for (const [id, g] of meal.items) {
        const { u } = PLAN_FOODS[String(id)];
        if (!u) continue;
        const n = g / u[0],
          // One fault of the approved pictures is kept (see parts() in src/dishart.ts): two idlis are drawn as four.
          shown = nameOf(id) === 'idli' && n === 2 ? 4 : n;
        for (const m of [marks(large), marks(small)]) if (!tells.get(String(id))!.some(([tone, one]) => m.get(tone) === one * shown)) wrong.add(`${n} ${nameOf(id)} in ${of}`);
      }
    expect([...wrong]).toEqual([]);
  });

  it('is nothing but shapes in whole numbers: no NaN, no undefined, no word of a name', () => {
    // The prototype drew the ground under cabbage in a colour called undefined.
    expect(all.flatMap(({ of, large, small }) => (CLEAN.test(large) && CLEAN.test(small) ? [] : [of]))).toEqual([]);
    expect(emptyPlate()).toMatch(CLEAN);
    for (const id of Object.keys(PLAN_FOODS)) expect(foodArt(id, 120), nameOf(id)).toMatch(CLEAN);
  });

  it('stays on its plate: nothing begins outside the picture, or only just', () => {
    const off = all.filter(({ large, small }) => [...(large + small).matchAll(/M(-?\d+) ?(-?\d+)/g)].some(([, x, y]) => +x < 0 || +x > 490 || +y < 10 || +y > 475));
    expect(off.map((d) => d.of)).toEqual([]);
  });

  it('is the same every time, whatever was drawn before it', () => {
    for (const d of all.filter((_, i) => i % 9 === 0).reverse()) {
      expect(dishArt(d, true), d.of).toBe(d.small);
      expect(dishArt(d), d.of).toBe(d.large);
    }
  });

  it('follows the amounts and not only the name: a dish has others when the calories change', () => {
    // The prototype kept each picture under the dish's name, and would have shown the old number of rotis.
    const rotis = (n: number) => dishArt(dish('Plain dal with roti', [[idOf('plain dal'), 200], [idOf('roti'), n * 36]]), true),
      base = '#D9B57F';
    expect([4, 2, 3].map((n) => marks(rotis(n)).get(base))).toEqual([4, 2, 3]);
  });

  it('is small enough for a list of twenty on a cheap phone', () => {
    // Measured on 25 December 2026: 29,270 letters for the largest, 23,722 in a list, 7,880 for one food by itself.
    const most = (l: string[]) => Math.max(...l.map((s) => s.length));
    expect(most(all.map((d) => d.large))).toBeLessThan(32_000);
    expect(most(all.map((d) => d.small))).toBeLessThan(26_000);
    expect(most(all.flatMap((d) => d.meal.items.map(([id, g], i) => foodArt(id, g, i ? '' : d.name))))).toBeLessThan(9000);
  });
});

describe('the plate', () => {
  it('is the same with nothing on it, and takes its colours from the stylesheet', () => {
    expect(dishArt(dish('Nothing', []))).toBe(emptyPlate());
    expect(marks(emptyPlate()).size).toBe(0);
    const css = readFileSync('src/styles.css', 'utf8'),
      named = new Set(all.flatMap((d) => d.large.match(/var\(--\w+\)/g) ?? []));
    expect([...named].sort()).toEqual(['var(--pl1)', 'var(--pl2)', 'var(--pl3)', 'var(--psh)']);
    // One that is not there would paint nothing: food floating on the page.
    for (const v of named) expect(css, v).toContain(`${v.slice(4, -1)}:light-dark(`);
  });
});

describe('one food by itself', () => {
  const plain = marks(foodArt('no such food', 100));
  it('has a drawing of its own for everything in the plan', () => {
    // A food that is new in src/data/plan.json is drawn as a plain heap until it has a line in foods().
    expect(plain.size).toBeGreaterThan(2);
    expect(Object.keys(PLAN_FOODS).filter((id) => [...marks(foodArt(id, 100)).keys()].some((c) => plain.has(c))).map(nameOf)).toEqual([]);
  });
  it('is cooked as its dish says: paneer on skewers, from the griddle, crumbled or in spinach', () => {
    const looks = (food: string, names: string[]) => new Set(names.map((n) => [...marks(foodArt(idOf(food), 130, n)).keys()].join())).size;
    expect(looks('paneer', ['', 'Paneer tikka with roti', 'Tawa paneer with boiled rice', 'Paneer bhurji with roti', 'Paneer palak', 'Paneer masala', 'Paneer sabzi with roti'])).toBe(7);
    expect(looks('firm tofu', ['', 'Tofu tikka with roti', 'Tofu bhurji', 'Tofu palak', 'Tofu masala', 'Tofu curry with boiled rice'])).toBe(6);
    expect(looks('dry soya chunks', ['', 'Soya tikka', 'Soya keema with roti', 'Soya chunk masala'])).toBe(4);
    // Only the first part of a name counts: "Moong dal chilla with paneer" says nothing about the paneer.
    expect(looks('paneer', ['', 'Moong dal chilla with paneer tikka'])).toBe(1);
  });
});

describe('a dish from a damaged save, or from a later version of the app', () => {
  const [roti, dal, almonds] = ['roti', 'plain dal', 'almonds'].map(idOf);
  it('is an empty plate when there is nothing on it to draw', () => {
    const nothing: [string, Items][] = [['no foods', []], ['0 g', [[roti, 0]]], ['less than nothing', [[roti, -72], [dal, -1]]], ['NaN', [[roti, NaN], [dal, NaN]]]];
    for (const [what, items] of nothing) for (const small of [false, true]) expect(dishArt(dish('Roti', items), small), what).toBe(emptyPlate());
    expect(dishArt({ name: 'Roti', meal: {} } as unknown as Dish)).toBe(emptyPlate());
  });
  it('leaves out only the food without an amount', () => {
    const svg = marks(dishArt(dish('Plain dal with roti', [[dal, 200], [roti, NaN]])));
    for (const c of marks(foodArt(dal, 200)).keys()) expect(svg.has(c), c).toBe(true);
    expect(svg.has('#D9B57F')).toBe(false);
  });
  it('draws a food it does not know as a plain heap, never as nothing', () => {
    const heap = [...marks(foodArt('no such food', 100)).keys()];
    for (const id of ['i-ZZZ999', 424242, '', 'constructor', '__proto__', 'toString'])
      for (const small of [false, true]) {
        const svg = dishArt(dish('Something new with roti', [[id, 150], [roti, 72]]), small);
        expect(svg, String(id)).toMatch(CLEAN);
        for (const c of heap) expect(marks(svg).has(c), `${c} for ${id}`).toBe(true);
        expect(marks(svg).get('#D9B57F')).toBe(2);
        expect(foodArt(id, 150)).toMatch(CLEAN);
      }
  });
  it('keeps its head with any amount: a million rotis are a tall stack, and take no longer to draw', () => {
    const t = performance.now();
    for (const g of [0.001, 1, 5000, 36_000_000, 1e300, Infinity])
      for (const id of Object.keys(PLAN_FOODS)) {
        const svg = dishArt(dish('A lot', [[id, g]]), true);
        expect(svg, `${g} g ${nameOf(id)}`).toMatch(CLEAN);
        expect(svg.length, `${g} g ${nameOf(id)}`).toBeLessThan(80_000);
      }
    expect(dishArt(dish('A lot', [[roti, 1e9], [dal, 1e9], [almonds, 1e9]]))).toMatch(CLEAN);
    for (const g of [0, -5, NaN, Infinity, 1e300]) expect(foodArt(almonds, g)).toMatch(CLEAN);
    expect(performance.now() - t).toBeLessThan(4000);
  });
  it('holds twelve foods, each of them on the plate', () => {
    const items: Items = ['roti', 'plain dal', 'boiled rice', 'cooked bhindi', 'low-fat hung curd', 'cucumber', 'boiled egg', 'papaya', 'almonds', 'toned milk', 'tomato', 'grapes'].map((f) => [idOf(f), 100]);
    for (const small of [false, true]) {
      const svg = dishArt(dish('A feast', items), small);
      expect(svg).toMatch(CLEAN);
      for (const [id, g] of items) for (const c of marks(foodArt(id, g)).keys()) expect(marks(svg).has(c), `${c} of ${nameOf(id)}`).toBe(true);
    }
  });
  it('never puts anything of a name into the page, whatever the name is', () => {
    // A name only says how to begin the random row, how paneer is cooked and which fruit is in the shake.
    const whey = idOf('whey protein'),
      names = ['', ' ', '"><script>alert(1)</script>', `'"<&>`, 'Paneer tikka <svg onload="x">', 'constructor protein smoothie', '__proto__ lassi', 'toString smoothie with milk', 'Pizza 🍕', 'x'.repeat(5000)];
    for (const name of names)
      for (const small of [false, true]) {
        expect(dishArt(dish(name, [[idOf('paneer'), 130], [roti, 72]]), small), name.slice(0, 40)).toMatch(CLEAN);
        expect(dishArt(dish(name, [[whey, 30], [idOf('toned milk'), 200]]), small), name.slice(0, 40)).toMatch(CLEAN);
        expect(foodArt(idOf('paneer'), 130, name), name.slice(0, 40)).toMatch(CLEAN);
      }
  });
});
