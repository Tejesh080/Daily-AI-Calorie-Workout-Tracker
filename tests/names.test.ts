import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { entryName, search, setDB, type Food } from '../src/foods';
import { listNames, plainName, shortName, shownName } from '../src/names';

// The database names foods for the people who measured them: "Yogurt, Greek, nonfat milk, plain", "Rice, cooked, NFS",
// "Potato parantha/paratha (Aloo ka parantha/paratha)". The app shows what people call them.
const raw = JSON.parse(readFileSync('public/foods.json', 'utf8'));
let foods: Food[];
beforeAll(() => {
  foods = setDB(raw);
});

const US: [string, string][] = [
  ['Rice, white, cooked, no added fat', 'White rice, cooked, no added fat'],
  ['Rice, cooked, NFS', 'Cooked rice'],
  ['Yogurt, Greek, nonfat milk, plain', 'Greek yogurt, fat free, plain'],
  ['Yogurt, whole milk, plain', 'Curd (plain yogurt), whole milk'],
  ['Milk, low fat (1%)', 'Low fat milk (1%)'],
  ['Milk, dry, whole, with added vitamin D', 'Whole milk powder, with added vitamin D'],
  ['Egg, whole, boiled or poached', 'Egg, boiled or poached'],
  ['Egg, white, cooked, NS as to fat', 'Cooked egg white'],
  ['Banana, raw', 'Banana'],
  ['Onions, raw', 'Onions, raw'],
  ['Bean sprouts, cooked', 'Cooked bean sprouts'],
  ['Fish, salmon, raw', 'Salmon, raw'],
  ['Nuts, almonds, dry roasted, with salt added', 'Almonds, dry roasted, with salt added'],
  ['Bread, naan', 'Naan'],
  ['Bread, whole wheat', 'Whole wheat bread'],
  ['Cheese, cottage, lowfat, 2% milkfat', 'Cottage cheese, low fat, 2% milkfat'],
  ['Butter, Clarified butter (ghee)', 'Ghee (clarified butter)'],
  ['Soft drink, cola, diet', 'Cola, diet'],
  ['Alcoholic beverage, distilled, vodka, 80 proof', 'Vodka, 40% alcohol'],
  ['Chicken breast, baked, broiled, or roasted, skin not eaten, from raw', 'Chicken breast, baked, grilled or roasted, without skin'],
  ['Beef, ground, 80% lean meat / 20% fat, loaf, cooked, baked', 'Minced beef, 80% lean meat / 20% fat, loaf, baked'],
  ['Shrimp, dried', 'Prawns, dried'],
  ['Shrimp salad', 'Prawn salad'],
  ['Cereal, fruit rings', 'Fruit rings cereal'],
  ['Cereal, corn flakes, plain', 'Corn flakes, plain'],
  ['Cereals, CREAM OF WHEAT, instant, dry', 'Cream of Wheat, instant, dry'],
  ['Egg omelet or scrambled egg, with cheese, NS as to fat', 'Omelette or scrambled egg, with cheese'],
  // Kept: these say something, or are plain already.
  ['Pizza, no cheese, thin crust', 'Pizza, no cheese, thin crust'],
  ['Chai (tea with milk and sugar)', 'Chai (tea with milk and sugar)'],
  ['Brussels sprouts, cooked', 'Cooked Brussels sprouts'],
];
const INDIAN: [string, string][] = [
  ['Potato parantha/paratha (Aloo ka parantha/paratha)', 'Potato paratha (aloo ka paratha)'],
  ['Fish pakora/pakoda', 'Fish pakora'],
  ['Semolina idli (Suji/Rava idli)', 'Semolina idli (rava idli)'],
  ['Chapati/Roti', 'Roti (chapati)'],
  ['Curd rice (Dahi bhaat/Dahi chawal/ Perugu annam/Daddojanam/Thayir saadam)', 'Curd rice (dahi bhaat or dahi chawal)'],
  ['Prawn curry (with coconut) (Jhinga curry)', 'Prawn curry, with coconut (jhinga curry)'],
  ['Plain khitchdi (Plain khichri/khichdi)', 'Plain khichdi'],
  ['Masala dosa', 'Masala dosa'],
];

