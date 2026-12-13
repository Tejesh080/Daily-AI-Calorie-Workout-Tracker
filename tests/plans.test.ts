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
import { activePlan, logPlanMeal, planDayFor, planFactor, planMeal, scaledPlanDay } from '../src/logic';
import { DIETS, I, dietOf, type Diet, type Profile } from '../src/nutrients';
import { migrate } from '../src/state';

const raw = JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'));
setDB(raw);

const ALL_DIETS: Diet[] = DIETS.map((d) => d.v);
const NONVEG_RE = /\b(chicken|mutton|lamb|beef|pork|ham|bacon|fish|tuna|salmon|tilapia|catfish|basa|prawn|shrimp|turkey|meat|seafood)\b/i;
const EGG_RE = /\b(egg|eggs|omelet|omelette|anda|ande|mayonnaise)\b/i;
const NOT_JAIN_RE = /\b(onion|garlic|potato|potatoes|carrot|carrots|radish|beetroot|ginger|yam|colocasia|turnip|shallot|mushroom|honey|brinjal|baingan|eggplant|vangi)\b/i;

describe('Indian meal plans', () => {
  it('has 7 days x 4 meals for every diet and every food exists in the database', () => {
    for (const diet of ALL_DIETS) {
      const plan = INDIAN_PLANS[diet];
      expect(plan).toHaveLength(7);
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

  it('keeps every day within 10% of the 2000 kcal base, at least 25% protein and at or under 2000 mg sodium', () => {
    const lo = INDIAN_BASE_KCAL * 0.9;
    const hi = INDIAN_BASE_KCAL * 1.1;
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        const kcal = day.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
        const protein = day.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
        const sodium = day.reduce((a, m) => a + (m.v[I.sodium] ?? 0), 0);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeGreaterThanOrEqual(lo);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeLessThanOrEqual(hi);
        expect((protein * 4) / kcal, `${diet} day ${di + 1} protein share`).toBeGreaterThanOrEqual(0.25);
        expect(sodium, `${diet} day ${di + 1} sodium`).toBeLessThanOrEqual(2000);
      }
    }
  });

  it('uses whey at most twice a week, uses real paneer, whole-milk Greek yogurt and whole milk, and tags brinjal as non-Jain', () => {
    let wholeMilkUses = 0;
    for (const diet of ALL_DIETS) {
      let wheyUses = 0;
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          for (const [id] of meal.items) {
            const f = getFood(id)!;
            if (/whey/i.test(f.name)) wheyUses++;
            if (f.name === 'Milk, whole') wholeMilkUses++;
            expect(f.name).not.toBe('Cheese, cottage, lowfat, low sodium');
            expect(f.name).not.toBe('Yogurt, Greek, nonfat milk, plain');
            expect(f.name).not.toBe('Milk, low fat (1%)');
          }
        }
      }
      expect(wheyUses, `${diet} whey uses`).toBeLessThanOrEqual(2);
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
    const base = INDIAN_PLANS.veg[0][1]; // Palak paneer, dal, roti, cucumber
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
    expect(scaled.v[I.kcal]).toBeCloseTo(expectedKcal, 0);
    expect(scaled.v[I.protein]).toBeCloseTo(expectedProt, 0);
    expect(scaled.v).toEqual(mealNutrients(scaled.items));

    // Whole eggs, egg whites and whole fruit round to integer counts and show counts in text.
    const eggBfast = scalePlanMeal(INDIAN_PLANS.nonveg[0][0], 0.8);
    expect(eggBfast.text).toMatch(/\b\d+ boiled eggs? \(\d+ g\)/);
    expect(eggBfast.text).toMatch(/\b\d+ egg whites? \(\d+ g\)/);
    expect(eggBfast.text).toMatch(/\b\d+ bananas? \(\d+ g\)/);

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

  it('keeps every scaled day within 5% of target, >= 25% protein, <= 2000 mg sodium and >= 100 g main dishes', () => {
    for (const target of [1200, 1400, 1500, 1600, 1800, 2000, 2200, 2600]) {
      for (const diet of ALL_DIETS) {
        for (const [di, day] of INDIAN_PLANS[diet].entries()) {
          const scaled = scalePlanDay(day, target, 'INR');
          const dayKcal = scaled.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
          const dayProt = scaled.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
          const dayNa = scaled.reduce((a, m) => a + (m.v[I.sodium] ?? 0), 0);
          expect(Math.abs(dayKcal - target) / target, `${diet} day ${di + 1} at ${target} kcal -> ${dayKcal}`).toBeLessThanOrEqual(0.05);
          expect((dayProt * 4) / dayKcal, `${diet} day ${di + 1} at ${target} kcal protein%`).toBeGreaterThanOrEqual(0.25);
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
    // Verify specific main dishes never drop below 100 g even at 1200 kcal.
    const jainThu1200 = scalePlanDay(INDIAN_PLANS.jain[3], 1200, 'INR');
    const palakKhichdi = jainThu1200.flatMap((m) => m.items).find(([id]) => id === 'i-BFP556')!;
    expect(palakKhichdi[1]).toBeGreaterThanOrEqual(100);
    const vegSun1200 = scalePlanDay(INDIAN_PLANS.veg[6], 1200, 'INR');
    const dalMakhani = vegSun1200.flatMap((m) => m.items).find(([id]) => id === 'i-OSR139')!;
    expect(dalMakhani[1]).toBeGreaterThanOrEqual(100);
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
    expect(prepFor('veg', 'AUD', true)).not.toEqual(prepFor('veg', 'AUD'));
    expect(prepFor('jain', 'INR').join(' ')).not.toMatch(NONVEG_RE);
    expect(prepFor('jain', 'INR').join(' ')).not.toMatch(EGG_RE);
    expect(prepFor('veg', 'INR').join(' ')).not.toMatch(NONVEG_RE);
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
    expect(audMeal.name).toBe(INDIAN_PLANS.nonveg[planDayFor('2026-11-24')][0].name);
    expect(audMeal.v[I.kcal]).toBeGreaterThan(0);

    // An INR save missing diet falls back to non-veg Indian plan and scales to targets.
    const oldInr = migrate({
      profile: oldProfile,
      targets: { kcal: 1800, protein: 150, carbs: 180, fat: 50, fibre: 30 },
      prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR' },
    });
    expect(activePlan(oldInr)).toBe(INDIAN_PLANS.nonveg);
    const inrMeal = planMeal('2026-11-24', 0, oldInr);
    expect(inrMeal.name).toBe(INDIAN_PLANS.nonveg[planDayFor('2026-11-24')][0].name);
    expect(inrMeal.v[I.kcal]).toBeGreaterThan(0);
  });
});
