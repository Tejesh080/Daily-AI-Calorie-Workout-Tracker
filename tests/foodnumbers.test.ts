import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { I, NKEYS, val, type NKey } from '../src/nutrients';
import { defaultState } from '../src/state';
import { amountSaid, forGrams, fromOFF, search, setDB, stepAmount, type Food } from '../src/foods';
import { buildRecipe, mealFromEntries, recipeIssue, recipeServing } from '../src/recipe';
import { aiRow, rowFood, rowVec, type AiItem } from '../src/ai';
import { fmt } from '../src/util';

// Amounts and numbers of food, found on 22 December 2026: 1,124 calories were logged as 1,120, ghee for four came out
// as 3 g each instead of 2.5, two and a half servings became three, and any amount at all was taken.
const page = standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
await import('../src/views/recipe');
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
    expect([stepAmount(r, 2.5, 1), stepAmount(r, 5, -1), stepAmount(r, 2.5, -1)]).toEqual([5, 2.5, 1]);
    const pinch = buildRecipe('u-1', 'Masala', [{ f: ghee(), g: 20 }], 50, null);
    expect([stepAmount(pinch, 0.4, 1), stepAmount(pinch, 0.8, -1), stepAmount(pinch, 0.4, -1)]).toEqual([0.8, 0.4, 0.4]);
    expect(amountSaid(r, 5)).toBe('2 × serving (5 g)');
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
  it('like the kilojoules of a pack typed as calories', () => {
    food.openLog('l', T);
    act('fmode', 'custom');
    submit('customfood', { name: 'Bar', kcal: '2100', protein: '10' });
    expect(page.message()).toContain('kJ');
    expect(app.S.myFoods).toEqual([]);
  });
});
