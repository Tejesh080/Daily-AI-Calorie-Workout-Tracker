import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIVITY, PACES, calcTargets, proteinTarget, withProtein, microTargets, bmr, I, checkCustomTargets, kcalFloor, dietOf, expectedLoss, profileTargets, slowAtFloor, type Profile } from '../src/nutrients';
import { retarget } from '../src/checkin';
import { setDB, search, forGrams, fromOFF, tokens, getFood, defaultGrams } from '../src/foods';
import { avg7, weeklyRate, stalled, wEntries } from '../src/trend';
import { migrate } from '../src/state';
import { addDays, fmt, selectOnFocus, signedKg, dayWord, onDay } from '../src/util';

const raw = JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'));
setDB(raw);

const me: Profile = { sex: 'm', age: 30, heightCm: 178, startKg: 103.4, goalKg: 90, activity: 1.55, pace: 0.5 };

describe('targets', () => {
  it('uses Mifflin-St Jeor for resting energy', () => {
    expect(bmr(me, 103.4)).toBeCloseTo(10 * 103.4 + 6.25 * 178 - 5 * 30 + 5, 5);
  });
  it('sets a deficit, enough protein and balanced macros', () => {
    const t = calcTargets(me, true);
    expect(t.tdee - t.kcal).toBeGreaterThanOrEqual(540);
    expect(t.tdee - t.kcal).toBeLessThanOrEqual(560);
    expect(t.protein).toBe(144); // 1.6 g for each kg of the goal
    expect(t.protein * 4 + t.carbs * 4 + t.fat * 9).toBeGreaterThan(t.kcal - 20);
    expect(t.protein * 4 + t.carbs * 4 + t.fat * 9).toBeLessThan(t.kcal + 20);
  });
  it('asks for protein that ordinary food can give: 1.6 g for each kg of the goal with workouts, 1.2 g without', () => {
    // It was 2 g for everyone, 43% of the calories of a woman on 1,200, and every day read "not enough".
    const her: Profile = { sex: 'f', age: 35, heightCm: 158, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5 };
    expect([proteinTarget(her, 1500, true), proteinTarget(her, 1500, false)]).toEqual([99, 74]);
    // Never more than 30% of the calories, and never less than ICMR-NIN's daily need.
    expect(proteinTarget({ ...her, goalKg: 70 }, 1200, true)).toBe(90);
    expect(proteinTarget({ ...her, goalKg: 32, startKg: 40 }, 1200, false)).toBe(46);
    for (const kg of [45, 60, 80, 100, 140]) for (const kcal of [1200, 1500, 2000, 2600]) for (const train of [true, false]) {
      const g = proteinTarget({ sex: 'm', startKg: kg + 5, goalKg: kg }, kcal, train);
      expect((g * 4) / kcal, `${kg} kg, ${kcal}`).toBeLessThanOrEqual(0.302);
      expect(g / kg, `${kg} kg, ${kcal}`).toBeLessThanOrEqual(train ? 1.61 : 1.21);
    }
    // The same calories with other protein: carbs make up for it.
    const T = calcTargets(me, true), less = withProtein(T, 108);
    expect([less.kcal, less.fat, less.protein, less.carbs]).toEqual([T.kcal, T.fat, 108, T.carbs + 36]);
  });
  it('never goes below a safe floor', () => {
    const t = calcTargets({ ...me, sex: 'f', heightCm: 150, startKg: 55, goalKg: 50, age: 60, activity: 1.2, pace: 1 }, true);
    expect(t.kcal).toBe(1200);
  });
  it('works out the weekly loss the targets really give, which the floor can cut short', () => {
    // A smaller woman with a desk job burns about 1,373 kcal, so the 1,200 floor leaves a deficit of about 173.
    const her: Profile = { sex: 'f', age: 45, heightCm: 152, startKg: 58, goalKg: 52, activity: 1.2, pace: 0.5 };
    expect(calcTargets(her, true).kcal).toBe(1200);
    expect(expectedLoss(her, 1200)).toBeCloseTo(0.16, 2);
    expect(slowAtFloor(her, 1200)).toBe(0.15);
    // Away from the floor the targets give the pace asked for.
    expect(Math.abs(expectedLoss(me, calcTargets(me, true).kcal) - me.pace)).toBeLessThan(0.01);
    expect(slowAtFloor(me, calcTargets(me, true).kcal)).toBeNull();
    // Eating more than the body burns loses nothing, never a negative amount.
    expect(expectedLoss(her, 2000)).toBe(0);
  });
  it('says when the floor leaves almost no deficit, and keeps the pace when the floor costs little', () => {
    // Burns about 1,232 kcal: 1,200 is a deficit of about 32 a day.
    const small: Profile = { sex: 'f', age: 60, heightCm: 150, startKg: 55, goalKg: 50, activity: 1.2, pace: 0.5 };
    expect(calcTargets(small, true).kcal).toBe(1200);
    expect(expectedLoss(small, 1200)).toBeGreaterThan(0);
    expect(expectedLoss(small, 1200)).toBeLessThan(0.05);
    expect(slowAtFloor(small, 1200)).toBe(0);
    // The floor for men is 1,500.
    const man: Profile = { sex: 'm', age: 60, heightCm: 160, startKg: 55, goalKg: 50, activity: 1.2, pace: 0.5 };
    expect(calcTargets(man, true).kcal).toBe(1500);
    expect(slowAtFloor(man, 1500)).toBe(0);
    // At 0.25 kg a week the floor costs this woman only about 30 kcal a day, so the pace still stands.
    const near: Profile = { sex: 'f', age: 30, heightCm: 155, startKg: 55, goalKg: 50, activity: 1.2, pace: 0.25 };
    expect(calcTargets(near, true).kcal).toBe(1200);
    expect(expectedLoss(near, 1200)).toBeGreaterThan(near.pace - 0.05);
    expect(slowAtFloor(near, 1200)).toBeNull();
  });
  it('custom targets respect the calorie floor', () => {
    const ok = { kcal: 1500, protein: 150, carbs: 120, fat: 50, fibre: 30 };
    expect(checkCustomTargets({ ...ok, kcal: 1000 }, 'm')).toBe('For safety, your target can’t go below 1,500 calories a day');
    expect(checkCustomTargets(ok, 'm')).toBeNull();
    expect(checkCustomTargets({ ...ok, kcal: 1100 }, 'f')).toContain('1,200');
    expect(checkCustomTargets({ ...ok, kcal: 1200, protein: 120, carbs: 100 }, 'f')).toBeNull();
    expect(checkCustomTargets({ ...ok, protein: null }, 'm')).not.toBeNull();
    expect(kcalFloor('m')).toBe(1500);
    expect(kcalFloor('f')).toBe(1200);
  });
  // Someone of 260 kg could not save the numbers the app had worked out for them (the review of 23 December 2026).
  it('custom targets can be every target the app works out itself, up to 300 kg', () => {
    const refused = new Set<string>();
    for (const sex of ['m', 'f'] as const)
      for (const age of [18, 45, 100])
        for (const heightCm of [120, 160, 190, 230])
          for (const startKg of [30.1, 60, 120, 200, 260, 300])
            for (const goalKg of [30, 55, 110, 210, 299.9])
              for (const { v: activity } of ACTIVITY)
                for (const pace of PACES) {
                  if (goalKg >= startKg || goalKg / (heightCm / 100) ** 2 < 18.5) continue; // the profile form takes neither
                  const no = checkCustomTargets(calcTargets({ sex, age, heightCm, startKg, goalKg, activity, pace }, true), sex);
                  if (no) refused.add(no);
                }
    expect([...refused]).toEqual([]);
    // A slip is still caught.
    const ok = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
    expect(checkCustomTargets({ ...ok, kcal: 20000 }, 'm')).toBe('Calories must be between 1,500 and 8,000');
    expect(checkCustomTargets({ ...ok, protein: 1500 }, 'm')).toBe('Protein must be between 30 and 600');
  });
  it('uses ICMR-NIN 2020 values for Indian adults', () => {
    const t = (p: Pick<Profile, 'sex' | 'age'>, k: string) => microTargets(p, { kcal: 2000, fibre: 30 }).find((m) => m.key === k)!.v;
    const man = { sex: 'm' as const, age: 30 }, woman = { sex: 'f' as const, age: 30 };
    expect(t(man, 'iron')).toBe(19);
    expect(t(man, 'zinc')).toBe(17);
    expect(t(man, 'calcium')).toBe(1000);
    expect(t(man, 'vitD')).toBe(15);
    expect(t(man, 'folate')).toBe(300);
    expect(t(man, 'vitB12')).toBe(2.2);
    expect(t(woman, 'iron')).toBe(29);
    expect(t(woman, 'vitC')).toBe(65);
    expect(t(woman, 'magnesium')).toBe(370);
    expect(t({ sex: 'f', age: 55 }, 'calcium')).toBe(1200);
    expect(t({ sex: 'f', age: 55 }, 'phosphorus')).toBe(1200);
  });
  it('gives sex- and age-specific micronutrient targets', () => {
    expect(microTargets({ sex: 'm', age: 30 }, { kcal: 2000, fibre: 30 }).find((m) => m.key === 'sodium')!.kind).toBe('max');
  });
});

