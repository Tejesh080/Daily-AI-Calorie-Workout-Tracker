import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import {
  INDIAN_BASE_KCAL,
  INDIAN_PLANS,
  PLAN,
  PLAN_FOODS,
  mealNutrients,
  planFactorFor,
  AU_PLAN,
  planFor,
  prepFor,
  roundItemGrams,
  scalePlanDay,
  scalePlanMeal,
} from '../src/data/plan';
import { forGrams, getFood, setDB } from '../src/foods';
import { PLAN_EPOCH, activePlan, logPlanMeal, planDayFor, planFactor, planIndexFor, planMeal, planWeekFor, prepWeekFor, scaledPlanDay } from '../src/logic';
import { DIETS, I, dietOf, type Diet, type Profile } from '../src/nutrients';
import { migrate } from '../src/state';

const raw = JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'));
setDB(raw);

const ALL_DIETS: Diet[] = DIETS.map((d) => d.v);
// The lowest protein share any day may have at the 2000 kcal base: 115 g (veg, Jain), 120 g (egg) and 130 g (non-veg) a day.
// The averages are held higher still, see the Protein block below.
const PROTEIN_FLOOR: Record<Diet, number> = { veg: 0.23, egg: 0.24, nonveg: 0.26, jain: 0.23 };
// A day scaled down to a small target keeps its 100 g main dishes and shrinks the boosters around them, so its share can
// slip by a point or two.
const SCALED_SLIP = 0.03;
const NONVEG_RE = /\b(chicken|mutton|lamb|beef|pork|ham|bacon|fish|tuna|salmon|tilapia|catfish|basa|prawn|shrimp|turkey|meat|seafood)\b/i;
const EGG_RE = /\b(egg|eggs|omelet|omelette|anda|ande|mayonnaise)\b/i;
const NOT_JAIN_RE = /\b(onion|garlic|potato|potatoes|carrot|carrots|radish|beetroot|ginger|yam|colocasia|turnip|shallot|mushroom|honey|brinjal|baingan|eggplant|vangi)\b/i;

