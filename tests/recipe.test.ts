import { describe, expect, it } from 'vitest';
import type { Food } from '../src/foods';
import { NKEYS, val, type NVec } from '../src/nutrients';
import { buildRecipe, recipeIssue, recipeServing } from '../src/recipe';

/** A per-100 g vector with the given energy and protein; other nutrients 1, or null where listed. */
const vec = (kcal: number, protein: number, missing: string[] = []): NVec => NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? protein : missing.includes(k) ? null : 1));
const food = (name: string, kcal: number, protein: number, o: Partial<Food> = {}, missing: string[] = []): Food => ({ id: name, name, src: 'i', v: vec(kcal, protein, missing), portions: [], ...o });

const dal = food('Toor dal, dry', 340, 22, { diet: 'v', jain: true });
const ghee = food('Ghee', 900, 0, { diet: 'v', jain: true });
const onion = food('Onion', 40, 1, { diet: 'v' });
const egg = food('Egg', 140, 13, { diet: 'e' });
const chicken = food('Chicken', 165, 31, { diet: 'n' });
const usda = food('Tomato', 18, 1, { src: 's' }, ['iron']);

describe('home recipe', () => {
  it('works out values per 100 g of the raw total and a serving size', () => {
    const r = buildRecipe('u-1', 'Dal tadka', [{ f: dal, g: 200 }, { f: ghee, g: 20 }], 4, null);
    expect(r.src).toBe('u');
    expect(r.name).toBe('Dal tadka');
    expect(val(r.v, 'kcal')).toBeCloseTo(((340 * 2 + 900 * 0.2) / 220) * 100, 0);
    expect(r.portions).toEqual([['1 serving', 55]]);
  });
  it('uses the cooked weight when given, so water added in cooking is counted', () => {
    const r = buildRecipe('u-1', 'Dal tadka', [{ f: dal, g: 200 }, { f: ghee, g: 20 }], 4, 1000);
    expect(val(r.v, 'kcal')).toBeCloseTo(86, 0);
    expect(r.portions).toEqual([['1 serving', 250]]);
    const serving = recipeServing(r);
    expect(val(serving, 'kcal')).toBeCloseTo((340 * 2 + 900 * 0.2) / 4, 0);
    expect(val(serving, 'protein')).toBeCloseTo(11, 1);
  });
  it('marks the strictest diet of its ingredients, and Jain only when every ingredient is', () => {
    expect(buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: ghee, g: 10 }], 1, null)).toMatchObject({ diet: 'v', jain: true });
    expect(buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: onion, g: 50 }], 1, null)).toMatchObject({ diet: 'v', jain: false });
    expect(buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: egg, g: 50 }], 1, null).diet).toBe('e');
    expect(buildRecipe('a', 'x', [{ f: egg, g: 100 }, { f: chicken, g: 50 }], 1, null).diet).toBe('n');
  });
  it('leaves the diet unmarked when an ingredient has no diet information', () => {
    // A soup may be made with meat stock, and its name does not say. A tomato is a tomato (src/vegmark.ts), but not said to be Jain.
    const r = buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: { ...usda, name: 'Soup, vegetable' }, g: 50 }], 1, null);
    expect(r.diet).toBeUndefined();
    expect(r.jain).toBe(false);
    expect(buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: usda, g: 50 }], 1, null)).toMatchObject({ diet: 'v', jain: false });
  });
  it('keeps every known value and flags nutrients some ingredients had no data for', () => {
    const r = buildRecipe('a', 'x', [{ f: dal, g: 100 }, { f: usda, g: 100 }], 1, null);
    expect(r.x).toEqual(['iron']);
    expect(val(r.v, 'iron')).toBeCloseTo(0.5, 5);
    const full = buildRecipe('a', 'x', [{ f: dal, g: 100 }], 1, null);
    expect(full.x).toBeUndefined();
  });
});

describe('recipe checks', () => {
  const items = [{ f: dal, g: 200 }];
  it('needs a name, an ingredient, sensible servings and weights', () => {
    expect(recipeIssue('', items, 4, null)).toBe('Give the recipe a name');
    expect(recipeIssue('Dal', [], 4, null)).toBe('Add at least one ingredient');
    expect(recipeIssue('Dal', [{ f: dal, g: 0 }], 4, null)).toBe('Enter grams for Toor dal, dry');
    expect(recipeIssue('Dal', items, 0, null)).toBe('Servings must be between 1 and 50');
    expect(recipeIssue('Dal', items, 51, null)).toBe('Servings must be between 1 and 50');
    expect(recipeIssue('Dal', items, 4, 0)).toBe('Cooked weight must be more than 0 g');
    expect(recipeIssue('Dal', items, 4, null)).toBeNull();
    expect(recipeIssue('Dal', items, 4, 900)).toBeNull();
  });
});