describe('saving the profile', () => {
  const calc = () => {
    const { kcal, protein, carbs, fat, fibre } = calcTargets(me, true);
    return { kcal, protein, carbs, fat, fibre };
  };
  it('keeps targets the person typed in, such as a dietitian\'s', () => {
    const own = { kcal: 2000, protein: 150, carbs: 200, fat: 60, fibre: 30, custom: true };
    expect(profileTargets(own, me, true)).toEqual({ kcal: 2000, protein: 150, carbs: 200, fat: 60, fibre: 30, custom: true });
  });
  it('keeps a change made at the weekly check-in', () => {
    const fromCheckIn = retarget(calc(), 2100);
    expect(profileTargets(fromCheckIn, { ...me, startKg: 99 }, true)).toEqual(fromCheckIn);
    expect(profileTargets(fromCheckIn, me, true).kcal).toBe(2100);
  });
  it('never keeps your own calories under the floor for the sex now in the profile', () => {
    const woman = { ...me, sex: 'f' as const };
    const own = { kcal: 1300, protein: 120, carbs: 110, fat: 40, fibre: 25, custom: true };
    expect(profileTargets(own, woman, true)).toEqual(own);
    const t = profileTargets(own, me, true);
    expect(t.kcal).toBeGreaterThanOrEqual(kcalFloor('m'));
    expect(t.custom).toBeUndefined();
  });
  it('recalculates calculated targets from the profile, without the energy workings', () => {
    const t = profileTargets({ kcal: 2000, protein: 150, carbs: 200, fat: 60, fibre: 30 }, me, true);
    expect(t.kcal).toBe(calcTargets(me, true).kcal);
    expect(t).toEqual(calc());
    expect(t).not.toHaveProperty('bmr');
    expect(t).not.toHaveProperty('tdee');
    expect(t.custom).toBeUndefined();
  });
});

