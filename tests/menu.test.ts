import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { INDIAN_PLANS, PLAN_FOODS } from '../src/data/plan';
import { forGrams } from '../src/foods';
import { dayTotals, logFood, peekDay, scaledPlanDay } from '../src/logic';
import { setPlanned, plannedDish, startPlan } from '../src/mealplan';
import { EATS, OLD_DISH, dishOf, findDishes, searchDishes, foodWith, logDish, loggedDish, menu, menuDish, ofTheDay, plannedByDate, quarter, saveDish, savedDish, savedId, sortDishes, splitName, varied, type MenuDish } from '../src/menu';
import { NKEYS, val, type Diet } from '../src/nutrients';
import { SLOTS, defaultState, migrate } from '../src/state';
import { addDays } from '../src/util';

const D = '2026-12-23';

// The app's own dishes, as Explore, the meal plan, the groceries and the log all take them (src/menu.ts).

const eats = (diet: Diet, kcal = 2240, protein = 156) => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet };
  s.targets = { kcal, protein, carbs: 264, fat: 62, fibre: 30 };
  setState(s);
};
beforeEach(() => eats('veg'));

const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain'];
const foodsOf = (name: string) => menuDish(name)!.meal.items.map(([id]) => PLAN_FOODS[String(id)].l);

describe('the dishes someone can eat', () => {
  it('are those of every way of eating that asks for the same or more', () => {
    const count = (d: Diet) => (eats(d), menu().length);
    expect(DIETS.map(count)).toEqual([218, 314, 409, 112]);
  });
  it('hold nothing a person does not eat', () => {
    const MEAT = /chicken|fish|mutton|keema matar|prawn|tuna/i,
      EGG = /egg|anda|omelette/i;
    for (const diet of DIETS) {
      eats(diet);
      const all = menu().flatMap((d) => [d.name, ...foodsOf(d.name)]);
      expect(all.length).toBeGreaterThan(300);
      if (diet !== 'nonveg') expect(all.filter((x) => MEAT.test(x)), diet).toEqual([]);
      if (diet === 'veg' || diet === 'jain') expect(all.filter((x) => EGG.test(x)), diet).toEqual([]);
    }
    // A Jain eater gets the dishes of the Jain plan and no others.
    eats('jain');
    expect(menu().map((d) => d.name).sort()).toEqual(INDIAN_PLANS.jain.flat().map((m) => m.name).sort());
  });
  it('are known by their names: no two share one, and one name is always the same foods', () => {
    const foods = new Map<string, string>();
    for (const diet of DIETS)
      for (const m of INDIAN_PLANS[diet].flat()) {
        const is = m.items.map(([id]) => String(id)).join();
        expect(foods.get(m.name) ?? is, m.name).toBe(is);
        foods.set(m.name, is);
      }
    for (const diet of DIETS) expect(new Set(INDIAN_PLANS[diet].flat().map((m) => m.name)).size, `${diet}: each dish stands once in its plan`).toBe(112);
  });
  it('keep their names: one that was shipped is still a dish, or OLD_DISH says what it is called now', () => {
    // A plan, a logged food and a saved copy know a dish by its name. When a name changes, the old one goes into OLD_DISH
    // (src/menu.ts) and stays in this list; new names are added to it.
    const shipped = JSON.parse(readFileSync(new URL('./dishnames.json', import.meta.url), 'utf8')) as string[],
      now = new Set(DIETS.flatMap((d) => INDIAN_PLANS[d].flat().map((m) => m.name)));
    expect(shipped.filter((n) => !now.has(n) && !now.has(OLD_DISH[n]))).toEqual([]);
    expect([...now].filter((n) => !shipped.includes(n)), 'new names belong in tests/dishnames.json').toEqual([]);
  });
  it('have the amounts and numbers of the plan they come from, for any calories', () => {
    for (const diet of DIETS)
      for (const kcal of [1200, 1640, 2240, 3100, 4000]) {
        eats(diet, kcal);
        for (let day = 0; day < 28; day++)
          scaledPlanDay(day).forEach((m, i) => {
            const d = menuDish(m.name)!;
            // Calories, protein, carbs and fat in whole numbers, as every screen shows them: so what a day's dishes come to
            // is what was eaten once they are logged, not one calorie more or less.
            expect(d.meal, m.name).toEqual({ ...m, v: m.v.map((x, k) => (k < 4 && x != null ? Math.round(x) : x)) });
            expect(d.slots, m.name).toContain(SLOTS[i]);
            expect([d.kcal, d.protein], m.name).toEqual([Math.round(val(m.v, 'kcal')), Math.round(val(m.v, 'protein'))]);
          });
      }
  });
  it('follow the person: another way of eating or other calories change them at once', () => {
    const was = menuDish('Moong dal chilla with low-fat hung curd and papaya')!;
    S.targets.kcal = 1500;
    expect(menuDish(was.name)!.kcal).toBeLessThan(was.kcal);
    S.profile!.diet = 'nonveg';
    expect(menu().length).toBe(409);
  });
});

