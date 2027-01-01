import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiRow, rowVec } from '../src/ai';
import { setDB } from '../src/foods';
import { val, type NKey } from '../src/nutrients';
import { SYSTEM_PROMPT, readMeal, saidIn, sanitizeReply, toLookUp, type AiItem, type AiReply } from '../supabase/functions/ai-food/sanitize';

// The owner, 23 December 2026: "I've logged from description, they are not accurate from the product description I told".
// A number the person gives is right, whatever the AI makes of the food.
setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));
const PIZZA = { name: 'Numero Uno Pizza', search: 'numero uno pizza', portion: '1 pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, satfat: 12, sugar: 8, fibre: 5, sodium: 1800, from: 'estimate', packaged: true, confidence: 'medium' };
/** The meal as it leaves the server, for these words and this answer of the model. */
const read = async (text: string, items: object[], image?: string) => (await readMeal(text, image, async () => JSON.stringify({ items, note: '' }))) as AiReply;
const nums = (it: AiItem) => [it.kcal, it.protein, it.carbs, it.fat];
/** What the numbers of a food come to in calories: 4 a gram of protein or carbs, 9 of fat. */
const energy = (it: AiItem) => 4 * it.protein + 4 * it.carbs + 9 * it.fat;

describe('the numbers in a description', () => {
  it.each([
    ['Numero Uno pizza 900 calories 40g protein', { kcal: 900, protein: 40 }],
    ['Numero Uno pizza, 900 kcal and 40 g of protein', { kcal: 900, protein: 40 }],
    ['Numero Uno pizza. It has 900 cal, protein 40 g', { kcal: 900, protein: 40 }],
    ['pizza 410g: calories 900, protein: 40g, carbs: 96g, fat: 27g', { kcal: 900, protein: 40, carbs: 96, fat: 27 }],
    ['pizza 40g protein 96g carbs 27g fat 900 calories', { kcal: 900, protein: 40, carbs: 96, fat: 27 }],
    ['protein 40g carbs 96g fat 27g', { protein: 40, carbs: 96, fat: 27 }],
    ['1 pizza of 1,200 calories', { kcal: 1200 }],
    ['1 scoop whey 30 g, 120 calories, 24 grams protein', { kcal: 120, protein: 24 }],
    ['Amul high protein lassi 250 ml 15,5 g protein', { protein: 15.5 }],
    ['about 900 calories', { kcal: 900 }],
    ['1 protein shake, 24 g protein', { protein: 24 }],
    ['1 protein shake 160 calories', { kcal: 160 }],
    ['150g fat free curd 68 calories', { kcal: 68 }],
    ['1 protein bar with 20 g protein and 200 calories', { kcal: 200, protein: 20 }],
    ['low fat 200g curd, fat 3 g', { fat: 3 }],
    ['whey with 24 g of protein in milk', { protein: 24 }],
  ])('are read from "%s"', (text, want) => expect(saidIn(text)).toEqual(want));
  it.each([
    'Numero Uno pizza',
    '410 g pizza',
    '2 rotis 240 calories', // each, or both?
    'two protein bars, 200 calories',
    '200 calories per 100 g',
    '200 calories each',
    'half a pizza of 900 calories',
    'pizza, not 800 calories',
    'pizza 800 calories. It was 900 calories',
    'something under 300 calories',
    '3 x 100 calories',
    'pizza 410g protein 40g', // 410 g of what?
    'pizza 900 calories protein 40 carbs 96 fat 27',
    '7 Up 330 ml 140 calories',
    '900 kJ',
    // A word in the name of a food is no number the person gave (audit, 31 December 2026: 1 g of protein, 150 g and 200 g of fat).
    '1 protein shake',
    '1 protein bar',
    '150g fat free curd',
    'low fat 200g curd',
    'curd low fat 200 g',
    'high protein 200 g paneer',
    '30 g protein powder in water',
    'whey protein 30 g',
    '250 ml high protein 250 ml milk',
    '1 low calorie 200 ml drink',
    '50 g carb smart bread',
    'pizza protein 40',
  ])('are left to the AI when they can mean something else: "%s"', (text) => expect(saidIn(text)).toEqual({}));
});

describe('a food the person gave numbers for', () => {
  it('has exactly those, and the rest is made to fit them', async () => {
    const { items } = await read('Numero Uno pizza 900 calories 40 g protein', [PIZZA]);
    expect([items[0].kcal, items[0].protein]).toEqual([900, 40]);
    expect(items[0].said).toEqual(['kcal', 'protein']);
    expect(Math.abs(energy(items[0]) - 900)).toBeLessThan(6);
    // fat and its saturated part move together, and so do carbs and sugar
    expect(items[0].satfat! / items[0].fat).toBeCloseTo(12 / 28, 1);
    expect(items[0].sugar! / items[0].carbs).toBeCloseTo(8 / 96, 1);
    expect(items[0]).toMatchObject({ sodium: 1800, grams: 350 });
  });
  it('is left as it is when the AI took them as given', async () => {
    const { items } = await read('Numero Uno pizza 900 calories 40 g protein', [{ ...PIZZA, kcal: 900, protein: 40, carbs: 102, fat: 36, said: ['kcal', 'protein'] }]);
    expect(nums(items[0])).toEqual([900, 40, 102, 36]);
  });
  it('gets the calories of the protein that was added when only protein was given', async () => {
    const { items } = await read('Numero Uno pizza, 46 g protein', [PIZZA]);
    expect(nums(items[0])).toEqual([840, 46, 96, 28]);
  });
  it('keeps the numbers of the AI where its name has the word in it', async () => {
    const curd = { name: 'Fat free curd', search: 'curd, fat free', grams: 150, kcal: 68, protein: 6.5, carbs: 9.3, fat: 0.3 };
    expect(nums((await read('150g fat free curd', [curd])).items[0])).toEqual([68, 6.5, 9.3, 0.3]);
    const shake = { name: 'Protein shake', search: 'protein shake', grams: 300, kcal: 160, protein: 24, carbs: 9, fat: 3 };
    expect(nums((await read('1 protein shake', [shake])).items[0])).toEqual([160, 24, 9, 3]);
  });
  it('is not touched where the numbers cannot be true for it, came off a label, or there are several foods', async () => {
    expect(nums((await read('pizza 9000 calories', [PIZZA])).items[0])).toEqual([800, 36, 96, 28]);
    const label = { ...PIZZA, from: 'label', per100: { kcal: 207, protein: 10, carbs: 24, fat: 7.5 } };
    expect((await read('pizza 900 calories, from the label', [label])).items[0].kcal).toBe(800);
    expect((await read('pizza 900 calories and a Coke', [PIZZA, { name: 'Coke', grams: 330, kcal: 139 }])).items.map((x) => x.kcal)).toEqual([800, 139]);
  });
  it('is asked for in the same words, and one per 100 g counts as a label', () => {
    expect(SYSTEM_PROMPT).toMatch(/Numbers the user gives.*exactly/);
    expect(SYSTEM_PROMPT).toContain('"said":["kcal","protein"]');
    expect(SYSTEM_PROMPT).toMatch(/per 100 g.*"label"/);
  });
});

describe('what the AI says was given', () => {
  it('counts for each food of a meal, and only where the words speak of it', async () => {
    const roti = { name: 'Roti', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, said: ['kcal'] },
      dal = { name: 'Dal', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, said: ['kcal', 'protein', 'colour', 7] };
    const { items } = await read('2 rotis of 120 calories each and dal', [roti, dal]);
    expect(items.map((x) => x.said)).toEqual([['kcal'], ['kcal']]); // nothing was said about protein
    expect((await read('2 rotis and dal', [roti, dal])).items.map((x) => x.said)).toEqual([undefined, undefined]);
  });
  it('is kept when the app cleans the answer once more', () => {
    const it = sanitizeReply({ items: [{ ...PIZZA, said: ['kcal'] }], note: '' })!.items[0];
    expect(sanitizeReply({ items: [it], note: '' })!.items[0].said).toEqual(['kcal']);
  });
  it('is never replaced: not by a food of the database, and not by a page online', () => {
    const banana = sanitizeReply({ items: [{ name: 'Banana', search: 'banana', grams: 118, kcal: 110, protein: 1, carbs: 25, fat: 1 }], note: '' })!.items[0];
    expect(aiRow(banana).use).toBe('food');
    const said = aiRow({ ...banana, said: ['kcal'] });
    expect(said.use).toBe('ai');
    expect((['kcal', 'protein'] as NKey[]).map((k) => Math.round(val(rowVec(said), k)))).toEqual([110, 1]);
    const pizza = sanitizeReply({ items: [PIZZA], note: '' })!.items[0];
    expect(toLookUp([pizza])).toEqual([0]);
    expect(toLookUp([{ ...pizza, said: ['kcal'] }])).toEqual([]);
  });
});