describe('food database', () => {
  it('loads more than 13,000 foods including Indian dishes', () => {
    expect(raw.f.length).toBeGreaterThan(13000);
    expect(raw.f.filter((f: unknown[]) => f[2] === 'i').length).toBeGreaterThan(800);
  });
  it('maps Australian and Indian words to USDA terms', () => {
    // Each query word becomes its alternatives: the word itself plus its synonyms.
    expect(tokens('Greek yoghurt')).toEqual([['greek'], ['yoghurt', 'yogurt']]);
    expect(tokens('chapati')).toEqual([['chapati', 'roti']]);
    expect(tokens('beef mince')).toEqual([['beef'], ['mince', 'ground']]);
    expect(tokens('eggs')).toEqual([['egg']]);
    expect(tokens('potatoes berries')).toEqual([['potato'], ['berr']]);
  });
  it('ranks sensible first results', () => {
    expect(search('roti')[0].name).toBe('Chapati/Roti');
    expect(search('dal')[0].name).toBe('Dal');
    expect(search('banana')[0].name).toMatch(/^Banana/);
    expect(search('rice')[0].name).toMatch(/^Rice, (white|brown), cooked/);
    expect(search('eggs')[0].name).toMatch(/^Egg, whole/);
    expect(search('tuna')[0].name).toBe('Fish, tuna, canned');
    expect(search('greek yoghurt')[0].name).toMatch(/^Yogurt, Greek, .*plain/);
    expect(['r', 'i']).toContain(search('rajma')[0].src);
    expect(search('chicken breast').slice(0, 5).some((f) => /chicken breast/i.test(f.name))).toBe(true);
  });
  it('finds Indian foods by their everyday names', () => {
    const top = (q: string, n = 10) => search(q).slice(0, n).map((f) => f.name);
    expect(top('dahi').some((n) => /dahi/i.test(n))).toBe(true);
    expect(top('dahi', 15).some((n) => /^Yogurt/.test(n))).toBe(true);
    expect(top('moong').some((n) => /mung|moong/i.test(n))).toBe(true);
    expect(search('toor dal').length).toBeGreaterThan(0);
    expect(search('chole').length).toBeGreaterThan(0);
    expect(search('idli')[0].name).toBe('Idli');
    expect(search('idli')[0].portions[0][0]).toBe('1 idli');
  });
  it('tags Indian dishes as veg, egg or non-veg, and Jain', () => {
    const byName = (n: string) => search(n, [], [], 80).find((f) => f.name === n)!;
    expect(byName('Chicken sandwich').diet).toBe('n');
    expect(byName('Egg sandwich (Ande ka sandwich)').diet).toBe('e');
    expect(byName('Plain dosa').diet).toBe('v');
    expect(byName('Plain dosa').jain).toBe(true);
    expect(byName('Potato parantha/paratha (Aloo ka parantha/paratha)').jain).toBe(false);
  });
  it('defaults to 100 g when a food has no serving size', () => {
    const noServing = raw.f.find((f: unknown[]) => f[2] === 's' && f[1] === 'Tempeh, cooked' && (f[4] as unknown[]).length === 0);
    expect(noServing).toBeTruthy();
    expect(defaultGrams(getFood(noServing[0])!)).toBe(100);
  });
  it('puts the user\'s own foods first', () => {
    const mine = { id: 'u-1', name: 'Amul paneer', src: 'u' as const, v: raw.f[0][3], portions: [] };
    expect(search('paneer', [mine])[0].id).toBe('u-1');
  });
  it('scales per-100 g values to any amount', () => {
    const f = search('roti')[0];
    const v = forGrams(f, 40);
    expect(v[I.kcal]).toBeCloseTo((f.v[I.kcal]! * 40) / 100, 0);
    expect(getFood(f.id)).toBe(f);
  });
  it('maps Open Food Facts units (g per 100 g) to the app units', () => {
    const f = fromOFF('123456', { product_name: 'Test', serving_quantity: 30, nutriments: { 'energy-kcal_100g': 400, proteins_100g: 10, sodium_100g: 0.5, 'vitamin-c_100g': 0.01, 'vitamin-d_100g': 0.000005 } })!;
    expect(f.v[I.kcal]).toBe(400);
    expect(f.v[I.sodium]).toBe(500);
    expect(f.v[I.vitC]).toBe(10);
    expect(f.v[I.vitD]).toBe(5);
    expect(f.portions[0][1]).toBe(30);
    expect(fromOFF('1', { nutriments: {} })).toBeNull();
  });
});