describe('a dish name in two lines', () => {
  it('splits at "with", or at the first comma, and never changes a word', () => {
    expect(splitName('Moong dal chilla with low-fat hung curd and papaya')).toEqual(['Moong dal chilla', 'with low-fat hung curd and papaya']);
    expect(splitName('Boiled soybeans, toned milk and orange')).toEqual(['Boiled soybeans', 'with toned milk and orange']);
    expect(splitName('Dal dhokli')).toEqual(['Dal dhokli', '']);
  });
  it('gives every dish a first line of one to four words', () => {
    eats('nonveg');
    for (const d of menu()) {
      expect(d.title.length, d.name).toBeLessThanOrEqual(30);
      expect(`${d.title}${d.rest && (d.name.includes(' with ') ? ` ${d.rest}` : `, ${d.rest.slice(5)}`)}`).toBe(d.name);
    }
  });
});

describe('the order of a list', () => {
  it('is by the whole numbers on screen, fewer calories first between equals, then the name', () => {
    for (const diet of DIETS) {
      eats(diet);
      const p = sortDishes(menu(), 'protein'),
        k = sortDishes(menu(), 'kcal');
      for (let i = 1; i < p.length; i++) {
        expect(p[i - 1].protein, p[i].name).toBeGreaterThanOrEqual(p[i].protein);
        if (p[i - 1].protein === p[i].protein) expect(p[i - 1].kcal, p[i].name).toBeLessThanOrEqual(p[i].kcal);
        expect(k[i - 1].kcal, k[i].name).toBeLessThanOrEqual(k[i].kcal);
        if (k[i - 1].kcal === k[i].kcal) expect(k[i - 1].protein, k[i].name).toBeGreaterThanOrEqual(k[i].protein);
      }
    }
  });
  it('never touches the list it was given', () => {
    const before = menu().map((d) => d.name);
    sortDishes(menu(), 'protein');
    expect(menu().map((d) => d.name)).toEqual(before);
  });
  it('shows other foods, not one food in seven ways, when only a few are shown, still in order', () => {
    // The seven dinners with the most protein are all tofu.
    for (const diet of DIETS) {
      eats(diet);
      for (const slot of SLOTS) {
        const few = varied(sortDishes(menu().filter((d) => d.slots.includes(slot)), 'protein'), 8),
          said = `${diet} ${slot}`;
        expect(few, said).toHaveLength(8);
        expect(new Set(few.map((d) => d.title)).size, said).toBe(8);
        for (let i = 1; i < few.length; i++) expect(few[i - 1].protein, said).toBeGreaterThanOrEqual(few[i].protein);
        if (slot === 'd') expect(few.filter((d) => d.title.startsWith('Tofu')).length, said).toBe(1);
      }
    }
    expect(varied([], 8)).toEqual([]);
  });
  it('shows a few others every day, and the same ones all day', () => {
    const dinners = menu().filter((d) => d.slots.includes('d')),
      on = (date: string) => ofTheDay(dinners, date, 8).map((d) => d.name);
    expect(on(D)).toHaveLength(8);
    expect(on(D)).toEqual(on(D));
    expect(new Set(on(D)).size).toBe(8);
    // In four weeks most of what there is has been on the page.
    const seen = new Set(Array.from({ length: 28 }, (_, i) => on(addDays(D, i))).flat());
    expect(seen.size).toBeGreaterThan(dinners.length * 0.9);
    expect(on(addDays(D, 1))).not.toEqual(on(D));
  });
});

