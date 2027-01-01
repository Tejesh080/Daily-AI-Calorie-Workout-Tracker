import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, macroIssue, type NKey } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import { amountStep, defaultGrams, findFoods, findIngredients, fromOFF, setDB, stepAmount, type Food } from '../src/foods';
import { shownName } from '../src/names';

// Logging food from tap to tap, found on 27 December 2026 by going through it on a 360 px screen.
const page = standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
await import('../src/views/recipe');
const ai = await import('../src/views/ai');
const { aiRow } = await import('../src/ai');
const today = await import('../src/views/today');
const { dayKcal } = await import('../src/logic');
setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));

const T = '2026-12-21';
const at = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? null);
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
const submit = (name: string, v: Record<string, string>) => {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
  return app.FORMS[name]({} as HTMLFormElement);
};
/** What was typed into the ingredient box is looked up a moment later. */
const found = () => new Promise((r) => setTimeout(r, 160));
const soon = () => new Promise((r) => setTimeout(r, 5));
const kcalOf = (f: Food) => Math.round(((f.v[0] ?? 0) * defaultGrams(f)) / 100);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 13, 0), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'nonveg' };
  app.setState(s);
  app.closeSheet();
  app.route();
  page.clear();
});

describe('a home recipe is made of what goes into the pot', () => {
  it('raw, though the log finds it cooked', () => {
    for (const [q, name, kcal] of [
      ['toor dal', 'Toor dal (arhar), raw', 343], ['toor d', 'Toor dal (arhar), raw', 343], ['tur dal', 'Toor dal (arhar), raw', 343], ['moong dal', 'Moong dal (mung beans), raw', 347],
      ['masoor dal', 'Masoor dal (red lentils), raw', 358], ['urad dal', 'Urad dal (black gram), raw', 341], ['chana dal', 'Chana (chickpeas), raw', 378], ['rajma', 'Rajma (red kidney beans), raw', 337],
      ['rice', 'White rice, raw', 365], ['basmati rice', 'White rice, raw', 365], ['chawal', 'White rice, raw', 365], ['besan', 'Besan (gram flour)', 387], ['suji', 'Suji or rava (semolina)', 360],
      ['maida', 'Maida (white flour)', 364], ['atta', 'Whole wheat flour (atta)', 340], ['chicken breast', 'Chicken breast, skinless, boneless, meat only, raw', 120], ['egg', 'Egg, raw', 143],
      ['aloo', 'Potatoes, flesh and skin, raw', 77], ['paneer', 'Paneer', 305],
    ] as [string, string, number][]) {
      const f = findIngredients(q)[0];
      expect.soft(shownName(f), q).toBe(name);
      expect.soft(f.v[0], q).toBe(kcal);
    }
    expect(shownName(findFoods('toor dal')[0])).toBe('Dal tadka (toor dal), home style');
    expect(shownName(findFoods('rice')[0])).toBe('White rice, cooked, no added fat');
  });
  it('and in its sheet the raw one stands first', async () => {
    food.openLog('l', T);
    act('recipe');
    page.type('rq', 'toor dal');
    await found();
    app.renderSheet();
    expect(page.html().indexOf('Toor dal (arhar), raw')).toBeGreaterThan(0);
    expect(page.html().indexOf('Toor dal (arhar), raw')).toBeLessThan(page.html().indexOf('Dal tadka'));
  });
  it('logs the serving its button speaks of, and says so', async () => {
    food.openLog('l', T);
    act('recipe');
    page.type('rname', 'Our dal');
    page.type('rq', 'toor dal');
    await found();
    act('radd', '0');
    page.type({ data: { ri: '0' } }, '200');
    page.type('rserv', '4');
    act('rsave');
    expect(app.S.days[T].e.map((e) => [e.name, e.slot, Math.round(e.v[0]!)])).toEqual([['Our dal', 'l', 172]]);
    expect(app.S.myFoods.map((f) => f.name)).toEqual(['Our dal']);
    expect(page.message()).toContain('Recipe saved, 1 serving added to lunch');
    expect(page.message()).toContain('Undo');
    expect(app.sheet).toBeNull();
  });
});