describe('Indian food data (November 2026 audit)', () => {
  const first = (q: string) => search(q)[0];
  const kcalOf = (f: { v: (number | null)[]; portions: [string, number][] }) => ((f.v[I.kcal] ?? 0) * (f.portions[0]?.[1] ?? 100)) / 100;
  it('has real paneer: about 305 kcal, 19 g protein and 2 g carbs per 100 g', () => {
    const p = first('paneer');
    expect(p.name).toBe('Paneer');
    expect(p.v[I.kcal]).toBeCloseTo(305, -1);
    expect(p.v[I.protein]).toBeGreaterThan(17);
    expect(p.v[I.carbs]).toBeLessThan(5);
  });
  it('finds the plain food first for everyday Indian searches', () => {
    expect(first('curd').name).toMatch(/^Yogurt, whole milk, plain/);
    expect(first('salad').name).toMatch(/^Salad, kachumber/);
    expect(first('brown bread').name).toBe('Bread, whole wheat');
    expect(first('chai').name).toMatch(/^Chai/);
    expect(first('maggi').name).toMatch(/^Instant noodles/);
    expect(first('moong dal').name).toMatch(/^Moong dal/);
  });
  it('has the everyday foods people searched for and did not find', () => {
    for (const q of ['gulab jamun', 'jalebi', 'jeera rice', 'pongal', 'chicken tikka', 'paneer bhurji', 'poori', 'medu vada', 'bhatura', 'kachori', 'dal tadka'])
      expect(search(q).length, q).toBeGreaterThan(0);
  });
  it('offers a sensible first portion for everyday foods', () => {
    const odd = /linear inch|cubic inch|surface inch|school container|snack-size|in shell|^1 nut$/i;
    for (const q of ['banana', 'milk', 'mango', 'brown bread', 'peanuts', 'almonds', 'tea', 'guava', 'curd', 'rice', 'roti', 'egg'])
      expect(first(q).portions[0]?.[0] ?? '100 g', q).not.toMatch(odd);
    expect(kcalOf(first('tea'))).toBeLessThan(120); // a cup of chai, not a 360 ml US "small"
  });
  it('never offers a whole batch as one serving', () => {
    const tandoori = search('tandoori chicken').find((f) => f.name === 'Tandoori chicken')!;
    expect(kcalOf(tandoori)).toBeLessThan(600);
    const jamun = search('gulab jamun')[0];
    expect(kcalOf(jamun)).toBeLessThan(250);
  });
  it('counts only the oil a deep-fried dish absorbs', () => {
    for (const q of ['poori', 'samosa', 'medu vada', 'gulab jamun']) {
      const f = search(q).find((x) => x.src === 'i');
      if (f) expect(f.v[I.fat]!, f.name).toBeLessThan(30);
    }
  });
  it('gives plant dishes from the Indian databank no vitamin D', () => {
    expect(first('roti').v[I.vitD] ?? 0).toBe(0);
    const rajma = search('rajma curry').find((f) => /Rajmah curry/.test(f.name))!;
    expect(rajma.v[I.vitD] ?? 0).toBe(0);
  });
});

