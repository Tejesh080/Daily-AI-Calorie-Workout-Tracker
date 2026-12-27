import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { I, NKEYS, macroIssue, val, type NKey } from '../src/nutrients';
import { defaultState } from '../src/state';
import { amountSaid, forGrams, fromOFF, search, setDB, stepAmount, type Food } from '../src/foods';
import { buildRecipe, recipeIssue, recipeServing } from '../src/recipe';
import { mealFromEntries } from './savedmeal';
import { aiRow, rowFood, rowVec, type AiItem } from '../src/ai';
import { fmt } from '../src/util';

// Amounts and numbers of food, found on 22 December 2026: 1,124 calories were logged as 1,120, ghee for four came out
// as 3 g each instead of 2.5, two and a half servings became three, and any amount at all was taken.
const page = standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
await import('../src/views/recipe');
const { openEntry } = await import('../src/views/edit');
const { logFood } = await import('../src/logic');
setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));

const T = '2026-12-21';
const at = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? null);
const own = (kcal: number, o: Partial<Food> = {}): Food => ({ id: 'u-x', name: 'Biryani', src: 'u', v: at({ kcal, protein: 8.7, carbs: 23.6, fat: 8.2, sodium: 411.3 }), portions: [], ...o });
const submit = (name: string, v: Record<string, string>) => {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
  return app.FORMS[name]({} as HTMLFormElement);
};
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 10, 0), toFake: ['Date'] });
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});

describe('big numbers', () => {
  it('are logged as they read, whichever way the food came', () => {
    expect(forGrams(own(204.4), 550)[I.kcal]).toBe(1124.2);
    expect(logFood(T, 'l', own(411.3), 300).v[I.sodium]).toBe(1233.9);
    const it0: AiItem = { name: 'Chicken biryani', search: 'biryani', portion: '1 pack', grams: 550, kcal: 1124, protein: 48, carbs: 130, fat: 45, from: 'label', per100: { kcal: 204.4, protein: 8.7, carbs: 23.6, fat: 8.2, satfat: null, sugar: null, fibre: null, sodium: null }, confidence: 'high' };
    const r = aiRow(it0);
    expect(fmt(logFood(T, 'l', rowFood(r, 'ai-1'), r.g, r.name).v[I.kcal]!)).toBe(fmt(rowVec(r)[I.kcal]!));
    expect(val(fromOFF('123456', { product_name: 'Salt mix', nutriments: { 'energy-kcal_100g': 1255, proteins_100g: 1, sodium_100g: 12.345 } })!.v, 'sodium')).toBe(12345);
    const meal = mealFromEntries('u-2', 'Lunch', [{ name: 'Biryani', fid: 1, g: 450, v: at({ kcal: 742 }) }, { name: 'Kebab', fid: 2, g: 330, v: at({ kcal: 492 }) }])!;
    expect(Math.round(recipeServing(meal)[I.kcal]!)).toBe(1234);
  });
  it('are kept from a food label as typed', () => {
    food.openLog('l', T);
    act('fmode', 'custom');
    submit('customfood', { name: 'Ghee', kcal: '897', protein: '0', sodium: '1255' });
    expect(app.S.myFoods[0].v[I.sodium]).toBe(1255);
  });
});

