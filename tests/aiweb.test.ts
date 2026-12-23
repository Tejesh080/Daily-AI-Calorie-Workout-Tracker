import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { AiError, aiRow, carryOver, kindRow, rowVec, setRowGrams, setRowValue, testerTransport, wantsLabel, webRow, type AiItem, type Found } from '../src/ai';
import { sanitizeLookup, sanitizeReply } from '../supabase/functions/ai-food/sanitize';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const ENVY = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const guess = { name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 620, protein: 9, carbs: 60, fat: 38, from: 'estimate', packaged: true, confidence: 'medium' };
const url = 'https://www.aldi.com.au/product/food-envy-tiramisu';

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
    expect(siteOf('https://world.openfoodfacts.org/product/8015673028352')).toBe('openfoodfacts.org');
    expect(siteOf('not a url')).toBe('the web');
  });
});

const estimate = (o: object = {}): AiItem => sanitizeReply({ items: [{ ...guess, ...o }], note: '' })!.items[0];
const found = (o: object = {}): AiItem => estimate({ from: 'web', per100: ENVY, url, grams: 500, kcal: 1340, confidence: 'high', ...o });

describe('a page the AI says it read', () => {
  it('counts only when it is that product, with numbers that can be true and an address', () => {
    expect(sanitizeLookup({ found: true, name: 'Tiramisu', per100: ENVY, grams: 200, url })).toMatchObject({ per100: ENVY, grams: 200, url });
    for (const x of [null, { found: false }, { found: true, per100: ENVY }, { found: true, per100: { kcal: 4000 }, url }, { found: true, per100: ENVY, url: 'http://aldi.com.au' }, { found: true, per100: ENVY, url: 'https://aldi.com.au/"><b>' }]) expect(sanitizeLookup(x)).toBeNull();
  });
});

describe('the numbers from the page, once they arrive', () => {
  it('take the place of the estimate, with the weight of the pack', () => {
    const row = webRow(aiRow(estimate()), found())!;
    expect([row.g, Math.round(val(rowVec(row), 'kcal'))]).toEqual([500, 1340]);
  });
  it('leave what the person did meanwhile: their amount, their name, taken off', () => {
    const r = aiRow(estimate());
    setRowGrams(r, 150);
    r.name = 'My dessert';
    r.keep = false;
    const row = webRow(r, found())!;
    expect([row.g, row.name, row.keep, Math.round(val(rowVec(row), 'kcal'))]).toEqual([150, 'My dessert', false, 402]);
  });
  it('never replace numbers the person typed or a label they photographed', () => {
    const typed = aiRow(estimate());
    setRowValue(typed, 'kcal', 500);
    expect(webRow(typed, found())).toBeNull();
    expect(webRow(aiRow(estimate({ from: 'label', per100: ENVY })), found())).toBeNull();
  });
  it('stay after a correction about another food, and go when it is about this one', () => {
    const was = [webRow(aiRow(estimate()), found())!];
    expect(carryOver([aiRow(estimate())], was, 'the chai had no sugar')[0].it.from).toBe('web');
    expect(carryOver([aiRow(estimate())], was, 'it was a tiramisu from Coles')[0].it.from).toBe('estimate');
  });
});