describe('weight trend', () => {
  const start = '2026-10-01';
  const es = wEntries(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(start, i), 100 - i * (0.5 / 7)])));
  it('averages the last 7 days', () => {
    expect(avg7(es, addDays(start, 6))).toBeCloseTo(100 - 3 * (0.5 / 7), 5);
  });
  it('measures the weekly rate', () => {
    expect(weeklyRate(es)).toBeCloseTo(-0.5, 5);
  });
  it('flags a 3 week stall but not steady loss', () => {
    expect(stalled(es)).toBeNull();
    const flat = wEntries(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(start, i), 95 + (i % 2) * 0.3])));
    expect(stalled(flat)).not.toBeNull();
  });
  it('does not call exactly 0.2 kg lost a stall, whatever the weight was', () => {
    const lost = (from: number, by: number) => stalled([[addDays(start, 0), from], [addDays(start, 21), +(from - by).toFixed(2)]]);
    const called = Array.from({ length: 1000 }, (_, i) => +(50 + i * 0.1).toFixed(1)).filter((kg) => lost(kg, 0.2));
    expect(called).toEqual([]);
    expect(lost(80, 0.1)).not.toBeNull();
  });
});

describe('state', () => {
  it('fills in missing keys from old saves', () => {
    const s = migrate({ weights: { '2026-11-01': 100 } });
    expect(s.weights['2026-11-01']).toBe(100);
    expect(s.prefs.gymDays).toEqual([0, 1, 3, 4]);
    expect(s.shop.items).toEqual([]);
  });
  it('keeps an existing shopping list and profile unchanged', () => {
    const items = [{ id: 'x', name: 'Eggs', qty: '12', store: 'ALDI', product: '', pack: 5, use: 1 }];
    const s = migrate({ profile: { ...me }, shop: { items, have: {}, trim: false, checked: '2026-11-01' } });
    expect(s.shop.items).toEqual(items); // no screen shows it any more, and nobody's list is thrown away
    expect(s.profile!.diet).toBeUndefined();
    expect(dietOf(s.profile!)).toBe('nonveg');
  });
});