describe('small servings', () => {
  const ghee = () => search('ghee')[0];
  it.each([['Tadka', 10, 4, 2.5], ['Chai masala', 6, 12, 0.5], ['Garam masala', 20, 50, 0.4], ['Pickle', 50, 20, 2.5], ['Rice', 1000, 3, 333], ['A pinch', 1, 50, 0.1]])('%s: %i g in %i servings', (name, g, n, one) => {
    const r = buildRecipe('u-1', name, [{ f: ghee(), g }], n, null);
    expect(r.portions).toEqual([['1 serving', one]]);
  });
  it('are shown to a tenth of a gram, and counted in servings', () => {
    const r = buildRecipe('u-1', 'Tadka', [{ f: ghee(), g: 10 }], 4, null);
    app.S.myFoods = [r];
    food.openLog('l', T);
    food.pick(r);
    expect(page.html()).toContain('1 serving <small>2.5 g</small>');
    expect([stepAmount(r, 2.5, 1), stepAmount(r, 5, -1), stepAmount(r, 2.5, -1)]).toEqual([5, 2.5, 2.5]);
    const pinch = buildRecipe('u-1', 'Masala', [{ f: ghee(), g: 20 }], 50, null);
    expect([stepAmount(pinch, 0.4, 1), stepAmount(pinch, 0.8, -1), stepAmount(pinch, 0.4, -1)]).toEqual([0.8, 0.4, 0.4]);
    expect(amountSaid(r, 5)).toBe('2 servings (5 g)');
  });
  it('can be a part: two and a half servings stay two and a half', () => {
    act('recipe');
    page.type('rname', 'Dal');
    page.type('rserv', '2.5');
    const f = buildRecipe('u-1', 'Dal', [{ f: ghee(), g: 500 }], 2.5, null);
    expect(f.portions[0][1]).toBe(200);
    expect(page.html()).toMatch(/id="rserv"[^>]*step="any"/);
    expect(recipeIssue('Dal', [{ f: ghee(), g: 500 }], 2.5, null)).toBeNull();
    expect(recipeIssue('Dal', [{ f: ghee(), g: 500 }], 0.5, null)).toMatch(/Servings/);
  });
  it('have no weight while the only amount is being typed again: it read "about 0.1 g"', () => {
    act('recipe');
    page.type('rserv', '4');
    page.type('rq', 'ghee');
    app.renderSheet(); // finds it, without the wait after typing
    act('radd', '0');
    page.type({ data: { ri: '0' } }, '500');
    expect(page.byId('rtot')!.innerHTML).toContain('One serving, about 125 g');
    page.type({ data: { ri: '0' } }, '');
    expect(page.byId('rtot')!.innerHTML).toContain('<small>One serving</small>');
    expect(page.byId('rtot')!.innerHTML).not.toContain('0.1 g');
  });
});

describe('numbers nobody means', () => {
  it('are questioned before they are logged', () => {
    app.S.myFoods = [own(204.4)];
    food.openLog('l', T);
    food.pick(app.S.myFoods[0]);
    page.type('fg', '55000');
    act('fadd');
    expect(page.message()).toContain('That is more than 5 kg. Check the amount.');
    act('faddmore');
    page.type('fg', '0.02');
    act('fadd');
    expect(page.message()).toContain('Enter an amount');
    food.openLog('l', T);
    act('fmode', 'quick');
    submit('quick', { kcal: '45000' });
    expect(page.message()).toContain('That is more than 10,000 calories. Check the number.');
    submit('quick', { kcal: '' });
    expect(page.message()).toContain('Enter the calories');
    expect(app.S.days[T]?.e ?? []).toEqual([]);
    expect(recipeIssue('Dal', [{ f: own(100), g: 300000 }], 4, null)).toMatch(/Biryani.*100 kg/);
  });
  // 100 calories with 100,000 g of protein were saved, and the day then showed them (the review of 23 December 2026).
  it('like more protein than the calories hold, or than the food weighs', () => {
    const holds = 'That much protein, carbs and fat comes to about 1,000 calories. Check the numbers.',
      weighs = 'Protein, carbs and fat weigh more than the food itself. Check the numbers.';
    food.openLog('l', T);
    act('fmode', 'quick');
    submit('quick', { kcal: '100', protein: '250' });
    expect(page.message()).toContain(holds);
    act('fmode', 'custom');
    for (const v of [{ kcal: '450', protein: '60', carbs: '55' }, { kcal: '390', protein: '400' }] as Record<string, string>[]) {
      page.clear();
      submit('customfood', { name: 'Bar', ...v });
      expect(page.message()).toContain(weighs);
    }
    expect([app.S.days[T]?.e ?? [], app.S.myFoods]).toEqual([[], []]);
    // a meal typed roughly, and a sweetener that is all carbs and no calories, are taken
    submit('customfood', { name: 'Stevia', kcal: '0', protein: '0', carbs: '100' });
    act('fmode', 'quick');
    submit('quick', { kcal: '450', protein: '30', carbs: '70', fat: '20' });
    expect([app.S.days[T].e.length, app.S.myFoods.length]).toEqual([1, 1]);
  });
  it('in Edit food too, once one of them was typed', () => {
    const e = logFood(T, 'l', own(204.4), 200);
    openEntry(e.id);
    page.type({ data: { nk: 'protein' } }, '1740');
    submit('esave', {});
    expect(page.message()).toContain('weigh more than the food itself');
    expect(app.S.days[T].e[0].v[I.protein]).toBe(17.4);
    // a food that was logged with such numbers can still be moved to another meal
    const old = { ...e, id: 'old', v: at({ kcal: 100, protein: 900 }) };
    app.S.days[T].e.push(old);
    app.closeSheet();
    openEntry('old');
    act('emeal', 'd');
    submit('esave', {});
    expect(app.S.days[T].e.find((x) => x.id === 'old')!.slot).toBe('d');
  });
  it('but every food of the database is taken', () => {
    const { f } = JSON.parse(readFileSync('public/foods.json', 'utf8')) as { f: [number, string, string, (number | null)[]][] };
    expect(f.filter((x) => macroIssue(x[3], 100)).map((x) => x[1])).toEqual([]);
  });
  it('from a barcode are not shown: its numbers are typed in by anyone', () => {
    const pack = (o: object) => fromOFF('123456', { product_name: 'Whey', nutriments: { 'energy-kcal_100g': 400, proteins_100g: 80, ...o } });
    expect(pack({ carbohydrates_100g: 8 })).not.toBeNull();
    expect(pack({ carbohydrates_100g: 800 })).toBeNull();
  });
  it('like the kilojoules of a pack typed as calories', () => {
    food.openLog('l', T);
    act('fmode', 'custom');
    submit('customfood', { name: 'Bar', kcal: '2100', protein: '10' });
    expect(page.message()).toContain('kJ');
    expect(app.S.myFoods).toEqual([]);
  });
});