describe('a product by its barcode', () => {
  const pack = (n: object, o: object = {}) => fromOFF('8901', { product_name: 'Bar', nutriments: n, ...o });
  it('with an empty box for calories has no numbers, and is not one of 0', () => {
    expect(pack({ 'energy-kcal_100g': '', proteins_100g: 5 })).toBeNull();
    expect(pack({ 'energy-kcal_100g': 400, proteins_100g: '' })).toBeNull();
    expect(pack({ 'energy-kcal_100g': '', energy_100g: 1674, proteins_100g: 5 })!.v[0]).toBeCloseTo(400, 0);
    expect(pack({ 'energy-kcal_100g': 0, proteins_100g: 0 })!.v[0]).toBe(0); // water
    expect(pack({ 'energy-kcal_100g': 400, proteins_100g: 5, fat_100g: '' })!.v[NKEYS.indexOf('fat')]).toBeNull();
  });
  it('with numbers by the serving is worked out from the weight of one', () => {
    const f = pack({ 'energy-kcal_serving': 120, proteins_serving: 3, fat_serving: 6, salt_serving: 0.3 }, { serving_quantity: '30', serving_size: '30 g' })!;
    expect([f.v[0], f.v[NKEYS.indexOf('protein')], f.v[NKEYS.indexOf('fat')], f.v[NKEYS.indexOf('sodium')]]).toEqual([400, 10, 20, 400]);
    expect(f.portions).toEqual([['1 serving', 30]]);
    expect(pack({ 'energy-kcal_serving': 120, proteins_serving: 3 })).toBeNull(); // nobody knows what a serving weighs
  });
  it('without its numbers is said to be on file, and leads to the label with its name in it', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ status: 1, product: { product_name: 'Masala Munch', nutriments: { 'energy-kcal_100g': '' } } }) }));
    food.openScan('s', T);
    await submit('barcode', { code: '8901058000290' });
    expect(page.html()).toContain('Masala Munch is on file without its calories or protein. Copy them from the pack.');
    expect(page.html()).toMatch(/name="name"[^>]*value="Masala Munch"/);
    expect(app.S.myFoods).toEqual([]);
    act('fmode', 'custom');
    expect(page.html()).not.toContain('is on file');
  });
});

describe('the first amount of a food is what one person has', () => {
  it.each([
    ['rice', '1 bowl', 194], ['bhindi', '1 bowl', 184], ['bhindi masala', '1 bowl', 184], ['dairy milk', '1 bar', 235], ['lays', '1 small packet', 133], ['chicken biryani', '1 plate', 477],
    ['soya chunks', '30 g', 110], ['pakora', '3 pakoras', 242], ['bread pakora', '1 small plate', 329], ['paneer pakora', '1 small plate', 329], ['oreo', '2 biscuits', 130],
  ])('%s: %s', (q, label, kcal) => {
    const f = findFoods(q)[0];
    expect(f.portions[0][0]).toBe(label);
    expect(kcalOf(f)).toBe(kcal);
  });
  it('and rice has a bowl, a plate and the cup of before', () => {
    expect(findFoods('rice')[0].portions.map((p) => p[0])).toEqual(['1 bowl', '1 plate', '1 cup, cooked']);
  });
});

describe('the − of an amount', () => {
  const idli = () => findFoods('idli')[0];
  it('stops at one piece, and goes on in grams where it is no whole one', () => {
    const f = idli(),
      one = amountStep(f, defaultGrams(f));
    expect(stepAmount(f, one * 2, -1)).toBe(one);
    expect(stepAmount(f, one, -1)).toBe(one);
    expect(stepAmount(f, one, 1)).toBe(one * 2);
    expect(stepAmount({ portions: [] }, 100, -1)).toBe(90);
  });
  it('says that it does', () => {
    food.openLog('b', T);
    food.pick(idli());
    expect(page.html()).toMatch(/data-k="-1"[^>]*aria-disabled="true"/);
    act('fstep', '1');
    expect(page.html()).not.toMatch(/data-k="-1"[^>]*aria-disabled/);
  });
});