describe('formatting', () => {
  it('groups digits as in India', () => {
    expect(fmt(1234567)).toBe('12,34,567');
  });
});

describe('signed weight changes', () => {
  it('shows a sign for real changes', () => {
    expect(signedKg(-2.46)).toBe('−2.5');
    expect(signedKg(1)).toBe('+1.0');
    expect(signedKg(-0.123, 2)).toBe('−0.12');
  });
  it('never shows minus zero or plus zero', () => {
    expect(signedKg(0)).toBe('0.0');
    expect(signedKg(-0.04)).toBe('0.0');
    expect(signedKg(0.004, 2)).toBe('0.00');
  });
});

describe('number boxes select what is in them when tapped', () => {
  it('selects a number box with a value, so the first key typed replaces it', () => {
    expect(selectOnFocus({ type: 'number', value: '84.5' })).toBe(true);
    expect(selectOnFocus({ type: 'number', value: '0' })).toBe(true);
  });
  it('selects a text box with a number keyboard (steps, water goal, AI grams)', () => {
    expect(selectOnFocus({ type: 'text', inputMode: 'numeric', value: '7500' })).toBe(true);
    expect(selectOnFocus({ type: 'text', inputMode: 'decimal', value: '150' })).toBe(true);
  });
  it('leaves empty, text, read-only and disabled boxes alone', () => {
    expect(selectOnFocus({ type: 'number', value: '' })).toBe(false);
    expect(selectOnFocus({ type: 'text', value: '84.5' })).toBe(false);
    expect(selectOnFocus({ type: 'search', inputMode: 'search', value: 'dal' })).toBe(false);
    expect(selectOnFocus({ type: 'date', value: '2026-12-10' })).toBe(false);
    expect(selectOnFocus({ type: 'number', value: '84.5', readOnly: true })).toBe(false);
    expect(selectOnFocus({ type: 'number', value: '84.5', disabled: true })).toBe(false);
  });
});

describe('activity choices', () => {
  it('fit on one line of a 360 px phone, each a button of its own', () => {
    for (const a of ACTIVITY) expect(a.label.length, a.label).toBeLessThanOrEqual(32);
  });
});

describe('portion chip label', () => {
  it('drops grams the chip already shows beside the label', async () => {
    const { chipLabel } = await import('../src/foods');
    expect(chipLabel('1 bowl (150 g)', 150)).toBe('1 bowl');
    expect(chipLabel('1 serving (50 g)', 50)).toBe('1 serving');
    expect(chipLabel('1 cup', 240)).toBe('1 cup');
    // Volumes and other notes stay: they say something the grams do not.
    expect(chipLabel('1 glass (250 ml)', 258)).toBe('1 glass (250 ml)');
    expect(chipLabel('1 piece (yield after cooking)', 85)).toBe('1 piece (yield after cooking)');
    expect(chipLabel('1 slice (30 g)', 28)).toBe('1 slice (30 g)');
  });
});

