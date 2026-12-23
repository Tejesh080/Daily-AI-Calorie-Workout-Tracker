import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { aiRow, rowVec, wantsLabel, type AiItem } from '../src/ai';
import { sanitizeReply } from '../supabase/functions/ai-food/sanitize';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const ENVY = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const guess = { name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 620, protein: 9, carbs: 60, fat: 38, from: 'estimate', packaged: true, confidence: 'medium' };
const url = 'https://www.aldi.com.au/product/food-envy-tiramisu';

// The server looks nothing up since 23 December 2026; a phone may still get such an answer from an older one.
describe('numbers from a product page', () => {
  it('survive the app cleaning them again, and the app does the sums from them', () => {
    const it: AiItem = sanitizeReply({ items: [{ ...guess, from: 'web', per100: ENVY, url }], note: '' })!.items[0];
    expect(it).toMatchObject({ from: 'web', per100: ENVY, url });
    const row = aiRow(it);
    expect(row.food).toBeNull(); // never swapped for a database food
    expect(Math.round(val(rowVec(row), 'kcal'))).toBe(536);
    expect(wantsLabel(it)).toBe(false); // found online, so no label photo needed
  });
});

describe('where online numbers came from', () => {
  it('names the site, not the whole address', async () => {
    const { siteOf } = await import('../src/ai');
    expect(siteOf('https://www.aldi.com.au/product/food-envy-tiramisu')).toBe('aldi.com.au');
    expect(siteOf('not a url')).toBe('the web');
  });
});