describe('high protein and lighter', () => {
  const PEOPLE = [[1200, 116], [1200, 60], [1500, 110], [2240, 156], [3000, 180], [4000, 160]] as const;
  it('are the quarter of each meal’s dishes with the most protein, or the fewest calories, in that order', () => {
    for (const [kcal, protein] of PEOPLE)
      for (const diet of DIETS) {
        eats(diet, kcal, protein);
        for (const by of ['protein', 'kcal'] as const)
          for (const slot of SLOTS) {
            const all = menu().filter((d) => d.slots.includes(slot)),
              top = quarter(by, [slot]),
              n = (d: MenuDish) => (by === 'protein' ? -d.protein : d.kcal),
              said = `${diet} ${kcal} ${by} ${slot}`;
            // Something for every meal and everybody, whatever the targets are, and never most of what there is.
            expect(top.length, said).toBeGreaterThanOrEqual(all.length / 4);
            expect(top.length, said).toBeLessThan(all.length * 0.45);
            expect(top, said).toEqual(sortDishes(top, by));
            // No dish that is left out is as good as the last one that is in.
            const last = n(top[top.length - 1]);
            expect(all.filter((d) => !top.includes(d) && n(d) <= last), said).toEqual([]);
          }
      }
  });
  it('for any meal hold the four quarters together, each dish once', () => {
    for (const by of ['protein', 'kcal'] as const) {
      const all = quarter(by);
      expect(new Set(all).size).toBe(all.length);
      expect(new Set(all)).toEqual(new Set(SLOTS.flatMap((s) => quarter(by, [s]))));
      expect(all).toEqual(sortDishes(all, by));
    }
  });
});