describe('day and time labels', () => {
  it('names today and yesterday, and dates anything older', async () => {
    const { dayLabel } = await import('../src/util');
    expect(dayLabel('2026-11-26', '2026-11-26')).toBe('Today');
    expect(dayLabel('2026-11-25', '2026-11-26')).toBe('Yesterday');
    expect(dayLabel('2026-11-27', '2026-11-26')).toBe('Tomorrow'); // a day of the meal plan
    expect([dayWord('2026-11-27', '2026-11-26'), onDay('2026-11-27', '2026-11-26')]).toEqual(['tomorrow', 'tomorrow']);
    // The day and its month never part at the end of a line: at 320 px it read "Goal around 9", then "Apr 2027".
    expect(dayLabel('2026-11-24', '2026-11-26')).toBe('Tue 24\u00a0Nov');
    expect(dayLabel('2025-12-31', '2026-11-26')).toBe('Wed 31\u00a0Dec 2025');
  });
  it('gives a date its year where the next such day could be meant, and leaves it short otherwise', async () => {
    const { niceBack } = await import('../src/util');
    expect(niceBack('2026-01-03', '2027-01-01')).toBe('3\u00a0Jan 2026'); // “lighter since 3 Jan”, read on 1 January
    expect(niceBack('2025-12-24', '2026-12-21')).toBe('24\u00a0Dec 2025');
    expect(niceBack('2026-10-03', '2027-01-01')).toBe('3\u00a0Oct');
    expect(niceBack('2026-01-03', '2026-12-31')).toBe('3\u00a0Jan');
  });
  it('shows clock times the 12-hour way', async () => {
    const { timeLabel, clock12 } = await import('../src/util');
    expect(timeLabel('09:49')).toBe('9:49 am');
    expect(timeLabel('00:05')).toBe('12:05 am');
    expect(timeLabel('12:00')).toBe('12:00 pm');
    expect(timeLabel('23:30')).toBe('11:30 pm');
    expect(timeLabel('')).toBe('');
    expect(clock12(new Date(2026, 10, 26, 14, 7).getTime())).toBe('2:07 pm');
  });
});

describe('Settings wiring for targets and diet', () => {
  // The views have no DOM tests, so these read the handlers: a later edit that drops the fix fails here.
  const src = readFileSync('src/views/settings.ts', 'utf8');
  const body = (name: string) => {
    const i = src.indexOf(`  ${name}(`);
    expect(i, name).toBeGreaterThan(-1);
    return src.slice(i, src.indexOf('\n  },', i));
  };
  it('saves the profile through profileTargets, so your own or check-in targets stay', () => {
    expect(body('profile')).toContain('profileTargets(');
    expect(body('profile')).not.toContain('calcTargets(');
  });
  it('promises the weekly loss the calorie floor really gives, not the pace asked for', () => {
    const i = src.indexOf('function targetNote(');
    const preview = src.slice(i, src.indexOf('\n}\n', i));
    expect(preview).toContain('slowAtFloor(p, t.kcal)');
    expect(preview).toContain('is the lowest Cals and Reps suggests, so expect about');
    expect(preview).toContain('your weight may barely move');
  });
  it('saves a diet tap at once and leaves the targets alone', () => {
    expect(body('pdiet')).toMatch(/S\.profile\.diet = d\.v;\s*save\(\);/);
    expect(body('pdiet')).not.toContain('S.targets');
  });
});

describe('selecting a number box on focus, in the page', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  it('selects through one delegated focusin listener, after the tap places the caret', () => {
    expect(main).toMatch(/document\.addEventListener\('focusin'[\s\S]*selectOnFocus\(el\)[\s\S]*setTimeout\(\(\) => document\.activeElement === el && el\.select\(\), 0\)/);
  });
  it('leaves a box alone when focus only comes back to it with the app', () => {
    expect(main).toMatch(/addEventListener\('blur', \(e\) => \{\s*if \(e\.target === window\) refocus = document\.activeElement;/);
    expect(main).toMatch(/back = el === refocus;[\s\S]*if \(back \|\|/);
  });
});