describe('foods are called what people call them', () => {
  it.each(US)('%s: %s', (from, to) => expect(plainName(from, 173424)).toBe(to));
  it.each(INDIAN)('%s: %s', (from, to) => expect(plainName(from, 'i-ASC001')).toBe(to));

  it('writes a dish as any other food: "Paneer, palak Paneer and roti" stood on Saved', () => {
    for (const [name, said] of [['Palak Paneer', 'Palak paneer'], ['Kadhai Paneer', 'Kadhai paneer'], ['Sweet Lassi (Meethi lassi)', 'Sweet lassi (meethi lassi)'], ['Ghiya/Lauki Kofta Curry', 'Lauki kofta curry'], ['Gulab Jamun with khoya', 'Gulab jamun with khoya'], ['Hariyali Fish Tikka', 'Hariyali fish tikka']])
      expect(shownName(foods.find((f) => f.name === name)!), name).toBe(said);
    const palak = shownName(foods.find((f) => f.name === 'Palak Paneer')!);
    expect(listNames(['Paneer', palak, 'Roti'])).toBe('Paneer, palak paneer and roti');
  });
  it('has no notes of the laboratory, no half brackets and nothing left hanging, for every food in the database', () => {
    const odd = foods.map((f) => [f.name, shownName(f)]).filter(([, n]) => !n || /\bNFS\b|NS as to|separable|\(\)|,\s*,| {2}|^[\s,a-z]|[\s,]$/.test(n));
    expect(odd).toEqual([]);
    const brackets = (s: string) => s.split('(').length - s.split(')').length;
    expect(foods.filter((f) => brackets(f.name) === 0 && brackets(shownName(f)) !== 0).map((f) => f.name)).toEqual([]);
  });

  it('gives the same name for a name that is plain already', () => {
    const twice = foods.map((f) => [shownName(f), plainName(shownName(f), f.id)]).filter(([a, b]) => a !== b);
    expect(twice).toEqual([]);
  });

  it('leaves the names people gave: their own foods, barcodes, AI foods, plan meals and calories only', () => {
    for (const id of ['u-1', 'o-8901', 'ai-3', 'off-8901', null, undefined]) expect(plainName('Rice, white, my way', id)).toBe('Rice, white, my way');
  });

  it('never leaves out what was changed by hand: an entry renamed after it was logged keeps its own name', () => {
    const f = foods.find((x) => x.name === 'Rice, white, cooked, no added fat')!;
    expect(entryName({ name: f.name, fid: f.id })).toBe('White rice, cooked, no added fat');
    expect(entryName({ name: 'Rice, white, from the canteen', fid: f.id })).toBe('Rice, white, from the canteen');
    expect(entryName({ name: 'Rajma with 2 rotis', fid: null })).toBe('Rajma with 2 rotis');
  });
});

describe('search with everyday names', () => {
  const names = (q: string, n = 12) => search(q, [], [], n).map(shownName);
  it('never lists two foods that read the same', () => {
    for (const q of ['cheese', 'chicken', 'yogurt', 'soup', 'chocolate', 'pie', 'bread', 'egg', 'wine', 'oil']) {
      const n = search(q, [], [], 40).map((f) => shownName(f).toLowerCase());
      expect(n.filter((x, i) => n.indexOf(x) !== i), q).toEqual([]);
    }
  });
  it('still finds a food by the words of the database', () => {
    expect(names('chicken breast broiled')[0]).toMatch(/^Chicken breast/);
    expect(names('shrimp')[0]).toMatch(/^Prawn/);
  });
  it('finds what the new names say', () => {
    expect(names('grilled chicken breast').length).toBeGreaterThan(3);
    expect(names('chicken breast without skin')[0]).toMatch(/without skin/);
    expect(names('skinless chicken breast')[0]).toMatch(/without skin/);
    expect(names('chilli').some((n) => /^Chilli/.test(n))).toBe(true);
    expect(names('omelette')[0]).toMatch(/omelette/i);
  });
  it('knows the drinks by the names on the bottle', () => {
    for (const q of ['coke', 'coca cola', 'pepsi', 'thums up']) expect(names(q)[0], q).toBe('Cola');
    expect(names('diet coke')[0]).toBe('Cola, diet');
    for (const q of ['sprite', '7up', 'limca']) expect(names(q)[0], q).toMatch(/lemon/i);
    expect(names('fanta')[0]).toBe('Orange soda');
    expect(names('whey protein')[0]).toBe('Whey protein powder');
  });
});

describe('several foods in one line', () => {
  it('says only the food, and joins them as people do', () => {
    expect(shortName('Greek yogurt, low fat, plain')).toBe('Greek yogurt');
    expect(shortName('Chai (tea with milk and sugar)')).toBe('Chai');
    expect(shortName('Dal, rice and salad')).toBe('Dal');
    expect(listNames(['Dal tadka (toor dal), home style', 'Roti (chapati)', 'Cucumber raita (kheere ka raita)'])).toBe('Dal tadka, roti and cucumber raita');
    expect(listNames(['Greek yogurt, low fat, plain', 'Cooked bean sprouts'])).toBe('Greek yogurt and cooked bean sprouts');
    expect(listNames(['Banana', 'Banana'])).toBe('Banana');
    expect(listNames([])).toBe('');
  });
});

// The databank weighed the egg and the pasta with the water they were boiled in: 45 calories for 100 g of egg.
describe('foods weighed with their cooking water are left out', () => {
  it('has one boiled egg, with the calories of an egg', () => {
    expect(foods.filter((f) => /^(Boiled egg|Classic italian pasta)/.test(f.name))).toEqual([]);
    const egg = search('boiled egg', [], [], 1)[0];
    expect(shownName(egg)).toBe('Egg, boiled or poached');
    expect(egg.v[0]).toBeGreaterThan(130);
    expect(search('ubla anda', [], [], 1)[0]?.id).toBe(egg.id);
  });
});