// "Numero Uno pizza" is sold in several kinds, up to a quarter apart in calories: one tap says which it was.
describe('a product that comes in several kinds', () => {
  const page = (kind: string, kcal: number, grams: number | null, more: object = {}) => ({ name: `La Numero Uno ${kind}`, kind, per100: { ...ENVY, kcal }, url: `https://world.openfoodfacts.org/product/80156730${kcal}`, grams, ...more });
  const KINDS = [page('Margherita', 207, 410), page('Salamino', 245, 440), page('Tonno', 203, null)];
  const three = () => webRow(aiRow(estimate()), found({ product: KINDS[0].name, url: KINDS[0].url, per100: KINDS[0].per100, grams: 410, kinds: KINDS }))!;
  it('keeps them through the cleaning, without those that cannot be true, and never a single one', () => {
    expect(three().it).toMatchObject({ product: 'La Numero Uno Margherita', kinds: [{ kind: 'Margherita', grams: 410 }, { kind: 'Salamino' }, { kind: 'Tonno', grams: null }] });
    expect(found({ kinds: [KINDS[0], page('x', 4000, 1), page('y', 200, 1, { url: 'http://x' })] }).kinds).toBeUndefined();
    expect(estimate({ kinds: KINDS }).kinds).toBeUndefined();
  });
  it('takes the numbers and the pack of the one that was tapped', () => {
    const r = kindRow(three(), 1)!;
    expect([r.g, Math.round(val(rowVec(r), 'kcal')), r.it.product, r.it.url]).toEqual([440, 1078, KINDS[1].name, KINDS[1].url]);
    expect(kindRow(r, 2)!.g).toBe(440); // this one does not say what its pack holds
    expect(kindRow(r, 0)!.g).toBe(410); // and back
    expect(kindRow(r, 7)).toBeNull();
  });
  it('leaves the amount and the name the person set, and takes the place of numbers they had typed', () => {
    const was = three();
    setRowGrams(was, 205);
    was.name = 'Pizza night';
    setRowValue(was, 'kcal', 1);
    const r = kindRow(was, 1)!;
    expect([r.g, r.name, Math.round(val(rowVec(r), 'kcal'))]).toEqual([205, 'Pizza night', 502]);
  });
});

describe('an answer that comes in parts', () => {
  const enc = new TextEncoder();
  const parts = (...p: string[]) => new Response(new ReadableStream({ start: (c) => (p.forEach((x) => c.enqueue(enc.encode(x))), c.close()) }), { headers: { 'Content-Type': 'text/event-stream' } });
  const ask = async (res: Response, more?: Found) => {
    let body: Record<string, unknown> = {};
    const t = testerTransport('https://x/ai-food', 'anon', 'code', (async (_u: string, i: RequestInit) => ((body = JSON.parse(String(i.body))), res)) as typeof fetch);
    const r = await t({ text: 'Aldi tiramisu' }, more);
    await new Promise((x) => setTimeout(x, 0));
    return { r, body };
  };
  const meal = `data: ${JSON.stringify({ items: [guess], note: '', left: 9, web: [0] })}\n\n`,
    late = `data: ${JSON.stringify({ i: 0, item: { ...guess, from: 'web', per100: ENVY, url } })}\n\n`;
  it('gives the meal first, then each food found online, then says it is done', async () => {
    const got: Parameters<Found>[0][] = [];
    // A part can end anywhere, in the middle of a word too.
    const { r, body } = await ask(parts(meal.slice(0, 30), meal.slice(30) + late.slice(0, 9), late.slice(9)), (x) => got.push(x));
    expect(r).toMatchObject({ left: 9, web: [0], items: [{ name: 'Tiramisu', from: 'estimate' }] });
    expect(got).toMatchObject([{ i: 0, item: { from: 'web', url } }, null]);
    expect(body.web).toBe(true);
  });
  it('is not asked for where nothing would be done with it: a photo of a label', async () => {
    const { body } = await ask(new Response(JSON.stringify({ items: [guess], note: '' })));
    expect(body).toEqual({ text: 'Aldi tiramisu' });
  });
  it('drops a part it cannot believe, and one that breaks off says it is done', async () => {
    const got: unknown[] = [];
    await ask(parts(meal, `data: ${JSON.stringify({ i: 0, item: { ...guess, from: 'web', per100: ENVY, url: 'http://x' } })}\n\n`, late.slice(0, 40)), (x) => got.push(x));
    expect(got).toEqual([null]);
  });
  it('that has no meal in it is an error with words, as any other', async () => {
    await expect(ask(parts('data: '), () => {})).rejects.toBeInstanceOf(AiError);
  });
});
