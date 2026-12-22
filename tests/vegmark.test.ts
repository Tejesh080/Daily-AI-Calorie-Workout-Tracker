import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vegMark } from '../src/vegmark';
import type { Food } from '../src/foods';

type Row = [string | number, string, Food['src'], unknown, unknown, string?];
const rows = (JSON.parse(readFileSync('public/foods.json', 'utf8')) as { f: Row[] }).f;
const foods = rows.map(([, name, src, , , tags]) => ({ name, src, diet: tags?.[0] as Food['diet'] }));
const mark = (name: string) => {
  const f = foods.find((x) => x.name === name);
  if (!f) throw new Error(`No food called ${name}`);
  return vegMark(f);
};
const told = foods.filter((f) => !f.diet);

describe('the veg mark of a food whose data has none', () => {
  it('is on the plain foods of an Indian kitchen, so a marked roti does not make them look non-veg', () => {
    for (const n of [
      'Rice, white, cooked, no added fat', 'Yogurt, whole milk, plain', 'Yogurt, Greek, nonfat milk, plain', 'Milk, whole', 'Milk, fat free (skim)', 'Paneer', 'Ghee, clarified butter',
      'Dal', 'Idli', 'Dosa, plain', 'Upma', 'Sambar, vegetable stew', 'Bread, chappatti or roti', 'Bread, paratha', 'Palak Paneer', 'Papad',
      'Lentils, from dried, no added fat', 'Chickpeas, from canned, no added fat', 'Kidney beans, from canned, no added fat', 'Mung beans, mature seeds, sprouted, cooked, boiled, drained, without salt',
      'Potato, boiled, NFS', 'Banana, raw', 'Apple, raw', 'Oats, raw', 'Olive oil', 'Peanut butter, smooth style, without salt', 'Almonds, unsalted', 'Soy milk, unsweetened', 'Tofu, raw, firm, prepared with calcium sulfate',
      'Nuts, coconut meat, raw', 'Mushrooms, oyster, raw', 'Milk, indian buffalo, fluid', 'Drumstick leaves, raw',
    ]) expect(mark(n), n).toBe('v');
    for (const f of told.filter((x) => x.src === 'r' || x.src === 'n')) {
      const want = /chicken/i.test(f.name) ? 'n' : /^Egg/.test(f.name) ? 'e' : /noodles/.test(f.name) ? undefined : 'v';
      expect(vegMark(f), f.name).toBe(want);
    }
  });

  it('is never green on a name with an animal in it, whatever else it says', () => {
    const green = told.filter((f) => vegMark(f) === 'v').map((f) => f.name);
    expect(green.length).toBeGreaterThan(1900);
    // Coconut meat, goat's milk and oyster mushrooms are what their names say, not what the word alone says.
    const plain = green.map((n) => n.replace(/coconut meat|grated meat|milk, goat|goat milk|mushrooms, oyster|kidney beans?|beans, kidney/gi, ''));
    const animal = /\b(meats?|beef|pork|ham|bacon|lard|tallow|suet|chicken|turkey|duck|goose|lamb|mutton|goat|veal|fish|tuna|salmon|shrimps?|prawns?|crabs?|clams?|oysters?|squid|anchov\w+|gelatine?|eggs?|omelet|mayonnaise|liver|kidney|animal|drippings?|rennet|bone|blood|poultry|frank\w*|sausages?|seafood)\b/i;
    expect(plain.filter((n) => animal.test(n))).toEqual([]);
    // and not on what may be made with egg, lard, gelatine or meat stock without the name saying so
    const maybe = /\b(cakes?|cookies?|pie|pastr\w+|muffins?|pancakes?|waffles?|noodles?|pasta|macaroni|salad|soup|broth|stock|gravy|dressing|refried|marshmallows?|ice cream|candy|candies|jello|pudding|custard|cheese|bread|stuffing|worcestershire|kimchi|fried|flavou?red|restaurant|wine|beer)\b/i;
    const us = told.filter((f) => (f.src === 's' || f.src === 'f') && vegMark(f) === 'v').map((f) => f.name);
    expect(us.filter((n) => maybe.test(n.replace(/bread, (chap|roti|par|puri)\w*|indian pudding|bean curd/gi, '')))).toEqual([]);
    for (const n of ['Beans, baked, canned, plain or vegetarian', 'Refried beans', 'Spanish rice, NFS', 'Banana split', 'Lentils, from dried, fat added']) if (foods.some((f) => f.name === n)) expect(mark(n), n).toBeUndefined();
  });

  it('says egg and non-veg only where the food itself is one', () => {
    expect(mark('Egg, whole, boiled or poached')).toBe('e');
    expect(mark('Egg omelet or scrambled egg, no added fat')).toBe('e');
    expect(mark('Eggplant, raw')).toBe('v');
    for (const n of ['Fish, tuna, canned', 'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw', 'Beef, ground', 'Chicken curry', 'Goat, raw'].filter((x) => foods.some((f) => f.name === x))) expect(mark(n), n).toBe('n');
    const red = told.filter((f) => vegMark(f) === 'n').map((f) => f.name);
    expect(red.filter((n) => /meatless|vegetarian|vegan|imitation|mock|substitute|^duck sauce|^bacon bits|^goat (cheese|milk)|^oyster (crackers|mushrooms)|^\w+ flavou?r/i.test(n))).toEqual([]);
  });

  it('is never guessed for a person’s own food or a scanned pack, and never changed where the data has one', () => {
    expect(vegMark({ name: 'Banana, raw', src: 'u' })).toBeUndefined();
    expect(vegMark({ name: 'Banana, raw', src: 'o' })).toBeUndefined();
    for (const f of foods.filter((x) => x.diet)) expect(vegMark(f)).toBe(f.diet);
  });
});
