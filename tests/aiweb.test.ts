import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { aiRow, rowVec, wantsLabel, type AiItem } from '../src/ai';
import { LOOKUP_PROMPT, type AiBody, lookupBody, readMeal, sanitizeLookup, sanitizeReply } from '../supabase/functions/ai-food/sanitize';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const ENVY = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const guess = { name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 620, protein: 9, carbs: 60, fat: 38, from: 'estimate', packaged: true, confidence: 'medium' };
const page = { found: true, name: 'Food Envy Tiramisu', per100: ENVY, url: 'https://www.aldi.com.au/product/food-envy-tiramisu' };

describe('looking a packaged food up online', () => {
  it('asks for the per 100 g column of that exact product from its own page, with web search on, and never a guess', () => {
    const b = lookupBody('Tiramisu', '200 g', 'Aldi Food Envy tiramisu, 200 g');
    expect(b.tools).toEqual([{ type: 'deepseek_web_search' }, { type: 'deepseek_read_url' }]);
    expect(b).not.toHaveProperty('response_format'); // not offered with web tools
    expect(b).toMatchObject({ reasoning_effort: 'low' }); // thinking stays on for the tools, kept short
    expect(b.messages[1].content).toBe('Product: Tiramisu. Amount eaten: 200 g. The whole meal, for context only: Aldi Food Envy tiramisu, 200 g');
    expect(LOOKUP_PROMPT).toMatch(/per 100 g/);
    expect(LOOKUP_PROMPT).toMatch(/"found":false/);
  });

  it('keeps an answer only with believable per 100 g numbers and a web page it came from', () => {
    expect(sanitizeLookup(page)).toEqual({ name: 'Food Envy Tiramisu', per100: ENVY, url: page.url, grams: null });
    expect(sanitizeLookup({ ...page, found: false })).toBeNull();
    expect(sanitizeLookup({ ...page, url: 'http://insecure.example/page' })).toBeNull();
    expect(sanitizeLookup({ ...page, url: undefined })).toBeNull();
    expect(sanitizeLookup({ ...page, per100: { ...ENVY, carbs: 90, fat: 40 } })).toBeNull();
  });

  it('replaces the guess for a packaged item with the page numbers, and leaves home food and labels alone', async () => {
    const asked: unknown[] = [];
    const call = async (body: AiBody) => {
      asked.push(body);
      if (body.tools) return `Found it on Aldi's site. ${JSON.stringify(page)}`;
      return JSON.stringify({ items: [guess, { ...guess, name: 'Dal', packaged: false }], note: 'A photo of the label gives the exact numbers.' });
    };
    const r = (await readMeal('Aldi Food Envy tiramisu, 200 g and a bowl of dal', undefined, call))!;
    expect(asked).toHaveLength(2); // one lookup, for the packaged item only
    expect(r.items[0]).toMatchObject({ name: 'Tiramisu', from: 'web', per100: ENVY, url: page.url, grams: 200 });
    expect(r.items[1].from).toBe('estimate');
    expect(r.note).toBe(''); // the label hint is no longer needed
  });

  it('takes the amount eaten from the page when the person ate a whole pack, not the guessed pack weight', async () => {
    const call = async (body: AiBody) =>
      body.tools
        ? JSON.stringify({ ...page, name: 'My Muscle Chef Marry Me Chicken', pack: 415, grams: 415 })
        : JSON.stringify({ items: [{ ...guess, name: 'Marry me chicken pasta', grams: 400, kcal: 520 }], note: '' });
    const r = (await readMeal('My Muscle Chef marry me chicken pasta, the whole pack', undefined, call))!;
    expect(r.items[0].grams).toBe(415);
  });

  it('keeps the guess when the lookup finds nothing or fails, so a meal is never lost', async () => {
    const call = async (body: AiBody) => {
      if (body.tools) throw new Error('timeout');
      return JSON.stringify({ items: [guess], note: 'A photo of the label gives the exact numbers.' });
    };
    const r = (await readMeal('Aldi tiramisu 200 g', undefined, call))!;
    expect(r.items[0].from).toBe('estimate');
    expect(r.note).toBe('A photo of the label gives the exact numbers.');
  });

  it('survives the app cleaning it again, and the app does the sums from the page numbers', () => {
    const it: AiItem = sanitizeReply({ items: [{ ...guess, from: 'web', per100: ENVY, url: page.url }], note: '' })!.items[0];
    expect(it).toMatchObject({ from: 'web', per100: ENVY, url: page.url });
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
