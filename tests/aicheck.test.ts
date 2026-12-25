import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val, type NKey } from '../src/nutrients';
import { aiRow, matchFood, rowFood, rowVec, setRowGrams, setRowValue, useSource, type AiItem } from '../src/ai';
import { sanitizeReply, SYSTEM_PROMPT } from '../supabase/functions/ai-food/sanitize';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

// The owner's photo of a My Muscle Chef pack: what the label says for the whole 415 g pack.
const pasta: AiItem = {
  name: 'Creamy chicken penne pasta',
  search: 'chicken pasta',
  portion: '1 pack (415 g)',
  grams: 415,
  kcal: 649,
  protein: 41.4,
  carbs: 60.5,
  fat: 25.9,
  satfat: 12,
  sugar: 10,
  fibre: 2.7,
  sodium: 1680,
  from: 'label',
  confidence: 'high',
};
const nums = (v: ReturnType<typeof rowVec>, keys: NKey[]) => keys.map((k) => Math.round(val(v, k) * 10) / 10);
const ALL: NKey[] = ['kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'fibre', 'sodium'];

describe('what the AI reads from a nutrition label', () => {
  it('asks the model for fibre, sugar, saturated fat and sodium, and to say when numbers come from a label', () => {
    expect(SYSTEM_PROMPT).toMatch(/set from to "label"/);
    expect(SYSTEM_PROMPT).toMatch(/label/i);
    expect(SYSTEM_PROMPT).toMatch(/sodium/);
  });

  it('keeps the label mark and the extra nutrients, within believable limits', () => {
    const r = sanitizeReply({ items: [{ ...pasta, sodium: '1680', satfat: 999, from: 'label' }, { name: 'Dal', grams: 180, kcal: 230 }], note: '' })!;
    expect(r.items[0]).toMatchObject({ from: 'label', sodium: 1680, fibre: 2.7, sugar: 10 });
    expect(r.items[0].satfat).toBeLessThanOrEqual(200);
    expect(r.items[1]).toMatchObject({ from: 'estimate', fibre: null, sugar: null, satfat: null, sodium: null });
  });

  it('is used exactly as read, never swapped for a database food', () => {
    const row = aiRow(pasta);
    expect(row.food).toBeNull();
    expect(nums(rowVec(row), ALL)).toEqual([649, 41.4, 60.5, 25.9, 12, 10, 2.7, 1680]);
  });
});

describe('matching a photo estimate to the food database', () => {
  it('keeps the AI numbers first when the database food is far from what it saw, and offers the food', () => {
    // USDA "Stew, chicken, with pasta" is 108 kcal per 100 g; the AI saw 156. That swap gave 448 kcal for 649.
    const row = aiRow({ ...pasta, from: 'estimate' });
    expect(matchFood({ ...pasta, from: 'estimate' })).not.toBeNull();
    expect(row.food).not.toBeNull();
    expect(row.use).toBe('ai');
    expect(Math.round(val(rowVec(row), 'kcal'))).toBe(649);
  });

  it('uses the database food for an ordinary plate when it is close, so its vitamins come with it', () => {
    const curry = aiRow({ name: 'Chicken curry', search: 'chicken curry', portion: '1 bowl', grams: 200, kcal: 280, protein: 24, carbs: 8, fat: 16, confidence: 'medium' });
    expect(curry.use).toBe('food');
    expect(val(rowVec(curry), 'iron')).toBeGreaterThan(0);
  });
});

describe('a database food that only looks close', () => {
  it('keeps the AI numbers when the match is a quarter off, like a grilled breast with the skin eaten', () => {
    // The AI test set: "150 g grilled chicken breast, no skin" came back right (248 kcal) and was swapped for
    // "Chicken breast, grilled without sauce, skin eaten" at 309.
    const row = aiRow({ name: 'Grilled chicken breast', search: 'grilled chicken breast', portion: '150 g', grams: 150, kcal: 248, protein: 46.5, carbs: 0, fat: 5.4, confidence: 'high' });
    expect(row.use).toBe('ai');
    expect(Math.round(val(rowVec(row), 'kcal'))).toBe(248);
    expect(row.food).not.toBeNull(); // still one tap away
  });
});

describe('changing an item before saving', () => {
  it('takes any amount typed in grams, and the numbers follow it', () => {
    const row = aiRow(pasta);
    setRowGrams(row, 207.5);
    expect(nums(rowVec(row), ['kcal', 'protein', 'sodium'])).toEqual([324.5, 20.7, 840]);
    setRowGrams(row, 0);
    expect(row.g).toBe(207.5); // an empty or zero box changes nothing
  });

  it('takes an exact number for any nutrient, and keeps it in step with the amount afterwards', () => {
    const row = aiRow(pasta);
    setRowValue(row, 'protein', 45);
    setRowValue(row, 'kcal', 660);
    expect(nums(rowVec(row), ['kcal', 'protein', 'carbs'])).toEqual([660, 45, 60.5]);
    setRowGrams(row, 830); // two packs
    expect(nums(rowVec(row), ['kcal', 'protein', 'carbs'])).toEqual([1320, 90, 121]);
  });

  it('can switch between the database food and the AI numbers, which drops any typed numbers', () => {
    const dal = aiRow({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, confidence: 'medium' });
    expect(dal.food).not.toBeNull();
    useSource(dal, 'food');
    expect(Math.round(val(rowVec(dal), 'kcal'))).toBe(Math.round(val(dal.food!.v, 'kcal') * 1.8));
    useSource(dal, 'ai');
    expect(nums(rowVec(dal), ['kcal', 'protein'])).toEqual([230, 11]);
    setRowValue(dal, 'kcal', 250);
    useSource(dal, 'food');
    expect(val(rowVec(dal), 'kcal')).not.toBe(250);
    expect(dal.own).toBeNull();
  });

  it('logs under the name shown, with every number it has', () => {
    const row = aiRow(pasta);
    row.name = 'Marry me chicken pasta';
    const f = rowFood(row, 'ai-1');
    expect(f).toMatchObject({ id: 'ai-1', name: 'Marry me chicken pasta', src: 'u' });
    expect(Math.round(val(f.v, 'kcal'))).toBe(156); // per 100 g
    expect(f.portions[0][1]).toBe(415);
    const curry = aiRow({ name: 'Chicken curry', search: 'chicken curry', portion: '1 bowl', grams: 200, kcal: 280, protein: 24, carbs: 8, fat: 16, confidence: 'medium' });
    expect(rowFood(curry, 'ai-2').id).toBe(curry.food!.id); // an unchanged database food is logged as itself
  });
});

describe('saving what was checked', () => {
  it('logs each item under the name on screen, with its numbers for the amount on screen', async () => {
    const app = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const { logFood } = await import('../src/logic');
    app.setState(defaultState());
    const row = aiRow(pasta);
    row.name = 'Marry me chicken pasta';
    setRowValue(row, 'protein', 42);
    const e = logFood('2026-11-27', 'b', rowFood(row, 'ai-9'), row.g, row.name);
    expect(e.name).toBe('Marry me chicken pasta');
    expect(nums(e.v, ['kcal', 'protein', 'carbs', 'fat', 'sodium'])).toEqual([649, 42, 60.5, 25.9, 1680]);
    expect(app.S.days['2026-11-27'].e).toHaveLength(1);
  });
});
