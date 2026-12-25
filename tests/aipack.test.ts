import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val, type NKey } from '../src/nutrients';
import { aiRow, labelFor, resetAiTransport, rowVec, setAiTransport, wantsLabel, type AiItem } from '../src/ai';
import { sanitizeReply, SYSTEM_PROMPT } from '../supabase/functions/ai-food/sanitize';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));
afterEach(() => resetAiTransport());

// The owner's Aldi Food Envy tiramisu label, per 100 g: 1120 kJ (268 Cal), protein 3.9, fat 11 (saturated 9.6),
// carbohydrate 34 (sugars 25), sodium 70 mg. He ate 200 g.
const LABEL = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const ALL: NKey[] = ['kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'sodium'];
const nums = (v: ReturnType<typeof rowVec>, keys: NKey[]) => keys.map((k) => Math.round(val(v, k) * 10) / 10);

// What the AI said from the typed words "Aldi tiramisu 200 g": a restaurant-style guess, far from the label.
const guess: AiItem = { name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 640, protein: 10, carbs: 56, fat: 42, satfat: 24, sugar: 40, fibre: 1, sodium: 120, from: 'estimate', packaged: true, confidence: 'medium' };

describe('a packaged food named without its label', () => {
  it('asks the model to mark packaged foods, estimate from supermarket packs and point to the label', () => {
    expect(SYSTEM_PROMPT).toContain('Leave out from, per100, packaged, brand, packs, pieces and said'); // a fifth of the answer said "no" to them
    expect(SYSTEM_PROMPT).toMatch(/supermarket packs/);
    expect(SYSTEM_PROMPT).toMatch(/home-cooked Indian dishes/); // Indian home cooking is assumed only for home cooking
  });

  it('keeps the packaged mark', () => {
    const r = sanitizeReply({ items: [{ ...guess, packaged: true }, { name: 'Dal', grams: 180, kcal: 230 }], note: '' })!;
    expect(r.items[0].packaged).toBe(true);
    expect(r.items[1].packaged).toBe(false);
  });

  it('offers a photo of the label for the exact numbers, and not for home food or a label already read', () => {
    expect(wantsLabel(guess)).toBe(true);
    expect(wantsLabel({ ...guess, packaged: false })).toBe(false);
    expect(wantsLabel({ ...guess, from: 'label' })).toBe(false);
  });

  it('keeps the AI pack estimate first, never a generic database food such as a restaurant tiramisu', () => {
    // USDA "Tiramisu" is 353 kcal per 100 g; a supermarket pack is nearer 270.
    const row = aiRow({ ...guess, kcal: 540, protein: 8, carbs: 66, fat: 26 });
    expect(row.food?.name).toBe('Tiramisu');
    expect(row.use).toBe('ai');
    expect(Math.round(val(rowVec(row), 'kcal'))).toBe(540);
    // Even when the AI's own guess is as rich as the restaurant food, a pack keeps the AI's numbers first.
    const rich = { ...guess, kcal: 700, protein: 11, carbs: 60, fat: 46 };
    expect(aiRow({ ...rich, packaged: false }).use).toBe('food');
    expect(aiRow(rich).use).toBe('ai');
  });

  it('never shows an em dash the model wrote', () => {
    const r = sanitizeReply({ items: [{ ...guess, name: 'Tiramisu — Aldi' }], note: 'Shop-bought tiramisu varies by pack — check the label for exact values.' })!;
    expect(r.note).toBe('Shop-bought tiramisu varies by pack, check the label for exact values.');
    expect(r.items[0].name).toBe('Tiramisu, Aldi');
  });
});

describe('numbers read from a label', () => {
  it('asks the model to copy the per 100 g column as printed, so the app does the sums', () => {
    expect(SYSTEM_PROMPT).toMatch(/per100/);
    expect(SYSTEM_PROMPT).toMatch(/per 100 g column/);
  });

  it('keeps the per 100 g column of a label, and drops it when it cannot be true or nothing was read', () => {
    const ok = sanitizeReply({ items: [{ ...guess, from: 'label', per100: { ...LABEL, sodium: '70' } }], note: '' })!;
    expect(ok.items[0].per100).toEqual(LABEL);
    const odd = sanitizeReply({ items: [{ ...guess, from: 'label', per100: { ...LABEL, carbs: 90, fat: 40 } }], note: '' })!;
    expect(odd.items[0].per100).toBeNull(); // more than 100 g of nutrients in 100 g
    const est = sanitizeReply({ items: [{ ...guess, per100: LABEL }], note: '' })!;
    expect(est.items[0].per100).toBeNull(); // only a label has a column to copy
  });

  it('works out the portion from the per 100 g column, even when the model got the sums wrong', () => {
    // The model copied the per serving numbers (268 kcal) but said 200 g were eaten.
    const row = aiRow({ ...guess, from: 'label', kcal: 268, protein: 3.9, carbs: 34, fat: 11, per100: LABEL });
    expect(nums(rowVec(row), ALL)).toEqual([536, 7.8, 68, 22, 19.2, 50, 140]);
    expect(val(rowVec(row), 'fibre')).toBe(0); // not on the label, so not known
  });
});

describe('a photo of the label from the check screen', () => {
  it('sends only the food name and the amount with the photo, and replaces the guess, keeping the amount', async () => {
    let sent: { text?: string; image?: string } = {};
    setAiTransport(async (input) => {
      sent = input;
      return { items: [{ ...guess, name: 'Food Envy tiramisu', from: 'label', grams: 500, kcal: 1340, per100: LABEL }], note: '', left: 31 };
    });
    const old = aiRow(guess);
    const r = await labelFor(old, 'data:image/jpeg;base64,AAAA');
    if (typeof r === 'string') throw new Error(r);
    expect(sent).toEqual({ text: 'Nutrition label of Tiramisu. I ate 200 g.', image: 'data:image/jpeg;base64,AAAA', label: true });
    expect(r.row.g).toBe(200);
    expect(r.row.name).toBe('Food Envy tiramisu');
    expect(r.row.it.from).toBe('label');
    expect(Math.round(val(rowVec(r.row), 'kcal'))).toBe(536);
    expect(r.left).toBe(31);
  });

  it('says so when no label could be read, and changes nothing', async () => {
    setAiTransport(async () => ({ items: [guess], note: '' }));
    expect(await labelFor(aiRow(guess), 'data:image/jpeg;base64,AAAA')).toMatch(/label/);
  });

  it('passes on why the AI could not be reached', async () => {
    const { AiError } = await import('../src/ai');
    setAiTransport(async () => {
      throw new AiError('limit', "You've used today's AI logs");
    });
    expect(await labelFor(aiRow(guess), 'data:image/jpeg;base64,AAAA')).toBe("You've used today's AI logs");
  });
});