describe('the + of a search', () => {
  it('keeps the search and the place, so a second tap is one more piece of the same food', () => {
      food.searchFoods('idli', 'b', T);
      const k = `f:${findFoods('idli')[0].id}`;
      page.doc.querySelector('.sheet-b')!.scrollTop = 80;
      act('ftake', k);
      expect(page.html()).toContain('value="idli"');
      expect(page.doc.querySelector('.sheet-b')!.scrollTop).toBe(80);
      act('ftake', k);
      expect(app.S.days[T]).toBeUndefined(); // nothing is in the log before the button says so
      const before = defaultGrams(findFoods('idli')[0]);
      act('fput');
      expect(app.S.days[T].e).toHaveLength(1);
      expect(app.S.days[T].e[0].g).toBe(stepAmount(findFoods('idli')[0], before, 1));
    })
  it('marks its words once a food was taken and the box is tapped, so the next search takes their place', async () => {
      food.searchFoods('idli', 'b', T);
      const k = `f:${findFoods('idli')[0].id}`;
      let marked = 0;
      const box = () => (page.doc.activeElement = Object.assign(page.byId('fq')!, { select: () => marked++ }));
      page.fire('click', { target: box() });
      await soon();
      expect(marked).toBe(0);
      page.doc.activeElement = null;
      act('ftake', k);
      page.fire('click', { target: box() });
      await soon();
      page.fire('click', { target: box() });
      await soon();
      expect(marked).toBe(1);
      // With the cursor still in the box they are marked as soon as the food is taken.
      act('ftake', k);
      expect(marked).toBe(2);
      page.doc.activeElement = null;
    })
});

describe('the check screen of an AI meal', () => {
  it('draws nothing under the finger that leaves a box for the Add button', () => {
    const item = { name: 'Zzz soup', search: 'zzz', portion: '1 bowl', grams: 100, kcal: 60, protein: 2, carbs: 8, fat: 2, confidence: 'high' as const };
    ai.showReview([aiRow(item, [])], { slot: 'l', date: T });
    app.openSheet('ai');
    const box = { data: { ai: 'g', i: '0' } };
    page.type(box, '200');
    const add = page.byId('aiadd')!;
    let drawn = 0,
      now = add.innerHTML;
    expect(now).toContain('Add <span class="num">120</span> calories');
    Object.defineProperty(add, 'innerHTML', { get: () => now, set: (v: string) => ((now = v), drawn++) });
    page.fire('focusout', { target: { dataset: box.data, value: '200' } });
    expect(drawn).toBe(0);
    page.type(box, '300');
    expect([drawn, now.includes('>180</span> calories')]).toEqual([1, true]);
  });
});

describe('a meal and its lines', () => {
  it('add up, and the meals to the day', () => {
    const e = (id: string, slot: Entry['slot'], kcal: number): Entry => ({ id, fid: 1, t: +new Date(2026, 11, 21, 9), slot, name: id, g: 100, v: at({ kcal, protein: 1 }) });
    app.S.days[T] = { e: [e('a', 'l', 268.5), e('b', 'l', 269.5), e('c', 's', 166.4), e('d', 's', 167.4)] };
    const total = (slot: Entry['slot']) => Number(today.mealPlate(T, slot).match(/<b class="num">([\d,]+)/)![1].replace(',', ''));
    expect([total('l'), total('s'), dayKcal(T)]).toEqual([539, 333, 872]);
  });
});

describe('calories only', () => {
  it('does not take more protein than its calories can hold', () => {
    expect(macroIssue(at({ kcal: 100, protein: 90, carbs: 0, fat: 0 }))).toContain('about 360 calories');
    expect(macroIssue(at({ kcal: 120, protein: 24, carbs: 3, fat: 1.5 }))).toBe('');
    expect(macroIssue(at({ kcal: 0, protein: 0, carbs: 99, fat: 0 }))).toBe(''); // a sweetener
  });
});