describe('Indian meal plans', () => {
  it('has 28 days x 4 meals for every diet and every food exists in the database', () => {
    for (const diet of ALL_DIETS) {
      const plan = INDIAN_PLANS[diet];
      expect(plan).toHaveLength(28);
      let indbCount = 0;
      for (const day of plan) {
        expect(day).toHaveLength(4);
        for (const meal of day) {
          expect(meal.name.length).toBeGreaterThan(0);
          expect(meal.items.length).toBeGreaterThan(0);
          expect(meal.v.every((x) => x != null)).toBe(true);
          for (const [id, grams] of meal.items) {
            expect(grams).toBeGreaterThan(0);
            const f = getFood(id);
            expect(f, `Missing food id ${id} in ${diet} meal "${meal.name}"`).not.toBeNull();
            expect(['i', 'n', 's', 'f']).toContain(f!.src); // n: IFCT 2017 (plain paneer)
            if (f!.src === 'i') indbCount++;
          }
        }
      }
      expect(indbCount).toBeGreaterThan(20);
    }
  });

  it('keeps veg and jain plans free of non-veg and egg items, and uses only jain-tagged dishes for jain', () => {
    for (const diet of ['veg', 'jain'] as const) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          for (const [id] of meal.items) {
            const f = getFood(id)!;
            if (f.src === 'i') {
              expect(f.diet, `${f.name} in ${diet}`).toBe('v');
              if (diet === 'jain') expect(f.jain, `${f.name} must be jain-tagged`).toBe(true);
            }
            expect(NONVEG_RE.test(f.name), `Non-veg item "${f.name}" in ${diet}`).toBe(false);
            expect(EGG_RE.test(f.name), `Egg item "${f.name}" in ${diet}`).toBe(false);
            if (diet === 'jain') {
              expect(NOT_JAIN_RE.test(f.name), `Non-Jain item "${f.name}" in jain`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('keeps the egg plan free of meat and fish while including egg items', () => {
    let eggItems = 0;
    for (const day of INDIAN_PLANS.egg) {
      for (const meal of day) {
        for (const [id] of meal.items) {
          const f = getFood(id)!;
          if (f.src === 'i') expect(f.diet, `${f.name} in egg`).not.toBe('n');
          expect(NONVEG_RE.test(f.name), `Non-veg item "${f.name}" in egg`).toBe(false);
          if (f.diet === 'e' || EGG_RE.test(f.name)) eggItems++;
        }
      }
    }
    expect(eggItems).toBeGreaterThan(7);
  });

  it('keeps every day within 10% of the 2000 kcal base, at the diet\'s protein floor and at or under 2000 mg sodium', () => {
    const lo = INDIAN_BASE_KCAL * 0.9;
    const hi = INDIAN_BASE_KCAL * 1.1;
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        const kcal = day.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
        const protein = day.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
        const sodium = day.reduce((a, m) => a + (m.v[I.sodium] ?? 0), 0);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeGreaterThanOrEqual(lo);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeLessThanOrEqual(hi);
        expect((protein * 4) / kcal, `${diet} day ${di + 1} protein share`).toBeGreaterThanOrEqual(PROTEIN_FLOOR[diet]);
        expect(sodium, `${diet} day ${di + 1} sodium`).toBeLessThanOrEqual(2000);
      }
    }
  });

  it('uses real paneer, whole-milk Greek yogurt and whole milk, and tags brinjal as non-Jain', () => {
    let wholeMilkUses = 0;
    for (const diet of ALL_DIETS) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          for (const [id] of meal.items) {
            const f = getFood(id)!;
            if (f.name === 'Milk, whole') wholeMilkUses++;
            expect(f.name).not.toBe('Cheese, cottage, lowfat, low sodium');
            expect(f.name).not.toBe('Yogurt, Greek, nonfat milk, plain');
            expect(f.name).not.toBe('Milk, low fat (1%)');
          }
        }
      }
    }
    expect(wholeMilkUses).toBeGreaterThan(0);
    expect(getFood('i-ASC187')?.jain).toBe(false);
    expect(getFood('i-BFP132')?.jain).toBe(false);
  });

  it('adds salt to taste on unsalted plain dal, rajma, chickpea and chicken items', () => {
    const unsaltedIds = new Set<number | string>([172421, 173757, 173740, 171477]);
    let seen = 0;
    for (const diet of ALL_DIETS) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          if (meal.items.some(([id]) => unsaltedIds.has(id))) {
            seen++;
            expect(meal.text, meal.name).toContain('(salt to taste)');
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('rounds scaled items to practical servings, shows counts in text and recalculates nutrients', () => {
    const base = INDIAN_PLANS.veg.flat().find((m) => m.items.some(([id]) => id === 'i-ASC096') && m.text.includes('(salt to taste)'))!; // a plate with roti and a plain pulse
    const factor = 0.75;
    const scaled = scalePlanMeal(base, factor);
    expect(scaled.items).toHaveLength(base.items.length);
    for (let i = 0; i < base.items.length; i++) {
      const [id, g] = scaled.items[i];
      expect(id).toBe(base.items[i][0]);
      expect(g).toBe(roundItemGrams(id, base.items[i][1] * factor));
      const meta = PLAN_FOODS[String(id)];
      if (meta.u) {
        expect(g % meta.u[0]).toBe(0);
        expect(g).toBeGreaterThanOrEqual(meta.u[0]);
      } else {
        expect(g % 10).toBe(0);
        expect(g).toBeGreaterThanOrEqual(meta.m ?? 10);
      }
    }
    // Text shows whole counts with grams, e.g. "2 rotis (72 g)" or "1 roti (36 g)"
    expect(scaled.text).toMatch(/\b[1-9]\d* rotis? \(\d+ g\)/);
    expect(scaled.text).toContain('(salt to taste)');

    // Recalculated nutrients match exact sum from foods.json for the rounded grams.
    const expectedKcal = scaled.items.reduce((a, [id, g]) => a + (forGrams(getFood(id)!, g)[I.kcal] ?? 0), 0);
    const expectedProt = scaled.items.reduce((a, [id, g]) => a + (forGrams(getFood(id)!, g)[I.protein] ?? 0), 0);
    // The plan stores each food's nutrients to 4 significant figures, so the sums agree to within 0.2%.
    expect(Math.abs((scaled.v[I.kcal] ?? 0) - expectedKcal)).toBeLessThanOrEqual(expectedKcal * 0.002 + 0.5);
    expect(Math.abs((scaled.v[I.protein] ?? 0) - expectedProt)).toBeLessThanOrEqual(expectedProt * 0.002 + 0.5);
    expect(scaled.v).toEqual(mealNutrients(scaled.items));

    // Whole eggs, egg whites and whole fruit round to integer counts and show counts in text.
    const nvMeals = INDIAN_PLANS.nonveg.flat();
    const withFood = (re: RegExp) => nvMeals.find((m) => m.items.some(([id]) => re.test(getFood(id)!.name)))!;
    expect(scalePlanMeal(withFood(/^Egg, whole/), 0.8).text).toMatch(/\b\d+ boiled eggs? \(\d+ g\)/);
    expect(scalePlanMeal(withFood(/^Egg, white/), 0.8).text).toMatch(/\b\d+ egg whites? \(\d+ g\)/);
    expect(scalePlanMeal(withFood(/^Banana/), 0.8).text).toMatch(/\b\d+ bananas? \(\d+ g\)/);

    // logPlanMeal logs the practical-portion meal and exact rounded grams/nutrients.
    const s = migrate(null);
    s.profile = { sex: 'm', age: 30, heightCm: 175, startKg: 85, goalKg: 75, activity: 1.375, pace: 0.5, diet: 'veg' };
    s.targets = { kcal: 1600, protein: 140, carbs: 160, fat: 45, fibre: 30 };
    setState(s);
    const balanced = scaledPlanDay(0, s)[1];
    const entry = logPlanMeal('2026-11-24', 'l', 0, 1);
    expect(entry.g).toBe(balanced.items.reduce((a, x) => a + x[1], 0));
    expect(entry.v[I.kcal]).toBeCloseTo(balanced.v[I.kcal] ?? 0, 5);
    expect(entry.v[I.protein]).toBeCloseTo(balanced.v[I.protein] ?? 0, 5);
  });

  it('keeps every scaled day within 5% of target, at the protein floor, <= 2000 mg sodium and >= 100 g main dishes', () => {
    for (const target of [1200, 1400, 1500, 1600, 1800, 2000, 2200, 2600]) {
      for (const diet of ALL_DIETS) {
        for (const [di, day] of INDIAN_PLANS[diet].entries()) {
          const scaled = scalePlanDay(day, target, 'INR');
          const dayKcal = scaled.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
          const dayProt = scaled.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
          const dayNa = scaled.reduce((a, m) => a + (m.v[I.sodium] ?? 0), 0);
          expect(Math.abs(dayKcal - target) / target, `${diet} day ${di + 1} at ${target} kcal -> ${dayKcal}`).toBeLessThanOrEqual(0.05);
          expect((dayProt * 4) / dayKcal, `${diet} day ${di + 1} at ${target} kcal protein%`).toBeGreaterThanOrEqual(PROTEIN_FLOOR[diet] - SCALED_SLIP);
          expect(dayNa, `${diet} day ${di + 1} at ${target} kcal sodium`).toBeLessThanOrEqual(2000);
          for (const m of scaled) {
            for (const [id, g] of m.items) {
              const meta = PLAN_FOODS[String(id)];
              if (meta.u) {
                expect(g % meta.u[0], `${diet} d${di + 1} ${meta.l} (${g} g)`).toBe(0);
                expect(g).toBeGreaterThanOrEqual(meta.u[0]);
              } else {
                expect(g % 10, `${diet} d${di + 1} ${meta.l} (${g} g)`).toBe(0);
                expect(g, `${diet} d${di + 1} ${meta.l} (${g} g)`).toBeGreaterThanOrEqual(meta.m ?? 10);
              }
            }
            const shownGrams = [...m.text.matchAll(/(\d+)\s*g\b/g)].map((x) => Number(x[1]));
            expect(shownGrams).toEqual(m.items.map((x) => x[1]));
          }
        }
      }
    }
    // Main dishes (dal, khichdi, curries) never drop below 100 g even at 1200 kcal.
    let checked = 0;
    for (const diet of ALL_DIETS) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const [id, g] of scalePlanDay(day, 1200, 'INR').flatMap((m) => m.items)) {
          if (PLAN_FOODS[String(id)]?.m) {
            checked++;
            expect(g, `${diet}: ${PLAN_FOODS[String(id)].l}`).toBeGreaterThanOrEqual(100);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('plan follows the diet whatever the currency, and the Adelaide plan is off until the Australian launch', () => {
    expect(AU_PLAN).toBe(false);
    for (const diet of ALL_DIETS) {
      expect(planFor(diet, 'INR')).toBe(INDIAN_PLANS[diet]);
      expect(planFor(diet, 'AUD')).toBe(INDIAN_PLANS[diet]);
      expect(prepFor(diet, 'AUD')).toEqual(prepFor(diet, 'INR'));
      expect(planFor(diet, 'AUD', true)).toBe(PLAN);
    }
    const day = INDIAN_PLANS.nonveg[0];
    expect(scalePlanDay(day, 1500, 'AUD')).toEqual(scalePlanDay(day, 1500, 'INR'));
    expect(scalePlanDay(day, 1500, 'AUD')).not.toBe(day);
    expect(planFactorFor(day, 1600, 'AUD')).toBe(planFactorFor(day, 1600, 'INR'));
    // With the Adelaide plan switched on, AUD gets it unscaled.
    expect(planFactorFor(PLAN[0], 1600, 'AUD', true)).toBe(1);
    expect(scalePlanDay(PLAN[0], 1500, 'AUD', true)).toBe(PLAN[0]);
    expect(prepFor('veg', 'AUD', 0, true)).not.toEqual(prepFor('veg', 'AUD'));
    for (const w of [0, 1, 2, 3]) {
      expect(prepFor('jain', 'INR', w).join(' ')).not.toMatch(NONVEG_RE);
      expect(prepFor('jain', 'INR', w).join(' ')).not.toMatch(EGG_RE);
      expect(prepFor('veg', 'INR', w).join(' ')).not.toMatch(NONVEG_RE);
      expect(prepFor('egg', 'INR', w).join(' ')).not.toMatch(NONVEG_RE);
    }
  });

  it('loads an old save without a diet and still shows a plan', () => {
    const oldProfile: Profile = { sex: 'm', age: 30, heightCm: 178, startKg: 103.4, goalKg: 90, activity: 1.55, pace: 0.5 };
    // Pre-v3 Adelaide save (no diet, no currency) keeps AUD prices, but the plan follows the diet.
    const oldAud = migrate({ profile: oldProfile, weights: { '2026-11-01': 100 } });
    expect(oldAud.profile!.diet).toBeUndefined();
    expect(dietOf(oldAud.profile!)).toBe('nonveg');
    expect(oldAud.prefs.currency).toBe('AUD');
    expect(activePlan(oldAud)).toBe(INDIAN_PLANS.nonveg);
    expect(planFactor(0, oldAud)).not.toBe(1);
    const audMeal = planMeal('2026-11-24', 0, oldAud);
    expect(audMeal.name).toBe(INDIAN_PLANS.nonveg[planIndexFor('2026-11-24')][0].name);
    expect(audMeal.v[I.kcal]).toBeGreaterThan(0);

    // An INR save missing diet falls back to non-veg Indian plan and scales to targets.
    const oldInr = migrate({
      profile: oldProfile,
      targets: { kcal: 1800, protein: 150, carbs: 180, fat: 50, fibre: 30 },
      prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR' },
    });
    expect(activePlan(oldInr)).toBe(INDIAN_PLANS.nonveg);
    const inrMeal = planMeal('2026-11-24', 0, oldInr);
    expect(inrMeal.name).toBe(INDIAN_PLANS.nonveg[planIndexFor('2026-11-24')][0].name);
    expect(inrMeal.v[I.kcal]).toBeGreaterThan(0);
  });
});

describe('Four weeks of meals per diet', () => {
  it('never repeats a meal name within a diet', () => {
    for (const diet of ALL_DIETS) {
      const names = INDIAN_PLANS[diet].flatMap((day) => day.map((m) => m.name));
      expect(names, diet).toHaveLength(112);
      expect(new Set(names).size, `${diet} repeats`).toBe(112);
    }
  });

  it('varies the food from one week to the next: most days differ and no whole day repeats', () => {
    for (const diet of ALL_DIETS) {
      const days = INDIAN_PLANS[diet].map((d) => d.map((m) => m.name).join('|'));
      expect(new Set(days).size, diet).toBe(28);
      for (let w = 1; w < 4; w++) {
        let same = 0;
        for (let i = 0; i < 7; i++) for (let s = 0; s < 4; s++) if (INDIAN_PLANS[diet][w * 7 + i][s].name === INDIAN_PLANS[diet][i][s].name) same++;
        expect(same, `${diet} week ${w + 1} against week 1`).toBe(0);
      }
    }
  });

  it('gives every day of every week its diet\'s protein share, and keeps Jain weeks free of onion, garlic and roots', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        const kcal = day.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
        const protein = day.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
        expect((protein * 4) / kcal, `${diet} day ${di + 1}`).toBeGreaterThanOrEqual(PROTEIN_FLOOR[diet]);
      }
    }
    for (const day of INDIAN_PLANS.jain) {
      for (const m of day) {
        expect(NOT_JAIN_RE.test(m.name), m.name).toBe(false);
        for (const [id] of m.items) expect(NOT_JAIN_RE.test(getFood(id)!.name), `${m.name}: ${getFood(id)!.name}`).toBe(false);
      }
    }
  });

  it('puts plenty of eggs in the egg plan and chicken or fish in the non-veg plan across the four weeks', () => {
    const count = (diet: Diet, re: RegExp) => INDIAN_PLANS[diet].flat().flatMap((m) => m.items).filter(([id]) => re.test(getFood(id)!.name)).length;
    expect(count('egg', EGG_RE)).toBeGreaterThan(30);
    expect(count('nonveg', /chicken|fish|tilapia|catfish|prawn/i)).toBeGreaterThan(40);
    expect(count('veg', EGG_RE) + count('veg', NONVEG_RE)).toBe(0);
  });
});

describe('Variety limits in the Indian meal plans', () => {
  const SOYA_RE = /soy|textured vegetable|nutrinugget/i;
  const weeks = (diet: Diet) => [0, 1, 2, 3].map((w) => INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7));
  const names = (meals: { items: [number | string, number][] }[]) => meals.flatMap((m) => m.items.map(([id]) => getFood(id)!.name));

  it('has soya (chunks, roasted soya, soybeans, soya dishes) on at most 4 days a week, one soya item a day, at most 50 g of dry chunks in a meal', () => {
    for (const diet of ALL_DIETS) {
      weeks(diet).forEach((week, w) => {
        const days = week.filter((day) => names(day).some((n) => SOYA_RE.test(n))).length;
        expect(days, `${diet} week ${w + 1} soya days`).toBeLessThanOrEqual(4);
        week.forEach((day, di) => {
          expect(names(day).filter((n) => SOYA_RE.test(n)).length, `${diet} week ${w + 1} day ${di + 1} soya items`).toBeLessThanOrEqual(1);
          for (const meal of day) for (const [id, g] of meal.items) if (/^Textured vegetable/i.test(getFood(id)!.name)) expect(g, `${diet}: ${meal.name}`).toBeLessThanOrEqual(50);
        });
      });
    }
  });

  it('has tofu in at most 3 meals a week, as the main dish of a lunch or dinner and never beside a legume main', () => {
    const LEGUME_RE = /\bdal\b|dalma|dhansak|sambar|panchmel|rajmah|kidney|chickpea|channa|chana|lobia curry|cowpeas?, catjang, mature|horsegram|moth|masoor|urad|mung|lentil|pigeon|split|hyacinth|mature seeds|soy/i;
    for (const diet of ALL_DIETS) {
      weeks(diet).forEach((week, w) => {
        let meals = 0;
        for (const day of week) {
          day.forEach((meal, slot) => {
            const ns = names([meal]);
            if (!ns.some((n) => /^tofu/i.test(n))) return;
            meals++;
            expect([1, 3], `${diet} week ${w + 1}: ${meal.name} is not a lunch or dinner`).toContain(slot);
            expect(ns.filter((n) => LEGUME_RE.test(n)), `${diet}: ${meal.name}`).toEqual([]);
          });
        }
        expect(meals, `${diet} week ${w + 1} tofu meals`).toBeLessThanOrEqual(3);
      });
    }
  });

  it('serves one main chicken or fish dish per meal, never a second one bolted on', () => {
    for (const diet of ALL_DIETS) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          expect(names([meal]).filter((n) => /chicken|mutton|keema/i.test(n)).length, `${diet}: ${meal.name}`).toBeLessThanOrEqual(1);
          expect(names([meal]).filter((n) => /\bfish\b|tilapia|catfish|prawn|tuna/i.test(n)).length, `${diet}: ${meal.name}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('gives the Jain plan more variety than before', () => {
    const jain = new Set(INDIAN_PLANS.jain.flat().flatMap((m) => m.items.map(([id]) => String(id))));
    // Raitas, dips and buttermilk gave the old plan most of its variety; with curd once a day they are gone.
    expect(jain.size).toBeGreaterThanOrEqual(60);
  });

  it('writes every prep line with a quantity: a number and a unit', () => {
    const QUANTITY = /\b\d+(?:\.\d+)?\s?(?:kg|g|L|ml|dozen)\b/;
    for (const diet of ALL_DIETS) {
      for (const w of [0, 1, 2, 3]) {
        for (const line of prepFor(diet, 'INR', w)) if (!/^Grind batter/.test(line)) expect(line, `${diet} week ${w + 1}: ${line}`).toMatch(QUANTITY);
      }
    }
  });
});

describe('Second pass: curd once a day, one main protein, realistic prep', () => {
  const CURD_RE = /yogurt|raita|curd|dahi|lassi|buttermilk/i;
  const PANEER_RE = /paneer/i;
  const SOYA_RE = /soy|textured vegetable|nutrinugget/i;
  const TOFU_RE = /^tofu/i;
  const CHICKEN_RE = /chicken|mutton|keema/i;
  const FISH_RE = /\bfish\b|tilapia|catfish|prawn|tuna/i;
  const isEgg = (n: string) => EGG_RE.test(n);
  // A dal: a named dal or lentil, not a sprout.
  const DAL_RE = /\bdal\b|dalma|dhansak|sambar|horsegram|urad|lentils, mature|mung beans, mature|pigeon peas.*mature|peas, split, mature/i;
  const items = (m: { items: [number | string, number][] }) => m.items.map(([id, g]) => ({ name: getFood(id)!.name, g, id }));
  const MAIN_GROUPS: [string, (n: string) => boolean][] = [
    ['paneer', (n) => PANEER_RE.test(n)],
    ['egg', isEgg],
    ['chicken or meat', (n) => CHICKEN_RE.test(n)],
    ['fish', (n) => FISH_RE.test(n)],
    ['tofu', (n) => TOFU_RE.test(n)],
    ['soya', (n) => SOYA_RE.test(n)],
  ];

  it('has curd at most once a day, and hung curd at most 200 g a serving', () => {
    for (const diet of ALL_DIETS) {
      INDIAN_PLANS[diet].forEach((day, di) => {
        const curd = day.flatMap(items).filter((x) => CURD_RE.test(x.name));
        expect(curd.length, `${diet} day ${di + 1}: ${curd.map((x) => x.name).join(', ')}`).toBeLessThanOrEqual(1);
        for (const x of curd) if (/^Yogurt, Greek/.test(x.name)) expect(x.g, `${diet} day ${di + 1} hung curd`).toBeLessThanOrEqual(200);
      });
    }
  });

  it('never doubles a dish with its own main ingredient, and keeps to one main protein per meal', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        for (const meal of day) {
          const names = items(meal).map((x) => x.name);
          for (const [label, test] of MAIN_GROUPS) {
            expect(names.filter(test).length, `${diet} day ${di + 1}: ${meal.name} has two ${label} items`).toBeLessThanOrEqual(1);
          }
          const groups = MAIN_GROUPS.filter(([, test]) => names.some(test)).map(([label]) => label);
          expect(groups.length, `${diet} day ${di + 1}: ${meal.name} mixes ${groups.join(' and ')}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('has paneer in one meal a day at most', () => {
    for (const diet of ALL_DIETS) {
      INDIAN_PLANS[diet].forEach((day, di) => {
        expect(day.filter((m) => items(m).some((x) => PANEER_RE.test(x.name))).length, `${diet} day ${di + 1}`).toBeLessThanOrEqual(1);
      });
    }
  });

  it('has one dal in a meal at most', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        for (const meal of day) {
          const dals = items(meal).filter((x) => DAL_RE.test(x.name) && !/sprout/i.test(x.name));
          expect(dals.length, `${diet} day ${di + 1}: ${meal.name} has ${dals.map((x) => x.name).join(' and ')}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('serves at most 3 rotis in a meal, and no odd add-ons to breakfast', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        day.forEach((meal, slot) => {
          const rotis = meal.items.reduce((a, [id, g]) => {
            const u = PLAN_FOODS[String(id)]?.u;
            return u && /roti/.test(u[1]) ? a + g / u[0] : a;
          }, 0);
          expect(rotis, `${diet} day ${di + 1}: ${meal.name}`).toBeLessThanOrEqual(3);
          const names = items(meal).map((x) => x.name);
          if (slot === 0) expect(names.filter((n) => /^Soybeans, mature cooked/.test(n)), `${diet} day ${di + 1} breakfast`).toEqual([]);
          if (names.some((n) => /^Dahi vada/i.test(n))) expect(names.filter((n) => CURD_RE.test(n)).length, `${meal.name}`).toBe(1);
        });
      }
    }
  });

  it('has whey as a snack on at most 5 days a week, and never at breakfast, lunch or dinner', () => {
    for (const diet of ALL_DIETS) {
      for (let w = 0; w < 4; w++) {
        let n = 0;
        INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).forEach((day) =>
          day.forEach((meal, slot) => {
            if (items(meal).some((x) => /whey/i.test(x.name))) {
              n++;
              expect(slot, `${diet} week ${w + 1}: ${meal.name}`).toBe(2);
            }
          }),
        );
        expect(n, `${diet} week ${w + 1} whey snacks`).toBeLessThanOrEqual(5);
      }
    }
  });

  it('asks for no more than 2 kg of hung curd, which is 4 kg of curd to set, in a week of prep', () => {
    const grams = (s: string) => {
      const m = s.match(/(\d+(?:\.\d+)?) (kg|g)\b/);
      return m ? Number(m[1]) * (m[2] === 'kg' ? 1000 : 1) : 0;
    };
    for (const diet of ALL_DIETS) {
      for (const w of [0, 1, 2, 3]) {
        const curd = prepFor(diet, 'INR', w).filter((l) => /\bcurd\b/i.test(l)).reduce((a, l) => a + grams(l), 0);
        expect(curd, `${diet} week ${w + 1} curd to hang or set`).toBeLessThanOrEqual(4000);
      }
    }
  });

  it('has hung curd on at most 5 days a week, and tells you to hang it in two batches because it keeps 4 days', () => {
    for (const diet of ALL_DIETS) {
      for (const w of [0, 1, 2, 3]) {
        const days = INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).filter((day) => day.some((m) => items(m).some((x) => /^Yogurt, Greek/.test(x.name)))).length;
        expect(days, `${diet} week ${w + 1} hung curd days`).toBeLessThanOrEqual(5);
        const line = prepFor(diet, 'INR', w).find((l) => /^Hang/.test(l));
        if (days > 0) expect(line, `${diet} week ${w + 1}`).toMatch(/two batches.*keeps 4 days/);
      }
    }
  });

  it('sets curd to hang for about twice the hung curd the week uses', () => {
    for (const diet of ALL_DIETS) {
      for (const w of [0, 1, 2, 3]) {
        let hung = 0;
        INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).forEach((day) =>
          day.forEach((m) => items(m).forEach((x) => { if (/^Yogurt, Greek/.test(x.name)) hung += x.g; })));
        const line = prepFor(diet, 'INR', w).find((l) => /^Hang/.test(l));
        const kg = line ? Number(line.match(/Hang (\d+(?:\.\d+)?) (kg|g)/)![1]) * (/ kg /.test(line) ? 1000 : 1) : 0;
        if (hung === 0) expect(line, `${diet} week ${w + 1}`).toBeUndefined();
        else expect(Math.abs(kg - hung * 2), `${diet} week ${w + 1}: ${line} for ${hung} g`).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('Variety: one plate, no side vegetable or plain dal in every meal', () => {
  // A lunch or dinner is one main (a pulse dish or a protein dish), one carb and at most one vegetable side plus a salad.
  const CARB_RE = /roti|chapati|paratha|poori|thepla|khakhra|dosa|idli|chilla|dhokla|poha|upma|pulao|khichri|khichdi|biryani|rice|quinoa|noodles/i;
  const PROTEIN_RE = /paneer|^tofu|soy|textured vegetable|nutrinugget|\beggs?\b|omelet|omelette|\banda\b|bhurji|chicken|mutton|keema|\bfish\b|tilapia|catfish|prawn|tuna|salmon/i;
  const PULSE_RE = /\bdal\b|dalma|dhansak|sambar|panchmel|rajmah|kidney|chickpea|channa|chana|lobia curry|cowpeas?, catjang, mature|horsegram|moth|masoor|urad|mung|mungo|lentil|pigeon|split|hyacinth|mature seeds|rasam|kadhi/i;
  const SALAD_RE = /^(Cucumber, raw|Tomatoes, raw|Peppers, sweet|Kale salad)/i;
  const SIDE_RE =
    /^(Spinach, cooked|Okra, cooked|Cabbage, cooked|Cauliflower, cooked|Broccoli, cooked|Beans, snap|Gourd, white|Pumpkin, cooked|Peas, green)|bhindi|okra\/lady|stuffed okra|crispy okra|bhartha|cabbage and peas|phoolgobhi|cauliflower (?:with|au|musallam)|beans (?:foogath|with coconut)|stuffed (?:round|capsicum|tomatoes|bittergourd)|pea (?:curry|potato)|jalfrezi|stir fry|bathua bhujia|papaya|carrot and|potato (?:fenugreek|cauliflower)|lotus stem|baked vegetables|vegetable curry with coconut|avial|sarson|broccoli delight|mushroom matar|palak mushroom|spinach and potato|bharwa/i;
  const PLAIN_DAL_RE = /^(Lentils, mature seeds, cooked|Pigeon peas.*mature seeds, cooked|Peas, split, mature seeds, cooked|Mung beans, mature seeds, cooked|Mungo beans, mature seeds, cooked)/i;
  const MILK = 'Milk, whole';
  type Item = { name: string; g: number; id: number | string };
  const itemsOf = (m: { items: [number | string, number][] }): Item[] => m.items.map(([id, g]) => ({ name: getFood(id)!.name, g, id }));
  const kind = (n: string): 'carb' | 'main' | 'side' | 'salad' | 'other' => {
    if (CARB_RE.test(n)) return 'carb';
    if (PROTEIN_RE.test(n) || PULSE_RE.test(n)) return 'main';
    if (SALAD_RE.test(n)) return 'salad';
    if (SIDE_RE.test(n)) return 'side';
    return 'other';
  };
  // Lunch is slot 1 and dinner slot 3.
  const mains = (diet: Diet) => INDIAN_PLANS[diet].flatMap((day, di) => [1, 3].map((slot) => ({ di, slot, meal: day[slot] })));

  it('has no side vegetable or vegetable dish in more than 8 of the 56 lunches and dinners, or in both meals of one day', () => {
    for (const diet of ALL_DIETS) {
      const count = new Map<string, number>();
      INDIAN_PLANS[diet].forEach((day, di) => {
        const seen = new Map<string, number>();
        for (const slot of [1, 3]) {
          for (const x of itemsOf(day[slot])) {
            const k = kind(x.name);
            if (k !== 'side' && k !== 'salad') continue;
            count.set(x.name, (count.get(x.name) ?? 0) + 1);
            seen.set(x.name, (seen.get(x.name) ?? 0) + 1);
          }
        }
        for (const [n, c] of seen) expect(c, `${diet} day ${di + 1}: ${n} at lunch and dinner`).toBe(1);
      });
      for (const [n, c] of count) expect(c, `${diet}: ${n} in ${c} lunches and dinners`).toBeLessThanOrEqual(8);
      expect(count.size, `${diet} distinct sides and salads`).toBeGreaterThanOrEqual(8);
    }
  });

  it('has plain dal at most once a day, 10 times in 28 days and 250 g a meal', () => {
    for (const diet of ALL_DIETS) {
      let total = 0;
      INDIAN_PLANS[diet].forEach((day, di) => {
        const dals = day.flatMap(itemsOf).filter((x) => PLAIN_DAL_RE.test(x.name));
        expect(dals.length, `${diet} day ${di + 1}`).toBeLessThanOrEqual(1);
        for (const x of dals) expect(x.g, `${diet} day ${di + 1} ${x.name}`).toBeLessThanOrEqual(250);
        total += dals.length;
      });
      expect(total, `${diet} plain dal meals`).toBeLessThanOrEqual(10);
    }
  });

  it('has toned milk once a day at most', () => {
    for (const diet of ALL_DIETS) {
      INDIAN_PLANS[diet].forEach((day, di) => {
        expect(day.flatMap(itemsOf).filter((x) => x.name === MILK).length, `${diet} day ${di + 1}`).toBeLessThanOrEqual(1);
      });
    }
  });

  it('serves one recognisable plate at lunch and dinner: one main, one carb, one vegetable side and a salad at most', () => {
    for (const diet of ALL_DIETS) {
      for (const { di, slot, meal } of mains(diet)) {
        const its = itemsOf(meal);
        const kinds = its.map((x) => kind(x.name));
        const where = `${diet} day ${di + 1} ${slot === 1 ? 'lunch' : 'dinner'}: ${meal.name}`;
        // A khichdi, or a pulao cooked with chana, is the main and the carb in one dish, so it stands alone.
        const khichdi = its.some((x) => /khichri|khichdi|(?:channa|chana|chickpeas|dal).*pulao/i.test(x.name));
        expect(kinds.filter((k) => k === 'main').length + (khichdi ? 1 : 0), `${where} needs one main`).toBe(1);
        expect(kinds.filter((k) => k === 'carb').length, `${where} carbs`).toBeLessThanOrEqual(1);
        expect(kinds.filter((k) => k === 'side').length, `${where} vegetable sides`).toBeLessThanOrEqual(1);
        expect(kinds.filter((k) => k === 'salad').length, `${where} salads`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has no main dish more than 3 times in 28 days, in lunches and dinners', () => {
    for (const diet of ALL_DIETS) {
      const count = new Map<string, number>();
      for (const { meal } of mains(diet)) {
        for (const x of itemsOf(meal)) {
          if (kind(x.name) !== 'main') continue;
          // Plain tofu, paneer and soya chunks are one food cooked many ways (tofu bhurji, tofu tikka), so they count by the dish's name.
          const dish = /^(Tofu|Paneer$|Textured vegetable)/.test(x.name) ? meal.name.split(' with ')[0] : x.name;
          count.set(dish, (count.get(dish) ?? 0) + 1);
        }
      }
      for (const [n, c] of count) expect(c, `${diet}: ${n}`).toBeLessThanOrEqual(3);
      expect(count.size, `${diet} distinct mains`).toBeGreaterThanOrEqual(15);
    }
  });

  it('puts no food other than roti, rice and milk in more than a third of a diet\'s lunches and dinners', () => {
    const STAPLE = /^(Chapati|Boiled rice|Milk)/;
    for (const diet of ALL_DIETS) {
      const count = new Map<string, number>();
      for (const { meal } of mains(diet)) for (const n of new Set(itemsOf(meal).map((x) => x.name))) count.set(n, (count.get(n) ?? 0) + 1);
      for (const [n, c] of count) if (!STAPLE.test(n)) expect(c, `${diet}: ${n}`).toBeLessThanOrEqual(19);
    }
  });
});

describe('Variety: base vegetables, Jain and Indian dishes only', () => {
  // The vegetable a dish is built on, read from the food's name: a bhindi sabzi, bharwa bhindi and crispy okra all count as bhindi.
  const BASES: [string, RegExp][] = [
    ['spinach', /spinach|palak/i],
    ['peas', /\b(?:green )?peas?\b|matar/i],
    ['cauliflower', /cauliflower|phoolgobhi|aloo gobhi/i],
    ['cabbage', /cabbage|pattagobhi/i],
    ['bhindi', /okra|bhindi|lady/i],
    ['broccoli', /broccoli/i],
    ['capsicum', /sweet.*pepper|peppers, sweet|capsicum|shimla/i],
    ['brinjal', /brinjal|bhartha|baingan|eggplant/i],
    ['tomato', /tomato/i],
    ['cucumber', /cucumber|kheere/i],
    ['beans', /beans, snap|beans foogath|beans with coconut|french beans/i],
    ['lauki', /gourd, white|ghiya|lauki|calabash|bottle gourd/i],
    ['tinda', /round gourd|tinde/i],
    ['pumpkin', /pumpkin(?!.*seeds)|kaddu/i],
    ['methi', /methi|fenugreek/i],
    ['potato', /potato|aloo/i],
    ['carrot', /carrot|gajar/i],
    ['mushroom', /mushroom/i],
    ['bitter gourd', /bitter ?gourd|balsam|karela/i],
    ['drumstick', /drumstick/i],
    ['amaranth', /amaranth|chaulai/i],
    ['mustard greens', /sarson|mustard greens/i],
    ['zucchini', /zucchini|summer squash/i],
  ];
  const NOT_VEG_PEAS = /split|mature seeds/i;
  const basesOf = (meal: { items: [number | string, number][] }) => {
    const out = new Set<string>();
    for (const [id] of meal.items) {
      const n = getFood(id)!.name;
      for (const [b, re] of BASES) if (re.test(n) && !(b === 'peas' && NOT_VEG_PEAS.test(n))) out.add(b);
    }
    return out;
  };
  const NON_INDIAN = /gratin|french omelet|deviled|ala king|baked eggs|baked vegetables|egg in a pepper|kale salad|cold tomato soup|sandwich|butter fish|baked stuffed fish|stir fry|spinach soup|cheese and mushroom/i;

  it('has no base vegetable in more than 10 of the 56 lunches and dinners, or at both lunch and dinner of a day', () => {
    for (const diet of ALL_DIETS) {
      const count = new Map<string, number>();
      INDIAN_PLANS[diet].forEach((day, di) => {
        const lunch = basesOf(day[1]);
        const dinner = basesOf(day[3]);
        for (const b of lunch) expect(dinner.has(b), `${diet} day ${di + 1}: ${b} at lunch (${day[1].name}) and dinner (${day[3].name})`).toBe(false);
        for (const b of [...lunch, ...dinner]) count.set(b, (count.get(b) ?? 0) + 1);
      });
      for (const [b, c] of count) expect(c, `${diet}: ${b} in ${c} lunches and dinners`).toBeLessThanOrEqual(10);
    }
  });

  it('leaves cauliflower and cabbage out of the Jain plan, and has no dish from outside India in any diet', () => {
    for (const day of INDIAN_PLANS.jain) {
      for (const m of day) {
        const b = basesOf(m);
        expect(b.has('cauliflower') || b.has('cabbage'), `jain: ${m.name}`).toBe(false);
      }
    }
    for (const diet of ALL_DIETS) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const m of day) {
          for (const [id] of m.items) expect(NON_INDIAN.test(getFood(id)!.name), `${diet}: ${m.name}: ${getFood(id)!.name}`).toBe(false);
          expect(NON_INDIAN.test(m.name), `${diet}: ${m.name}`).toBe(false);
        }
      }
    }
  });

  it('tells you to grind batter on Sunday and Wednesday, or buy it ready, in a week with idli or dosa in more than 4 meals', () => {
    let weeksWithBatter = 0;
    for (const diet of ALL_DIETS) {
      for (const w of [0, 1, 2, 3]) {
        const meals = INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).flat().filter((m) => m.items.some(([id]) => /idli|dosa|uttapam/i.test(getFood(id)!.name)));
        const line = prepFor(diet, 'INR', w).find((l) => /batter/i.test(l));
        if (meals.length > 4) {
          weeksWithBatter++;
          expect(line, `${diet} week ${w + 1}: ${meals.length} idli or dosa meals`).toMatch(/Sunday and Wednesday.*ready batter/);
        } else expect(line, `${diet} week ${w + 1}`).toBeUndefined();
      }
    }
    // The rule only bites in a week that has more than 4 idli or dosa meals; none of the shipped weeks may, and the ones that do must say so.
    expect(weeksWithBatter).toBeGreaterThanOrEqual(0);
  });
});

describe('Protein: 125 g (veg, Jain), 130 g (egg) and 140 g (non-veg) on average at 2000 kcal', () => {
  const AVG: Record<Diet, number> = { veg: 125, egg: 130, nonveg: 140, jain: 125 };
  const MIN: Record<Diet, number> = { veg: 115, egg: 120, nonveg: 130, jain: 115 };
  const items = (m: { items: [number | string, number][] }) => m.items.map(([id, g]) => ({ name: getFood(id)!.name, g }));
  // Grams of protein a day has at the 2000 kcal base.
  const grams = (day: { v: (number | null)[] }[]) => {
    const kcal = day.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
    const protein = day.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
    return (protein * INDIAN_BASE_KCAL) / kcal;
  };

  it('averages at least the diet\'s protein, and no day falls under its minimum', () => {
    for (const diet of ALL_DIETS) {
      const g = INDIAN_PLANS[diet].map(grams);
      const avg = g.reduce((a, x) => a + x, 0) / g.length;
      expect(avg, `${diet} average ${avg.toFixed(1)} g`).toBeGreaterThanOrEqual(AVG[diet]);
      g.forEach((x, i) => expect(x, `${diet} day ${i + 1}: ${x.toFixed(1)} g`).toBeGreaterThanOrEqual(MIN[diet]));
    }
  });

  it('has whey as a snack in every one of the four weeks, in every diet', () => {
    for (const diet of ALL_DIETS) {
      for (let w = 0; w < 4; w++) {
        const days = INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).filter((day) => day.some((m) => items(m).some((x) => /whey/i.test(x.name)))).length;
        expect(days, `${diet} week ${w + 1} whey days`).toBeGreaterThanOrEqual(1);
        expect(days, `${diet} week ${w + 1} whey days`).toBeLessThanOrEqual(5);
      }
    }
  });

  it('serves a scoop of whey (25 to 35 g) in a different way from one day to the next', () => {
    for (const diet of ALL_DIETS) {
      const snacks = INDIAN_PLANS[diet].map((d) => d[2]).filter((m) => items(m).some((x) => /whey/i.test(x.name)));
      for (const m of snacks) {
        for (const x of items(m)) {
          if (!/whey/i.test(x.name)) continue;
          expect(x.g, m.name).toBeGreaterThanOrEqual(25);
          expect(x.g, m.name).toBeLessThanOrEqual(35);
        }
      }
      const styles = new Set(snacks.map((m) => m.name.match(/in water|shake|smoothie|lassi/)?.[0]));
      expect(styles.has(undefined), `${diet}: a whey snack with no way to serve it`).toBe(false);
      expect(styles.size, `${diet} ways to serve whey`).toBe(4);
    }
  });

  it('keeps paneer to one meal a day on at most 6 days a week, plain paneer at 80 to 120 g', () => {
    for (const diet of ALL_DIETS) {
      for (let w = 0; w < 4; w++) {
        const week = INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7);
        expect(week.filter((day) => day.some((m) => items(m).some((x) => /paneer/i.test(x.name)))).length, `${diet} week ${w + 1}`).toBeLessThanOrEqual(6);
      }
      for (const day of INDIAN_PLANS[diet]) {
        expect(day.filter((m) => items(m).some((x) => /paneer/i.test(x.name))).length, diet).toBeLessThanOrEqual(1);
        for (const m of day) {
          for (const x of items(m)) {
            if (x.name !== 'Paneer') continue;
            expect(x.g, m.name).toBeGreaterThanOrEqual(80);
            expect(x.g, m.name).toBeLessThanOrEqual(120);
          }
        }
      }
    }
  });

  it('keeps eggs to 2 meals a day, and chicken or fish mains to 150 g or more cooked', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        expect(day.filter((m) => items(m).some((x) => EGG_RE.test(x.name))).length, `${diet} day ${di + 1}`).toBeLessThanOrEqual(2);
        for (const slot of [1, 3]) {
          for (const x of items(day[slot])) {
            if (/chicken|mutton|keema|\bfish\b|tilapia|catfish|prawn|tuna/i.test(x.name)) {
              expect(x.g, `${diet} day ${di + 1}: ${day[slot].name}`).toBeGreaterThanOrEqual(150);
              expect(x.g, `${diet} day ${di + 1}: ${day[slot].name}`).toBeLessThanOrEqual(300);
            }
          }
        }
      }
    }
  });

  it('puts no vegetarian protein booster on a plate twice: one main protein, one hung curd, and hung curd of 200 g or less', () => {
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        const hung = day.flatMap(items).filter((x) => /^Yogurt, Greek/.test(x.name));
        expect(hung.length, `${diet} day ${di + 1}`).toBeLessThanOrEqual(1);
        for (const x of hung) expect(x.g).toBeLessThanOrEqual(200);
      }
    }
  });
});

describe('the 28 day rotation', () => {
  it('starts a plan week every Monday, from a fixed Monday', () => {
    expect(PLAN_EPOCH).toBe('2026-01-05');
    expect(planIndexFor('2026-01-05', 28)).toBe(0);
    expect(planIndexFor('2026-01-06', 28)).toBe(1);
    expect(planIndexFor('2026-01-11', 28)).toBe(6);
    expect(planIndexFor('2026-01-12', 28)).toBe(7);
    expect(planIndexFor('2026-01-19', 28)).toBe(14);
    expect(planIndexFor('2026-01-26', 28)).toBe(21);
  });
  it('wraps after 28 days and also counts back from before the start', () => {
    expect(planIndexFor('2026-02-02', 28)).toBe(0);
    expect(planIndexFor('2026-02-09', 28)).toBe(7);
    expect(planIndexFor('2026-01-04', 28)).toBe(27);
    expect(planIndexFor('2025-12-29', 28)).toBe(21);
    expect(planIndexFor('2027-01-04', 28)).toBe(planIndexFor('2026-01-05', 28) + ((364 + 0) % 28));
    // A Monday is always the first day of a plan week, so the weekday and the index agree.
    for (let i = 0; i < 400; i++) {
      const d = new Date(Date.UTC(2025, 5, 1 + i)).toISOString().slice(0, 10);
      expect(planIndexFor(d, 28) % 7, d).toBe(planDayFor(d));
    }
  });
  it('is the same in every time zone, because it counts the date and not the clock', () => {
    const was = process.env.TZ;
    try {
      const seen: number[][] = [];
      for (const tz of ['Australia/Adelaide', 'Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        process.env.TZ = tz;
        seen.push(['2026-03-29', '2026-10-04', '2026-12-13', '2027-03-15'].map((d) => planIndexFor(d, 28)));
      }
      for (const row of seen) expect(row).toEqual(seen[0]);
    } finally {
      if (was === undefined) delete process.env.TZ;
      else process.env.TZ = was;
    }
  });
  it('uses the length of the plan: the Adelaide week stays 7 days', () => {
    expect(planIndexFor('2026-01-12', 7)).toBe(0);
    expect(planIndexFor('2026-01-14', 7)).toBe(2);
    expect(planIndexFor('2026-01-14', 14)).toBe(9);
  });
  it('leaves planDayFor as the weekday, Monday first', () => {
    expect(planDayFor('2026-12-14')).toBe(0);
    expect(planDayFor('2026-12-20')).toBe(6);
    expect(planDayFor('2026-12-21')).toBe(0);
  });
  it('picks the meal from the rotation, and the plan week from the date', () => {
    const s = migrate(null);
    s.profile = { sex: 'm', age: 30, heightCm: 175, startKg: 85, goalKg: 75, activity: 1.375, pace: 0.5, diet: 'veg' };
    s.targets = { kcal: 2000, protein: 140, carbs: 160, fat: 45, fibre: 30 };
    setState(s);
    expect(activePlan(s)).toHaveLength(28);
    const monday = '2026-01-12'; // second plan week
    expect(planWeekFor(monday)).toBe(1);
    expect(planMeal(monday, 0, s).name).toBe(INDIAN_PLANS.veg[7][0].name);
    expect(planMeal('2026-02-09', 0, s).name).toBe(INDIAN_PLANS.veg[7][0].name);
    expect(planMeal('2026-02-02', 0, s).name).toBe(INDIAN_PLANS.veg[0][0].name);
    expect(planMeal('2026-02-01', 3, s).name).toBe(INDIAN_PLANS.veg[27][3].name);
    // The meal logged from a later week keeps its own items and numbers.
    const e = logPlanMeal('2026-01-26', 'l', 22, 1);
    expect(e.plan).toBe('22-1');
    expect(e.name).toBe(scaledPlanDay(22, s)[1].name);
    expect(e.items?.length).toBeGreaterThan(0);
  });
  it('shows the next plan week on a Sunday, because prep is for the week ahead', () => {
    expect(prepWeekFor('2026-01-05')).toBe(0);
    expect(prepWeekFor('2026-01-10')).toBe(0);
    expect(prepWeekFor('2026-01-11')).toBe(1);
    expect(prepWeekFor('2026-01-12')).toBe(1);
    expect(prepWeekFor('2026-02-01')).toBe(0); // the Sunday before week 1 comes round again
    expect(prepWeekFor('2026-01-25')).toBe(3);
  });
  it('writes a different prep list for every plan week, in every diet', () => {
    for (const diet of ALL_DIETS) {
      const lists = [0, 1, 2, 3].map((w) => prepFor(diet, 'INR', w));
      expect(new Set(lists.map((l) => l.join('|'))).size, diet).toBe(4);
      for (const l of lists) {
        expect(l.length).toBeGreaterThanOrEqual(4);
        expect(l.length).toBeLessThanOrEqual(5);
      }
      // A week number past the last one wraps round.
      expect(prepFor(diet, 'INR', 4)).toEqual(lists[0]);
      expect(prepFor(diet, 'INR', 7)).toEqual(lists[3]);
    }
    expect(prepFor('veg', 'INR')).toEqual(prepFor('veg', 'INR', 0));
  });
});
