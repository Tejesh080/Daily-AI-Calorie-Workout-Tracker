import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { amountSaid, chipText, defaultGrams, getFood, search, setDB, stepAmount, type Food } from '../src/foods';
import { mendServing, plainPortions, servingName, severalOf, type Portion } from '../src/portions';
import { cleanFood } from '../src/state';
import { asParts, portionName } from '../src/util';

/* The food database was built with 40 letters of each portion's name, so 139 of them end in the middle of a note or a word, and
   a name that long is wider than the sheet: with 44 foods on a 360 px phone the amount screen could be pushed sideways. */
describe('a portion cut off at 40 letters', () => {
  it('loses the note that never ends', () => {
    expect(portionName('1 leg (Sum of drumstick+thigh+back meat ')).toBe('1 leg');
    expect(portionName('7 sausages (drained contents from can, n')).toBe('7 sausages');
    expect(portionName('5 crackers, regular size, round (1 servi')).toBe('5 crackers, regular size, round');
    expect(portionName('3 oz with bone, cooked (yield after bone')).toBe('3 oz with bone, cooked');
    expect(portionName('1 potato large (3" to 4-1/4" dia.')).toBe('1 potato large');
  });
  it('loses the word it stops in, back to the last comma or bracket when there is one', () => {
    expect(portionName('1 can drained solids, bone and skin remo')).toBe('1 can drained solids');
    expect(portionName('1 microwavable tub, regular size, prepar')).toBe('1 microwavable tub, regular size');
    expect(portionName('1 bottle (16.9 fl oz) filled with tap wa')).toBe('1 bottle (16.9 fl oz)');
    expect(portionName("1 Jenny's Cuisine Fruit and Nut Snack Ba")).toBe("1 Jenny's Cuisine Fruit and Nut Snack");
    expect(portionName('1 fl oz assumed specific gravity of hone')).toBe('1 fl oz assumed specific gravity');
    expect(portionName('1 large rectangular piece or 2 squares o')).toBe('1 large rectangular piece or 2 squares');
    // cut between two words: every word is whole
    expect(portionName('1 regular or small piece/slice, 1 layer ')).toBe('1 regular or small piece/slice, 1 layer');
  });
  it('has no stray comma or spaces inside its brackets', () => {
    expect(portionName('1 cup,')).toBe('1 cup');
    expect(portionName('1 serving ( 3 oz )')).toBe('1 serving (3 oz)');
  });
  it('stays as it is when it is whole', () => {
    for (const l of ['1 cup', '1 roti (36 g)', '1/4 cup, raw (equivalent to 1 large egg)', '1 serving medium 21 fl oz,  without ice', '1 bowl (150 g)', '1 Swanson Salisbury Steak Dinner (11 oz)', '1 serving (3 heaping tsp or 1 envelope)', '(', ''])
      expect(portionName(l), l).toBe(l);
  });
  it('is whole for every food of the database, and never there twice', () => {
    const all = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
    let n = 0;
    for (const f of all) {
      const seen = new Set<string>();
      for (const [l, g] of f.portions) {
        n++;
        expect(l.trim().length, f.name).toBeGreaterThan(2);
        if (/\([^)]*$|[\s,(]$|\s(of|with|to|or|and)$/.test(l)) throw new Error(`"${l}" of ${f.name} is cut off`);
        if (seen.has(`${l}|${g}`)) throw new Error(`"${l}" is there twice for ${f.name}`);
        seen.add(`${l}|${g}`);
      }
    }
    expect(n).toBeGreaterThan(25000);
    const leg = all.find((f) => f.name === 'Chicken, broilers or fryers, leg, meat only, cooked, roasted')!;
    expect(getFood(leg.id)!.portions.map(([l]) => l)).toContain('1 leg');
  });
  it('is mended in a food already saved on the phone too', () => {
    const f = cleanFood({ id: 1, name: 'Chicken leg', src: 's', v: [174, 24], portions: [['1 leg (Sum of drumstick+thigh+back meat ', 199], ['3 oz', 85]] })!;
    expect(f.portions).toEqual([['1 leg', 199], ['85 g', 85]]);
  });
});

/* The US table counts in ounces and in words of its own ("1 fl oz (with ice)", "1 piece, cooked, excluding refuse (yield"), and a
   third of its foods offered "3 oz" as the usual amount. The first amount is also what the + in the search list logs: for juice and
   cola that was one fluid ounce, 11 calories. */
describe('the amounts of a US food', () => {
  const all = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
  const us = all.filter((f) => f.src === 'f' || f.src === 's');
  const of = (name: string) => all.find((f) => f.name === name)!;
  const said = (name: string, portions: Portion[], kcal = 100) => plainPortions({ name, src: 'f', v: [kcal], portions });
  const kcal = (f: Food) => ((f.v[0] ?? 0) * defaultGrams(f)) / 100;

  it('are grams, millilitres, glasses, spoons and pieces, never ounces, inches or codes', () => {
    const table = /["=#]|\b(oz|lbs?|NFS|NS|NLEA|refuse|yields?|dia|approx\w*|inch(es)?|quart|includes?|label|pkg|tbsp|tsp|item|units?|each|reconstituted|packed)\b|\bfl\b|\d\.\d|^0 |^[a-z]*,|\(\)| {2}/i,
      twice = /\b([a-z]{3,}) \1\b/i;
    const bad = us.flatMap((f) => f.portions.filter(([l]) => table.test(l) || !/^(\d|½|¼|¾|from |about |enough |skin of |juice of |topping of )/.test(l) || twice.test(l) || l.length > 60).map(([l]) => `${l} (${f.name})`));
    expect(bad).toEqual([]);
  });
  it('are never empty, never say the same twice, and weigh something', () => {
    const raw = new Map((JSON.parse(readFileSync('public/foods.json', 'utf8')).f as [number, string, string, number[], Portion[]][]).map((r) => [r[0], r[4]]));
    for (const f of us) {
      if (!f.portions.length && raw.get(f.id as number)!.length) throw new Error(`${f.name} has no amount left`);
      if (new Set(f.portions.map(([l]) => l)).size !== f.portions.length) throw new Error(`${f.name}: ${JSON.stringify(f.portions)}`);
      if (f.portions.some(([, g]) => !(g > 0))) throw new Error(`${f.name}: ${JSON.stringify(f.portions)}`);
    }
  });
  it('stay as they are when a saved copy is read again', () => {
    for (const f of us) {
      const again = plainPortions(f);
      if (JSON.stringify(again) !== JSON.stringify(f.portions)) throw new Error(`${f.name}: ${JSON.stringify(f.portions)} became ${JSON.stringify(again)}`);
    }
    // One saved with four of its amounts, as recent foods are.
    const four = { ...of('Orange juice, 100%, NFS'), portions: of('Orange juice, 100%, NFS').portions.slice(0, 4) };
    expect(cleanFood(four)!.portions).toEqual(four.portions);
  });
  it('says an ounce as the weight a kitchen scale shows', () => {
    expect(said('Paneer', [['1 oz', 28.35], ['3 oz', 85], ['1 lb', 453.6]])).toEqual([['30 g', 30], ['85 g', 85], ['450 g', 450]]);
    // The grams of the table count where the ounces are of something else.
    expect(said('Pasta', [['2 oz', 128]])).toEqual([['1 serving', 128]]);
    expect(said('Barley', [['1 oz, dry, yields', 110]])).toEqual([['from 30 g dry', 116]]);
  });
  it('offers a drink by the glass, not by the fluid ounce', () => {
    for (const name of ['Orange juice, 100%, NFS', 'Soft drink, cola', 'Milk, whole']) {
      expect(of(name).portions[0][0], name).toBe('1 glass (250 ml)');
      expect(of(name).portions[0][1], name).toBeGreaterThan(245);
      expect(of(name).portions.map(([l]) => l), name).not.toContain('1 cup (240 ml)');
    }
    expect(of('Alcoholic beverage, wine, table, red').portions.map(([l]) => l)).toContain('1 glass (150 ml)');
    expect(of('Lemon juice, raw').portions.map(([l]) => l)).toContain('1 tablespoon');
    // An American medium is half a litre, so it says so, and a cup comes first.
    expect(of('Coffee, Latte').portions.slice(0, 2)).toEqual([['1 cup (240 ml)', 240], ['1 medium drink (480 ml)', 480]]);
  });
  it('offers first what one person has at one time', () => {
    const drinks = /(drink|beverage|beer|water|cider|soda|shake|tea|coffee|juice|milk|carbonated)/i;
    const large = us.filter((f) => !drinks.test(f.name) && defaultGrams(f) > 500 && !/bowl|meal|dinner/i.test(f.portions[0][0]));
    expect(large.map((f) => `${f.name}: ${f.portions[0]}`)).toEqual([]);
    // Rich food is not eaten by the cup.
    for (const name of ['Cheese, Cheddar', 'Chia seeds', 'Mixed nuts, NFS', 'Lentils, raw', 'Cream, heavy', 'Wheat flour, whole-grain (Includes foods for USDA\'s Food Distribution Program)'])
      expect(kcal(of(name)), `${name}: ${of(name).portions[0]}`).toBeLessThan(200);
    expect(of('Chia seeds').portions[0]).toEqual(['1 tablespoon', 10.5]);
    // A cup of a cooked dish is a plate of it.
    expect(of('Macaroni or noodles with cheese').portions[0][0]).toBe('1 cup');
    expect(of('Pizza, cheese, from frozen, thin crust').portions[0][0]).toBe('1 piece');
  });
  it('tells two amounts of one name apart', () => {
    expect(of('Yogurt, whole milk, plain').portions).toEqual(expect.arrayContaining([['1 container', 170], ['1 small container', 113]]));
  });
  it('are put into words when the food is looked at, and are a plain field to everything else', () => {
    const fresh = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')))[0];
    expect(Object.keys(fresh)).toContain('portions');
    expect(Object.getOwnPropertyDescriptor(fresh, 'portions')!.get).toBeTypeOf('function');
    const copy = { ...fresh };
    expect(Object.getOwnPropertyDescriptor(copy, 'portions')!.value).toEqual(fresh.portions);
    expect(JSON.parse(JSON.stringify(fresh)).portions).toEqual(fresh.portions);
    expect(Object.getOwnPropertyDescriptor(fresh, 'portions')!.get).toBeUndefined();
  });
  it('gives an Indian dish the table has no amount for one of its kind: pickle by the spoon, lassi by the glass', () => {
    // 245 of them had none, so one tap logged 100 g of garam masala, of mango pickle or of mayonnaise (775 calories).
    const usual = (name: string) => of(name).portions.map((x) => x.join(' '));
    expect(usual('Mango pickle (Aam ka achaar)')).toEqual(['1 tablespoon 20']);
    expect(usual('Garam masala')).toEqual(['1 teaspoon 2']);
    expect(usual('Mayonnaise')).toEqual(['1 tablespoon 20']);
    expect(usual('Sweet Lassi (Meethi lassi)')).toEqual(['1 glass (250 ml) 250']);
    expect(usual('Rasgulla')).toEqual(['1 piece 50']);
    expect(usual('Butter chicken')).toEqual(['1 bowl 200']);
    expect(usual('Vegetable cutlet')).toEqual(['1 cutlet 110']);
    expect(usual('Papad')).toEqual(['1 papad 10']);
    const without = all.filter((f) => f.src === 'i' && !f.portions.length).map((f) => f.name);
    expect(without).toEqual([]);
    const none = new Set((JSON.parse(readFileSync('public/foods.json', 'utf8')).f as [number, string, string, unknown, Portion[]][]).filter((r) => r[2] === 'i' && !r[4].length).map((r) => r[1]));
    expect(all.filter((f) => f.src === 'i' && none.has(f.name) && kcal(f) > 750).map((f) => f.name)).toEqual([]);
  });
  it('counts a dish of cooked rice, dal or poha as it stands on the plate, not dry', () => {
    // The book had 300 to 370 calories in 100 g of these: their cooking water was not in the recipe.
    for (const [name, most] of [['Poha', 200], ['Sprouts upma', 150], ['Maa chaane ki dal', 100], ['Navratan pulao', 180], ['Boondi raita', 200], ['Tamarind rice (Chintapandu pulihora/Puliyodharai/Puli sadam/Huli anna)', 200]] as const)
      expect(of(name).v[0], name).toBeLessThan(most);
    // A serving keeps the calories it had.
    expect(kcal(of('Tamarind rice (Chintapandu pulihora/Puliyodharai/Puli sadam/Huli anna)'))).toBeCloseTo(477, -1);
    expect(kcal(of('Poha'))).toBeCloseTo(162, -1);
  });
  it('starts with what one person has: a glass of wine, a scoop of ice cream, a spoon of peanut butter', () => {
    expect(of('Wine, red').portions[0]).toEqual(['1 glass (150 ml)', 152]);
    expect(of('Wine, red').portions.map(([l]) => l)).not.toContain('1 glass');
    expect(of('Ice cream, NFS').portions[0][1]).toBe(120);
    expect(of('Peanut butter').portions[0]).toEqual(['1 tablespoon', 16]);
    expect(of('Soft drink, root beer').portions[0][0]).not.toMatch(/child/);
    expect(of('Cream, light').portions[0][0]).toBe('2 tablespoons');
    // 30 ml is a measure for spirits, not for a cocktail.
    expect(of('Whiskey').portions[0][0]).toBe('30 ml');
    expect(of('Vodka and cola').portions.map(([l]) => l)).toEqual(['1 drink']);
  });
  it('leaves the person’s own foods and the Indian ones that have amounts alone', () => {
    const p: Portion[] = [['1 oz', 28.35], ['1 plate', 200]];
    for (const src of ['u', 'o', 'n', 'r']) expect(plainPortions({ name: 'My pickle', src, v: [100], portions: [] })).toEqual([]);
    for (const src of ['u', 'o', 'i', 'n', 'r']) expect(plainPortions({ name: 'Poha', src, v: [100], portions: p })).toBe(p);
    expect(search('idli')[0].portions[0][0]).toBe('1 idli');
  });
});

describe('a weight on its own', () => {
  const f = { portions: [['85 g', 85], ['1 fillet', 140]] as Portion[] };
  it('is said once on its button', () => {
    expect(chipText('85 g', 85)).toBe('85\u00a0g');
    expect(chipText('1 fillet', 140)).toBe('1 fillet <small>140 g</small>');
    expect(chipText('1 bowl (150 g)', 150)).toBe('1 bowl <small>150 g</small>');
    expect(chipText('1 glass (250 ml)', 258)).toBe('1 glass (250\u00a0ml) <small>258 g</small>');
  });
  it('is not something to count: no "2 × 85 g", and − and + go by round grams', () => {
    expect(amountSaid(f, 170)).toBe('170 g');
    expect(amountSaid(f, 280)).toBe('2 fillets (280 g)');
    expect(stepAmount(f, 85, 1)).toBe(95);
    expect(stepAmount(f, 140, 1)).toBe(280);
  });
});

/* "Paneer, 8 × cube (120 g)" read like a line of the database. */
describe('several of a thing', () => {
  const all = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
  it('is said as people say it', () => {
    const said: [number, string, string][] = [
      [8, 'cube', '8 cubes'],
      [2, 'chapati', '2 chapatis'],
      [3, 'cutlet', '3 cutlets'],
      [2, 'glass', '2 glasses'],
      [2, 'sandwich', '2 sandwiches'],
      [2, 'patty', '2 patties'],
      [2, 'tray', '2 trays'],
      [4, 'leaf', '4 leaves'],
      [2, 'potato', '2 potatoes'],
      [2, 'whole fish', '2 whole fish'],
      [2, 'egg white', '2 egg whites'],
      [2, 'large egg', '2 large eggs'],
      // A size by itself is all the table has.
      [2, 'large', '2 large'],
      [2, 'extra large (10 cm wide)', '2 extra large (10 cm wide)'],
      // What comes after the thing stays as it is.
      [2, 'cup, diced', '2 cups, diced'],
      [2, 'slice of a large pizza', '2 slices of a large pizza'],
      [2, 'glass with ice', '2 glasses with ice'],
      [2, 'cup spaghetti', '2 cups spaghetti'],
      [2, 'sub (15 cm long)', '2 subs (15 cm long)'],
      [2, 'can or bottle', '2 cans or bottles'],
      [2, 'small or medium bag', '2 small or medium bags'],
      [2, 'cup chopped or diced', '2 cups chopped or diced'],
      [2, 'pig in blanket', '2 pigs in blanket'],
      [2, 'foot', '2 feet'],
      [2, 'sweetpotato', '2 sweetpotatoes'],
      // Amounts that are already several.
      [3, '10 strips', '30 strips'],
      [2, '2 tablespoons', '4 tablespoons'],
    ];
    for (const [n, label, out] of said) expect(severalOf(n, label), label).toBe(out);
  });
  // The owner, 26 December 2026: "completely eliminate option of 1/2, 3/4 all such silly measurements. Just leave the grams".
  it('is never offered in parts of something: that is a weight, for every food there is', () => {
    const parts = all.flatMap((f) => f.portions.filter(([l]) => asParts(l)).map(([l]) => `${f.name}: ${l}`));
    expect(parts).toEqual([]);
    expect(plainPortions({ name: 'Carrots', src: 'f', v: [41], portions: [['0.5 cup slices', 61], ['1 cup slices', 122]] })).toEqual([['60 g', 60], ['1 cup, sliced', 122]]);
  });
  it('of a food kept from before is a weight too, on its button and in a list', () => {
    const f = { portions: [['½ cup', 60], ['half the pack', 205]] as Portion[] };
    expect([amountSaid(f, 60), amountSaid(f, 205), chipText('½ cup', 60), chipText('1/3 pack', 40)]).toEqual(['60 g', '205 g', '60\u00a0g', '40\u00a0g']);
  });
  it('gives the millilitres of all of them', () => {
    expect(severalOf(2, 'glass (250 ml)')).toBe('2 glasses (500 ml)');
    expect(severalOf(3, 'can or bottle (470 ml)')).toBe('3 cans or bottles (1,410 ml)');
    const milk = { portions: [['1 glass (250 ml)', 258], ['1 sub (15 cm long)', 200]] as Portion[] };
    expect(amountSaid(milk, 516)).toBe('2 glasses (500 ml)');
    expect(amountSaid(milk, 400)).toBe('2 subs (15 cm long, 400 g)');
    // One of it as well: a food eaten before said "212 g" beside others that said "1 bowl".
    expect(amountSaid(milk, 258)).toBe('1 glass (250 ml)');
    expect(amountSaid({ portions: [['1 cheela (212 g)', 212]] }, 212)).toBe('1 cheela (212 g)');
  });
  it('keeps to "2 × ..." where it cannot tell', () => {
    for (const l of ['1/3 pack', '1¼ cups', '10–12 nuts', 'juice of 1 lemon', 'slices', 'pack (2 cups)', 'roast whole', 'burrito cooked', 'thigh bone and skin removed', "McDonald's Big Mac", 'Nabisco Chips Ahoy!', '4 tablespoons or 1 sachet', '4 tablespoons (¼ cup)', 'रोटी'])
      expect(severalOf(2, l), l).toBe('2 × ' + l);
  });
  it('is a word for every food there is', () => {
    const odd: string[] = [];
    for (const f of all)
      for (const [l, g] of f.portions) {
        const t = amountSaid(f, g * 2);
        if (/^\d+ [^×]*(sss|[^aeiou]ys\b|sheses|[^f]fs\b)/.test(t) || /\) \(|\(\(|1 g\b.*1 g\b/.test(t)) odd.push(`${l} → ${t}`);
      }
    expect(odd).toEqual([]);
  });
});

describe('a long chip', () => {
  it('goes on two lines inside the sheet, not out of its side', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.chips\.wrapc>\.chip\{[^}]*max-width:100%/);
  });
});

// The owner's snack of 26 December 2026 read "1 serving (1 portion (160 g)) 160 g".
describe('one serving of a scanned product', () => {
  it.each([
    ['1 portion (160 g)', '1 serving'],
    ['160 g', '1 serving'],
    ['', '1 serving'],
    ['1 serving (30g)', '1 serving'],
    ['0.5 PORTION (100 g)', '1 serving'],
    ['2 biscuits (25 g)', '2 biscuits'],
    ['25 g (2 biscuits)', '2 biscuits'],
    ['1 bottle (330 ml)', '1 bottle'],
    ['250ml', '1 serving'],
    ['3/4 cup (55 g)', '1 serving'], // the grams stand beside it
  ])('%s reads %s', (size, said) => expect(servingName(size)).toBe(said));
  it('is mended where it was saved in the old way', () => {
    expect(mendServing('1 serving (1 portion (160 g))')).toBe('1 serving');
    expect(mendServing('1 serving (2 biscuits (25 g)')).toBe('2 biscuits'); // cut at 20 letters
    expect(mendServing('1 serving')).toBe('1 serving');
    expect(mendServing('1 bowl (200 g)')).toBe('1 bowl (200 g)');
  });
});

// + on "Potato chips" logged one chip, on popcorn one kernel of 0.2 g: 99 foods began with a crumb (26 December 2026).
describe('the amount a + logs is never one crumb', () => {
  const first = (q: string, name: RegExp) => {
    const f = search(q).find((x) => name.test(x.name))!;
    return { f, label: f.portions[0][0], kcal: (f.portions[0][1] * (f.v[0] ?? 0)) / 100 };
  };
  it.each([
    ['potato chips', /^Potato chips, plain$/],
    ['french fries', /^Potato, french fries, NFS$/],
    ['popcorn', /^Popcorn, ready-to-eat, plain$/],
    ['roasted peanuts', /^Peanuts, dry roasted, unsalted$/],
    ['crackers', /^Crackers, water$/],
    ['pretzels', /^Pretzels, hard, plain, unsalted$/],
  ])('%s', (q, name) => {
    const { kcal } = first(q, name);
    expect(kcal).toBeGreaterThan(40);
    expect(kcal).toBeLessThan(330);
  });
  it('still offers the one chip, and leaves what is used by the clove or the spoon', () => {
    expect(first('potato chips', /^Potato chips, plain$/).f.portions.some(([l]) => l === '1 chip')).toBe(true);
    expect(first('garlic', /^Garlic, raw$/).label).toBe('1 clove');
    expect(first('brown sugar', /^Sugar, brown$/).label).toBe('1 teaspoon');
    expect(first('olives', /^Olives, black$/).label).toBe('1 olive');
  });
});