describe('searching the dishes', () => {
  const names = (q: string) => findDishes(q).map((d) => d.name);
  /** Every dish found has one of these words in its name or among its foods. */
  const all = (q: string, re: RegExp) => {
    const found = findDishes(q);
    expect(found.length, q).toBeGreaterThan(0);
    for (const d of found) expect(`${d.name} ${foodsOf(d.name).join(' ')}`, `${q}: ${d.name}`).toMatch(re);
    return found.length;
  };
  it('goes by the dish and by what is in it', () => {
    expect(all('paneer', /paneer/i)).toBeGreaterThan(20);
    expect(all('papaya', /papaya/i)).toBeGreaterThan(5);
    expect(names('Moong dal chilla')[0]).toMatch(/^Moong dal chilla/);
  });
  it('brings the dishes named after it first, then those that only come with it, each with the most protein first', () => {
    // "paneer" began with idli, sweet dalia, seviyan and two porridges, all with paneer beside them: the first paneer dish
    // was the sixth.
    for (const q of ['paneer', 'rice', 'dal', 'soya', 'dosa', 'tofu', 'pan']) {
      const { named, more } = searchDishes(q);
      expect(named.length, q).toBeGreaterThan(0);
      expect(findDishes(q), q).toEqual([...named, ...more]);
      for (const part of [named, more]) expect(part, q).toEqual(sortDishes(part, 'protein'));
      for (const d of more) expect(d.title, `${q}: ${d.name}`).not.toMatch(new RegExp(q, 'i'));
    }
    for (const d of searchDishes('paneer').named) expect(d.title).toMatch(/paneer/i);
    // Peas beside a dish of peanuts do not make it a dish of peas.
    eats('nonveg');
    for (const d of searchDishes('peas').named) expect(d.title).toMatch(/\bpeas?\b|matar/i);
  });
  it('needs every word, in any order', () => {
    all('paneer roti', /paneer.*roti|roti.*paneer/is);
    expect(names('roti paneer').sort()).toEqual(names('paneer roti').sort());
    expect(names('paneer pizza')).toEqual([]);
  });
  it('finds while a word is being typed', () => {
    expect(names('pan').length).toBeGreaterThanOrEqual(names('paneer').length);
    expect(names('paneer ro').length).toBeGreaterThan(0);
    expect(names('')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });
  it('takes a whole word for what it is: peas are not peanuts', () => {
    eats('nonveg');
    for (const d of findDishes('peas')) expect(`${d.name} ${foodsOf(d.name).join(' ')}`).toMatch(/\bpeas?\b|matar/i);
  });
  it('knows the other words for a food', () => {
    eats('nonveg');
    for (const [q, re] of [
      ['chapati', /roti/i], ['dahi', /curd/i], ['yogurt', /curd/i], ['spinach', /palak|spinach/i], ['cauliflower', /gobhi|cauliflower/i], ['potato', /aloo/i],
      ['brinjal', /baingan/i], ['eggplant', /baingan/i], ['okra', /bhindi/i], ['lady finger', /bhindi/i], ['fenugreek', /methi/i], ['carrot', /gajar/i], ['bottle gourd', /lauki/i],
      ['kidney beans', /rajma/i], ['chole', /chickpeas|chana|channa/i], ['anda', /egg|anda/i], ['chaas', /buttermilk/i], ['cottage cheese', /paneer/i], ['soya', /soya|soybean/i], ['lentils', /dal\b|lentils/i],
      ['protein powder', /whey|protein/i], ['pumpkin', /pumpkin|petha/i], ['murgh', /chicken/i], ['machli', /fish/i], ['porridge', /daliya|dalia|porridge/i], ['peanut', /peanuts/i], ['millet', /jowar/i],
    ] as const)
      all(q, re);
  });
  it('says which food it is when the name does not: whey is in the shakes', () => {
    const shake = findDishes('whey')[0];
    expect(shake.name).not.toMatch(/whey/i);
    expect(foodWith(shake, 'whey')).toBe('whey protein');
    // Where the name has the word, that is reason enough.
    expect(foodWith(findDishes('paneer')[0], 'paneer')).toBeUndefined();
    expect(foodWith(shake, 'no such food')).toBeUndefined();
    expect(foodWith(shake, '')).toBeUndefined();
  });
  it('can be typed as anyone types: capitals, spaces, accents and odd signs', () => {
    expect(names('  PANEER ')).toEqual(names('paneer'));
    expect(names('paneer, roti')).toEqual(names('paneer roti'));
    expect(names('<b>')).toEqual(names('b'));
    for (const q of ['constructor', '__proto__', '%', '٣', '🙂', '...']) expect(names(q), q).toEqual([]);
  });
});

describe('logging a dish', () => {
  const NAME = 'Moong dal chilla with low-fat hung curd and papaya';
  it('puts one food into the day, with the numbers that were on screen', () => {
    const d = menuDish(NAME)!;
    const e = logDish(D, 'b', d);
    expect(peekDay(D)!.e).toHaveLength(1);
    expect([e.slot, e.name, e.fid, e.items]).toEqual(['b', NAME, null, d.meal.items]);
    expect(Math.round(val(dayTotals(D), 'kcal'))).toBe(d.kcal);
    expect(Math.round(val(dayTotals(D), 'protein'))).toBe(d.protein);
    // Its own copy: changing the entry later must not change the dish.
    e.items![0][1] = 999;
    e.v[0] = 1;
    expect(menuDish(NAME)!.meal.items[0][1]).not.toBe(999);
    expect(menuDish(NAME)!.kcal).toBe(d.kcal);
  });
  it('is recognised in the day afterwards, also under another name or in another meal', () => {
    const d = menuDish(NAME)!;
    expect(loggedDish(D, NAME)).toBeUndefined();
    const e = logDish(D, 'b', d);
    expect(loggedDish(D, NAME)?.id).toBe(e.id);
    expect(loggedDish('2026-12-22', NAME)).toBeUndefined();
    e.name = 'My breakfast';
    e.slot = 'l';
    expect(loggedDish(D, NAME)?.id).toBe(e.id);
  });
  it('is recognised when an earlier version of the app logged it, by its name and not by its place in the plan', () => {
    const name = INDIAN_PLANS.veg[9][0].name;
    S.days[D] = { e: [{ id: 'old', slot: 'b', name, fid: null, g: 300, v: [400], plan: '9-0', t: 1 }] };
    expect(dishOf(S.days[D].e[0])).toBe(name);
    expect(loggedDish(D, name)?.id).toBe('old');
    // The tenth breakfast is another dish for someone who eats egg: that one was never eaten.
    S.profile!.diet = 'egg';
    expect(INDIAN_PLANS.egg[9][0].name).not.toBe(name);
    expect(loggedDish(D, INDIAN_PLANS.egg[9][0].name)).toBeUndefined();
    expect(loggedDish(D, name)?.id).toBe('old');
    // Under another name nobody can say which dish it was: no crash, no dish.
    S.days[D].e[0].name = 'Usual breakfast';
    expect(dishOf(S.days[D].e[0])).toBeUndefined();
  });
  it('counts as a use of the copy the person saved, which stands by how often it was eaten', () => {
    const f = saveDish(menuDish(NAME)!);
    expect(S.used[String(f.id)]).toBeUndefined();
    logDish(D, 'b', menuDish(NAME)!);
    expect(S.used[String(f.id)].slice(0, 2)).toEqual([1, f.portions[0][1]]);
  });
});

describe('saving a dish', () => {
  const NAME = 'Moong dal chilla with low-fat hung curd and papaya';
  it('keeps a copy among the person’s own meals: one serving is the dish, with the same numbers and foods', () => {
    eats('nonveg');
    for (const d of menu()) {
      S.myFoods = [];
      const f = saveDish(d);
      expect(S.myFoods).toEqual([f]);
      const one = forGrams(f, f.portions[0][1]);
      expect(f.portions[0][0], d.name).toBe('1 serving');
      NKEYS.forEach((k, i) => {
        const was = d.meal.v[i];
        if (was == null) expect(one[i], `${d.name} ${k}`).toBeNull();
        else expect(Math.abs(one[i]! - was), `${d.name} ${k}`).toBeLessThanOrEqual(Math.max(0.01, was * 0.002));
      });
      expect([Math.round(one[0]!), Math.round(one[1]!)], d.name).toEqual([d.kcal, d.protein]);
      expect(f.recipe!.items.map((x) => x.g), d.name).toEqual(d.meal.items.map(([, g]) => g));
      expect([...(f.x ?? [])].sort(), d.name).toEqual([...(d.meal.x ?? [])].filter((k) => d.meal.v[NKEYS.indexOf(k)] != null).sort());
    }
  });
  it('is known by the dish, so it can be told and taken back', () => {
    const d = menuDish(NAME)!;
    expect(savedDish(NAME)).toBeUndefined();
    const f = saveDish(d);
    expect(savedDish(NAME)).toBe(f);
    expect(f.name).toBe(NAME);
    saveDish(d); // a second tap saves nothing twice
    expect(S.myFoods).toHaveLength(1);
    // Renamed by the person, it is still that dish.
    f.name = 'My chilla';
    expect(savedDish(NAME)?.name).toBe('My chilla');
  });
  it('gives every dish an id of its own that the account takes', () => {
    eats('nonveg');
    const ids = menu().map((d) => savedId(d.name));
    expect(new Set(ids).size).toBe(409);
    for (const id of ids) expect(id).toMatch(/^d-[a-z0-9-]{1,60}$/);
  });
  it('is that dish in the log as well, when the copy was logged', () => {
    const f = saveDish(menuDish(NAME)!);
    const e = logFood('2026-12-23', 'l', f, f.portions[0][1]);
    expect(loggedDish('2026-12-23', NAME)?.id).toBe(e.id);
  });
});

describe('a dish that gets another name in a later version', () => {
  const OLD = 'Moong dal chilla, hung curd and papaya', // as it might have been called
    NOW = 'Moong dal chilla with low-fat hung curd and papaya';
  beforeEach(() => void (OLD_DISH[OLD] = NOW));
  afterEach(() => void delete OLD_DISH[OLD]);
  it('is still the dish that was planned, logged and saved', () => {
    S.days[D] = { e: [{ id: 'x', slot: 'b', name: OLD, fid: null, g: 300, v: [400], plan: OLD, t: 1 }] };
    startPlan(true, D);
    S.mealplan!.days = { [D]: { b: OLD } };
    S.myFoods = [{ ...saveDish(menuDish(NOW)!), id: savedId(OLD), name: OLD }];
    expect(plannedDish(D, 'b')?.name).toBe(NOW);
    expect(loggedDish(D, NOW)?.id).toBe('x');
    expect(savedDish(NOW)?.name).toBe(OLD);
    expect(saveDish(menuDish(NOW)!).name).toBe(OLD); // not a second copy
    setPlanned(D, 'l', NOW, D);
    expect(S.mealplan!.days![D].l).toBe(NOW);
  });
});

describe('a copy that was changed', () => {
  it('is told from one that is as it was saved, also after a backup', () => {
    const f = saveDish(menuDish('Moong dal chilla with low-fat hung curd and papaya')!);
    expect(f.recipe!.dish).toBe(f.name);
    const back = migrate(JSON.parse(JSON.stringify(S)));
    expect(back.myFoods[0].recipe!.dish).toBe(f.name);
    back.myFoods[0].recipe!.dish = 5 as never;
    expect(migrate(back).myFoods[0].recipe).not.toHaveProperty('dish');
  });
});

describe('the dish of a date', () => {
  it('is the plan’s own for that day, and goes round after 28 days', () => {
    for (const [i, slot] of SLOTS.entries()) {
      expect(plannedByDate('2026-01-14', slot)!.name).toBe(INDIAN_PLANS.veg[9][i].name);
      expect(plannedByDate('2026-02-11', slot)!.name).toBe(INDIAN_PLANS.veg[9][i].name);
    }
    expect(EATS.jain).toEqual(['jain']);
  });
});