// ICRISAT's table of a cooked jowar roti: 292 calories, 8.0 g protein and 1.2 g fat in 100 g (oar.icrisat.org/4091).
describe('millet rotis', () => {
  const food = (name: string) => {
    const f = (JSON.parse(readFileSync('public/foods.json', 'utf8')) as { f: [number, string, string, number[], [string, number][]][] }).f.find((x) => x[1] === name)!;
    return { kcal: f[3][0], protein: f[3][1], fat: f[3][3], calcium: f[3][9], one: f[4][0] };
  };

  it('a jowar roti is close to the one that was measured', () => {
    const j = food('Jowar roti (sorghum)');
    expect(Math.abs(j.kcal - 292) / 292).toBeLessThan(0.06);
    expect(Math.abs(j.protein - 8)).toBeLessThan(0.5);
    expect(Math.abs(j.fat - 1.2)).toBeLessThan(0.5);
  });

  it('one roti has the calories of its 30 g of flour', () => {
    for (const [roti, flour] of [['Jowar roti (sorghum)', 'Jowar flour (sorghum)'], ['Bajra roti (pearl millet)', 'Bajra flour (pearl millet)'], ['Ragi roti (finger millet)', 'Ragi flour (finger millet)']]) {
      expect(food(roti).one, roti).toEqual(['1 roti', 36]);
      expect((food(roti).kcal * 36) / 100, roti).toBeCloseTo(food(flour).kcal * 0.3, 0);
    }
    expect(food('Ragi flour (finger millet)').calcium).toBe(364);
  });

  it('what is not known of makhana is not known of roasted makhana either, and never 0', () => {
    const m = food('Makhana roasted in ghee (fox nuts)');
    expect(m.kcal).toBeGreaterThan(food('Makhana (fox nuts), plain').kcal);
    const { n, f } = JSON.parse(readFileSync('public/foods.json', 'utf8')) as { n: string[]; f: [number, string, string, (number | null)[]][] };
    expect(f.find((x) => x[1] === 'Makhana roasted in ghee (fox nuts)')![3][n.indexOf('fibre')]).toBeNull();
  });
});