describe('logging a recipe', () => {
  it("carries the recipe's partly known nutrients onto the log entry", async () => {
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const { logFood } = await import('../src/logic');
    setState(defaultState());
    const r = buildRecipe('u-2', 'Tomato dal', [{ f: dal, g: 100 }, { f: usda, g: 100 }], 2, null);
    const e = logFood('2026-11-26', 'l', r, 100);
    expect(e.x).toEqual(['iron']);
  });
});

describe('own foods', () => {
  const setup = async () => {
    const { setState, S } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    setState(defaultState());
    return { S: () => S };
  };
  it('remembers recent foods with their diet mark and partly known nutrients', async () => {
    await setup();
    const { rememberFood } = await import('../src/logic');
    const { S } = await import('../src/app');
    const r = buildRecipe('u-3', 'Tomato dal', [{ f: dal, g: 100 }, { f: usda, g: 100 }], 2, null);
    rememberFood({ ...r, diet: 'v', jain: true });
    expect(S.recent[0]).toMatchObject({ id: 'u-3', diet: 'v', jain: true, x: ['iron'] });
  });
  it('forgets a food of your own from your foods and recent foods, leaving logged entries alone', async () => {
    await setup();
    const { forgetFood, logFood } = await import('../src/logic');
    const { S } = await import('../src/app');
    const r = buildRecipe('u-4', 'Dal', [{ f: dal, g: 100 }], 2, null);
    S.myFoods.unshift(r);
    logFood('2026-11-26', 'l', r, 50);
    expect(forgetFood('u-4')).toBe(true);
    expect(S.myFoods).toHaveLength(0);
    expect(S.recent).toHaveLength(0);
    expect(S.days['2026-11-26'].e).toHaveLength(1);
    expect(forgetFood('u-4')).toBe(false);
  });
});

describe('editing a recipe', () => {
  it('keeps what went into it, with ingredient snapshots small enough to store', () => {
    const r = buildRecipe('u-5', 'Dal tadka', [{ f: { ...dal, portions: [['1 cup', 200], ['1 tbsp', 12], ['x', 1], ['y', 2], ['z', 3]] }, g: 200 }, { f: ghee, g: 20 }], 4, 900);
    expect(r.recipe!.servings).toBe(4);
    expect(r.recipe!.cooked).toBe(900);
    expect(r.recipe!.items.map((i) => [i.f.id, i.g])).toEqual([['Toor dal, dry', 200], ['Ghee', 20]]);
    expect(r.recipe!.items[0].f.portions).toHaveLength(4);
    expect(r.recipe!.items[0].f.recipe).toBeUndefined();
  });
  it('rebuilds from its stored ingredients to the same values', () => {
    const r = buildRecipe('u-6', 'Dal tadka', [{ f: dal, g: 200 }, { f: ghee, g: 20 }], 4, null);
    const again = buildRecipe(r.id as string, r.name, r.recipe!.items, r.recipe!.servings, r.recipe!.cooked);
    expect(again.v).toEqual(r.v);
    expect(again.portions).toEqual(r.portions);
  });
});

describe('updating a food of your own', () => {
  it('replaces it in place in your foods and in recent foods, without moving it to the top', async () => {
    const app = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const { rememberFood, updateOwnFood } = await import('../src/logic');
    app.setState(defaultState());
    const S = app.S;
    const a = buildRecipe('u-a', 'A', [{ f: dal, g: 100 }], 1, null);
    const b = buildRecipe('u-b', 'B', [{ f: dal, g: 100 }], 1, null);
    S.myFoods.push(a, b);
    rememberFood(a);
    rememberFood(b);
    const a2 = { ...buildRecipe('u-a', 'A, less ghee', [{ f: dal, g: 120 }], 1, null) };
    expect(updateOwnFood(a2)).toBe(true);
    expect(S.myFoods.map((f) => f.name)).toEqual(['A, less ghee', 'B']);
    expect(S.recent.map((f) => f.name)).toEqual(['B', 'A, less ghee']);
    expect(updateOwnFood({ ...a2, id: 'nope' })).toBe(false);
  });
});

describe('a recipe made from a food that is itself only partly known', () => {
  // A home recipe whose tomato had no iron figure: its iron is "at least", marked in x.
  const sauce = buildRecipe('u-s', 'Tomato sauce', [{ f: usda, g: 200 }, { f: ghee, g: 10 }], 2, null);

  it('keeps the "at least" mark when that recipe goes into another one', () => {
    expect(sauce.x).toContain('iron');
    const pasta = buildRecipe('u-p', 'Dal with sauce', [{ f: dal, g: 100 }, { f: sauce, g: 100 }], 2, null);
    expect(pasta.x).toContain('iron');
    expect(pasta.x).not.toContain('protein');
  });
  it('still has the mark after the recipe is opened and saved again from its own ingredients', () => {
    const first = buildRecipe('u-p', 'Dal with sauce', [{ f: dal, g: 100 }, { f: sauce, g: 100 }], 2, null);
    const again = buildRecipe('u-p', 'Dal with sauce', first.recipe!.items, 2, null);
    expect(again.x).toContain('iron');
  });
});
