import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALIASES, STAPLES, amountSaid, amountStep, portionCount, rewriteQuery, search, findFoods, setDB, stem } from '../src/foods';
import { S, setState } from '../src/app';
import { closestFood, matchFood } from '../src/ai';
import { menu, quarter, saveDish, varied } from '../src/menu';
import { shownName } from '../src/names';
import { SLOTS, defaultState } from '../src/state';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));
const top = (q: string) => search(q)[0]?.name ?? '(nothing)';

describe('everyday words find the food', () => {
  it('understands words the database spells another way', () => {
    expect(top('donut')).toMatch(/doughnut/i);
    expect(top('donuts')).toMatch(/doughnut/i);
    expect(top('icecream')).toMatch(/ice cream/i);
    expect(top('weetbix')).toMatch(/weetabix/i);
    expect(top('vegemite')).toMatch(/yeast extract/i);
  });

  it('understands cafe and takeaway names', () => {
    expect(top('flat white')).toMatch(/latte/i);
    expect(top('long black')).toMatch(/coffee, brewed/i);
    expect(top('black coffee')).toMatch(/coffee, brewed/i);
    expect(top('hot chips')).toMatch(/french fries/i);
    expect(top('chicken schnitzel')).toMatch(/chicken.*breaded/i);
  });

  it('finds french fries for "fries" instead of anything that starts with "fr"', () => {
    expect(top('fries')).toMatch(/french fries/i);
    expect(top('french fries')).toMatch(/french fries/i);
  });

  it('leaves other searches alone', () => {
    expect(rewriteQuery('french toast')).toBe('french toast');
    expect(rewriteQuery('fried rice')).toBe('fried rice');
    expect(rewriteQuery('Flat  White, large')).toBe('latte large');
    expect(top('french toast')).toMatch(/french toast/i);
    expect(top('roti')).toMatch(/roti/i);
  });
});

/* A fresh look at 300 everyday searches (22 December 2026): "cookies" found cooked pasta, "peas" peanuts, "water" watermelon,
   "pineapple" its jam before the fruit, "cola" rum and cola before cola, and "strawberry" no strawberries at all. */
const EVERYDAY = [
  ['orange juice', 'Orange juice, 100%, freshly squeezed'], ['cola', 'Cola'], ['coke', 'Cola'], ['juice', 'Fruit juice'], ['mango juice', 'Mango nectar'],
  ['milk', 'Whole milk (3.25%)'], ['toned milk', 'Whole milk (3.25%)'], ['double toned milk', 'Reduced fat milk (2%)'], ['full cream milk', 'Indian buffalo milk'], ['skimmed milk', 'Fat free milk (skim)'],
  ['tea', 'Hot tea, with milk'], ['chai', 'Chai (tea with milk and sugar)'], ['coffee', 'Brewed coffee'], ['water', 'Water'], ['whisky', 'Whiskey'], ['soda', 'Water, carbonated, plain'], ['nimbu pani', 'Lemonade'],
  ['curd', 'Curd (plain yogurt), whole milk'], ['yogurt', 'Curd (plain yogurt), whole milk'], ['cheese', 'Cheddar cheese'], ['butter', 'Butter'], ['paneer', 'Paneer'], ['egg', 'Egg, boiled or poached'],
  ['rice', 'White rice, cooked, no added fat'], ['fried rice', 'Rice, fried'], ['roti', 'Roti (chapati)'], ['noodles', 'Cooked noodles'], ['toast', 'Whole wheat bread, toasted'], ['cornflakes', 'Corn flakes, plain'], ['muesli', 'Granola or muesli'],
  ['ham', 'Ham'], ['sausage', 'Sausage'], ['prawns', 'Prawns'], ['shrimp', 'Prawns'], ['mutton', 'Mutton, roasted'], ['duck', 'Duck, cooked, with skin'],
  ['pineapple', 'Pineapple'], ['guava', 'Guava'], ['pomegranate', 'Pomegranate'], ['pear', 'Pear'], ['lemon', 'Lemon'], ['kiwi', 'Kiwi'], ['dates', 'Date'],
  ['strawberry', 'Strawberries'], ['strawberries', 'Strawberries'], ['blueberry', 'Blueberries'], ['cherry', 'Cherries'],
  ['peas', 'Green peas, frozen, cooked, no added fat'], ['cabbage', 'Cabbage, raw'], ['garlic', 'Garlic, raw'], ['ginger', 'Ginger, raw'], ['capsicum', 'Capsicum, raw'], ['potato', 'Boiled potato'], ['chips', 'Potato chips, plain'], ['fries', 'French fries, school'],
  ['biscuit', 'Marie biscuit'], ['cookies', 'Cookie'], ['ice cream', 'Ice cream'], ['honey', 'Honey'], ['walnuts', 'Walnuts'], ['nuts', 'Nuts'], ['papad', 'Papad'],
];
describe('the food that was typed comes first', () => {
  const first = (q: string) => shownName(search(q)[0] ?? { name: '(nothing)', id: '' });
  it.each(EVERYDAY)('%s: %s', (q, want) => expect(first(q)).toBe(want));

  it('and what goes by another name in the tables is found too', () => {
    for (const [q, want] of [
      ['chana masala', 'Chole (chickpea curry), home style'], ['paneer butter masala', 'Paneer curry'], ['malai kofta', 'Paneer kofta curry'], ['baingan bharta', 'Brinjal bhartha (baingan ka bhartha)'], ['mutton curry', 'Mutton do piaza'],
      ['momos', 'Dumpling, no meat'], ['veg fried rice', 'Rice, fried, meatless'], ['hakka noodles', 'Chow mein or chop suey, meatless, with noodles'], ['white sauce pasta', 'Pasta with cream sauce, homemade'], ['fish fry', 'Fish, fried'],
      ['aloo tikki', 'Potato patty'], ['boiled chicken', 'Chicken breast, stewed, without skin'], ['bournvita', 'Milk, malted'], ['filter coffee', 'Filter coffee with milk'], ['jaggery', 'Jaggery or brown sugar'], ['dry fruits', 'Trail mix with nuts and fruit'],
    ])
      expect(first(q), q).toBe(want);
  });

  it('millets are found by every name for them, and the roti comes first', () => {
    const jowar = 'Jowar roti (sorghum)', bajra = 'Bajra roti (pearl millet)', ragi = 'Ragi roti (finger millet)', java = 'Ragi porridge with water (ragi java)', malt = 'Ragi porridge with milk and sugar (ragi malt)';
    for (const [q, want] of [
      ['jowar', jowar], ['jowar roti', jowar], ['jowar ki roti', jowar], ['jowar bhakri', jowar], ['bhakri', jowar], ['jolada rotti', jowar],
      ['bajra', bajra], ['bajra roti', bajra], ['bajre ki roti', bajra], ['bajra bhakri', bajra], ['ragi', ragi], ['ragi roti', ragi], ['nachni roti', ragi],
      ['ragi malt', malt], ['ragi java', java], ['ragi ambali', java], ['jowar atta', 'Jowar flour (sorghum)'], ['ragi flour', 'Ragi flour (finger millet)'],
      ['lauki sabzi', 'Lauki sabzi (bottle gourd curry), home style'], ['doodhi', 'Lauki sabzi (bottle gourd curry), home style'], ['jeera aloo', 'Jeera aloo (cumin potatoes), home style'],
      ['makhana', 'Makhana (fox nuts), plain'], ['phool makhana', 'Makhana (fox nuts), plain'], ['roasted makhana', 'Makhana roasted in ghee (fox nuts)'],
      // The everyday foods stay where they were.
      ['flour', 'Whole wheat flour (atta)'], ['roti', 'Roti (chapati)'], ['porridge', 'Maize porridge'], ['malt', 'Malt beverage, includes non-alcoholic beer'],
    ])
      expect(first(q), q).toBe(want);
  });

  // 27 December 2026: of 170 everyday searches, 25 found nothing and some the wrong food ("dairy milk" gave non-dairy milk).
  it('packets and their makers, and the street food of India, are found', () => {
    const glucose = 'Glucose biscuit (Parle-G style)', bhujia = 'Bhujia sev (packet namkeen)', chana = 'Roasted chana (chickpeas)', shawarma = 'Chicken fillet wrap sandwich, grilled, from fast food';
    for (const [q, want] of [
      ['parle-g', glucose], ['parle g', glucose], ['glucose biscuit', glucose], ['good day', 'Butter or sugar cookie'], ['kurkure', 'Corn puffs (Kurkure style)'],
      ['haldiram', bhujia], ['haldiram bhujia', bhujia], ['aloo bhujia', bhujia], ['namkeen', bhujia], ['bhujia', bhujia], ['dairy milk', 'Milk chocolate'], ['cadbury dairy milk', 'Milk chocolate'], ['chocolate', 'Milk chocolate'],
      ['lays', 'Potato chips, plain'], ['amul butter', 'Butter'], ['amul milk', 'Whole milk (3.25%)'], ['mother dairy curd', 'Curd (plain yogurt), whole milk'], ['aashirvaad atta', 'Whole wheat flour (atta)'], ['britannia marie biscuit', 'Marie biscuit'],
      ['hyderabadi biryani', 'Biryani with meat'], ['roasted chana', chana], ['bhuna chana', chana], ['soya chunks', 'Soya chunks, dry'], ['pickle', 'Mango pickle (aam ka achaar)'], ['achar', 'Mango pickle (aam ka achaar)'],
      ['pani puri', 'Pani puri (golgappa), home style'], ['golgappa', 'Pani puri (golgappa), home style'], ['puchka', 'Pani puri (golgappa), home style'], ['misal pav', 'Misal pav, home style'], ['khandvi', 'Khandvi, home style'],
      ['bisi bele bath', 'Bisi bele bath, home style'], ['litti chokha', 'Litti chokha, home style'], ['kathi roll', 'Chicken kathi roll, home style'], ['paneer kathi roll', 'Paneer kaathi roll'], ['frankie', 'Chicken kathi roll, home style'], ['shawarma', shawarma], ['rogan josh', 'Mutton do piaza'],
      // The plain foods stay where they were, and milk that is no milk is still found.
      ['milk', 'Whole milk (3.25%)'], ['non dairy milk', 'Non-dairy milk'], ['puri', 'Puri'], ['biscuit', 'Marie biscuit'], ['chana', 'Chickpeas, cooked, no added fat'], ['chips', 'Potato chips, plain'], ['roti', 'Roti (chapati)'],
    ])
      expect.soft(shownName(findFoods(q)[0] ?? { name: '(nothing)', id: '' }), q).toBe(want);
  });

  // 27 December 2026: a word spelled another way found nothing, or other foods than the word itself.
  it('a word is found however it is spelled, and what was still missing', () => {
    for (const [ways, is] of [['pohe', 'poha'], ['kichdi khichri', 'khichdi'], ['pulav pulaav', 'pulao'], ['laddu laddoo', 'ladoo'], ['daal dhal dahl', 'dal'], ['biriyani briyani', 'biryani'], ['chhole', 'chole'], ['pakoda pakode bhajiya', 'pakora'], ['gud gur', 'jaggery']])
      for (const w of ways.split(' ')) expect.soft(findFoods(w).slice(0, 5).map((f) => f.name), w).toEqual(findFoods(is).slice(0, 5).map((f) => f.name));
    for (const [q, want] of [
      ['bourbon', 'Chocolate cream biscuit (Oreo or Bourbon style)'], ['oreo', 'Chocolate cream biscuit (Oreo or Bourbon style)'], ['5 star', 'Nougat and caramel bar (5 Star style)'], ['kitkat', 'Kit Kat Wafer Bar'],
      ['thayir sadam', 'Curd rice (dahi bhaat or dahi chawal)'], ['nariyal pani', 'Coconut water (liquid from coconuts)'], ['basmati', 'White rice, cooked, no added fat'], ['basmati rice', 'White rice, cooked, no added fat'],
      ['rasam', 'Rasam with tamarind (puli rasam or chintapandu rasam)'], ['pakora', 'Mixed vegetable pakora'], ['besan', 'Besan (gram flour)'], ['maida', 'Maida (white flour)'], ['suji', 'Suji or rava (semolina)'], ['jaggery', 'Jaggery or brown sugar'],
      ['bourbon whiskey', 'Whiskey'],
    ])
      expect.soft(shownName(findFoods(q)[0] ?? { name: '(nothing)', id: '' }), q).toBe(want);
    expect(findFoods('chhole').some((f) => /^Mayonnaise/.test(f.name))).toBe(false);
  });

  it('a word still being typed leads to the everyday food', () => {
    for (const [q, want] of [['pan', 'Paneer'], ['alm', 'Almonds, unsalted'], ['pean', 'Peanuts, roasted, unsalted'], ['waterm', 'Watermelon'], ['straw', 'Strawberries'], ['oatm', 'Oatmeal, regular or quick, made with water, no added fat'], ['biry', 'Biryani with meat']]) expect(first(q), q).toBe(want);
    // A finished word is that word: "gur" is jaggery, not the middle of yogurt.
    expect(first('gur')).toBe('Jaggery or brown sugar');
  });

  it('never puts a table food above the person’s own', () => {
    const mine = { id: 'u-1', name: 'My cola', src: 'u' as const, v: [40], portions: [] };
    expect(search('cola', [mine])[0].id).toBe('u-1');
  });

  it('has only names that are in the tables on its lists', () => {
    const names = new Set((JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')).f as [number, string][]).map((r) => r[1]));
    expect([...Object.keys(ALIASES), ...STAPLES].filter((n) => !names.has(n))).toEqual([]);
  });
});

/* A dish kept from Explore is one of the person's own foods, and its name is a list of foods ("Tofu tikka with roti and
   cooked french beans"). With ten of them kept, "roti", "milk" and "rice" led to a dinner of 600 calories, and rice that
   the AI read took its vitamins from one (25 December 2026). */
describe('with twenty dishes saved from Explore', () => {
  const keep = () => {
    const s = defaultState();
    s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'nonveg' };
    setState(s);
    for (const slot of SLOTS) varied(quarter('protein', [slot]), 5).forEach(saveDish);
    for (const w of ['Paneer bhurji', 'Egg bhurji', 'Poha', 'Chicken curry']) saveDish(menu().find((d) => d.name.startsWith(w))!);
    return S.myFoods;
  };
  it('every everyday word still leads to the plain food', () => {
    const mine = keep();
    expect(mine.length).toBeGreaterThan(20);
    for (const [q, want] of EVERYDAY) expect(shownName(search(q, mine)[0]), q).toBe(want);
  });
  it('a dish is found by the words its name begins with, right under the plain food', () => {
    const mine = keep(),
      at = (q: string) => search(q, mine).findIndex((f) => f.recipe) + 1;
    for (const q of ['paneer', 'poha', 'chicken curry']) expect([at(q)], q).toEqual([2]);
    for (const q of ['paneer bhurji', 'paneer bh', 'egg bhurji']) expect([at(q)], q).toEqual([1]);
  });
  it('one that the person has changed is their own recipe again, and comes first', () => {
    const mine = keep(),
      f = mine.find((x) => x.name.startsWith('Poha'))!;
    delete f.recipe!.dish;
    expect(search('poha', mine)[0]).toBe(f);
  });
  it('the AI and Calories only take vitamins from the plain food', () => {
    const mine = keep();
    for (const q of ['rice', 'roti', 'milk', 'paneer', 'egg', 'poha']) {
      expect(closestFood([q], null, mine, false)?.recipe, q).toBeUndefined();
      const it = { name: q, search: q, grams: 100, kcal: 150, protein: 5, carbs: 20, fat: 5, from: 'estimate' } as never;
      expect(matchFood(it, mine)?.recipe, q).toBeUndefined();
    }
  });
});

describe('short plurals', () => {
  it('keeps enough of a short word to mean something', () => {
    expect(stem('fries')).toBe('frie'); // not "fr", which matched free, fresh, french and fried
    expect(stem('pies')).toBe('pie'); // not "p"
    expect(stem('berries')).toBe('berr');
    expect(stem('curries')).toBe('curr');
    expect(stem('eggs')).toBe('egg');
    expect(stem('cookies')).toBe('cookie'); // as "cook" it found everything cooked
    expect(stem('strawberry')).toBe(stem('strawberries'));
    expect(stem('honey')).toBe('honey');
    expect(stem('fry')).toBe('fry');
    expect(top('pies')).toMatch(/pie/i);
  });
});

describe('near-identical rows', () => {
  it('shows one "eaten out" version of a food, not one for every kind of place', () => {
    const names = search('chicken tenders').map((f) => f.name);
    const out = names.filter((n) => /^Chicken tenders or strips, breaded, from (fast food|restaurant|school lunch|other sources)$/.test(n));
    expect(out).toHaveLength(1);
    expect(names).toContain('Chicken tenders or strips, breaded, from frozen');
  });

  it('keeps every version when the search names the place', () => {
    const names = search('chicken tenders restaurant').map((f) => f.name);
    expect(names).toContain('Chicken tenders or strips, breaded, from restaurant');
  });
});

describe('foods you have logged come first', () => {
  it('ranks a food logged many times above never-eaten rows, and changes nothing without the map', () => {
    const base = search('chicken', [], [], 40);
    const pick = base[10];
    expect(base[0].id).not.toBe(pick.id);
    const used = { [String(pick.id)]: [13, 150, Date.now()] as [number, number, number] };
    expect(search('chicken', [], [], 40, used)[0].id).toBe(pick.id);
    expect(search('chicken', [], [], 40).map((f) => f.id)).toEqual(base.map((f) => f.id));
  });
});

// 220 everyday Indian foods typed the way people write them (26 December 2026): these found nothing, or something else.
describe('Indian foods by the word people type', () => {
  const said = (q: string) => shownName(search(q)[0] ?? ({ name: '(nothing)' } as never));
  it.each([
    ['idly', /^Idli$/],
    ['chapathi', /^Roti \(chapati\)/],
    ['phulka', /^Roti \(chapati\)/],
    ['tandoori roti', /^Roti \(chapati\)/],
    ['butter naan', /^Naan$/],
    ['garlic naan', /^Naan$/],
    ['kadai paneer', /^Kadhai paneer/i],
    ['karahi paneer', /^Kadhai paneer/i],
    ['chola', /^Chole/],
    ['dal fry', /^Dal tadka/],
    ['bhindi', /^Okra/],
    ['bhindi masala', /^Okra/],
    ['cabbage sabzi', /^(Green )?cabbage/i],
    ['tinda', /^Stuffed round gourd/],
    ['karela', /gourd/i],
    ['bhajiya', /pakora/i],
    ['onion bhajiya', /onion pakora/i],
    ['keema', /^Pea keema curry/],
    ['kheer', /^Rice kheer/],
    ['halwa', /^Semolina halwa/],
    ['sheera', /^Semolina halwa/],
    ['chicken biriyani', /biryani with chicken|chicken biryani/i],
    ['haldi doodh', /milk/i],
    ['gud', /^Jaggery/],
    ['aam', /^Mango$/],
    ['kela', /^Banana$/],
    ['seb', /^Apple$/],
    ['papita', /^Papaya/],
    ['anar', /^Pomegranate/],
    ['amrud', /^Guava/],
    ['jamun', /plum/i],
    ['chikoo', /^Sapodilla/],
    ['angoor', /^Grapes/],
    ['tarbooz', /^Watermelon/],
    ['santra', /^Orange/],
    ['sitaphal', /^Sugar.apple/],
    ['badam', /^Almonds/],
    ['kaju', /^Cashew/],
    ['akhrot', /^Walnut/],
    ['khajur', /^Dates/],
    ['anjeer', /^Dried fig|^Figs?, dried/i],
    ['kishmish', /^Raisins/],
    ['kheera', /^Cucumber/],
    ['pyaz', /^Onion/],
    ['tamatar', /^Tomato/],
    ['shakarkandi', /sweet potato/i],
  ])('%s', (q, is) => expect(said(q)).toMatch(is));
  it('keeps the dishes that have the same word in their name', () => {
    expect(said('gulab jamun')).toMatch(/^Gulab jamun/);
    expect(said('gajar ka halwa')).toMatch(/^Carrot halwa/);
    expect(said('makhana kheer')).toMatch(/^Makhana kheer/);
    expect(said('kaju katli')).toMatch(/kaju/i);
    expect(search('kheer').slice(0, 5).map(shownName).join()).not.toMatch(/cucumber/i);
    expect(said('aam panna')).toMatch(/panna/i);
  });
  it('shows both foods of two that are eaten together and are two foods in the tables', () => {
    const both = (q: string) => findFoods(q).slice(0, 2).map(shownName).join(' + ');
    expect(both('rajma chawal')).toMatch(/^Rajma .*\+ .*rice/i);
    expect(both('dal chawal')).toMatch(/dal.*\+ .*rice/i);
    expect(both('kadhi chawal')).toMatch(/kadhi.*\+ .*rice/i);
    expect(both('chole bhature')).toMatch(/^Chole.*\+ Bhatura/);
    expect(both('idli sambar')).toBe('Idli + Sambar');
    expect(both('Bread butter')).toMatch(/bread.*\+ Butter/i);
    expect(both('bread and omelette')).toMatch(/bread.*\+ .*omelette/i);
    // The dish of that name stays itself, and what reads a meal (the AI) never takes the half for the whole.
    expect(both('masala dosa')).toMatch(/^Masala dosa/);
    expect(both('curd rice')).toMatch(/^Curd rice/);
    expect(search('rajma chawal')).toEqual([]);
  });
});

describe('counting in pieces', () => {
  const roti = { portions: [['1 chapati', 36]] as [string, number][] };
  it('says how many pieces an amount is', () => {
    expect(portionCount(roti, 72)).toEqual({ n: 2, label: 'chapati' });
    expect(portionCount(roti, 108.4)).toEqual({ n: 3, label: 'chapati' });
    expect(portionCount({ portions: [['1 bowl (150 g)', 150]] }, 300)).toEqual({ n: 2, label: 'bowl' });
  });
  it('leaves a single portion, a miss and a huge count alone', () => {
    expect(portionCount(roti, 36)).toBeNull();
    expect(portionCount(roti, 80)).toBeNull();
    expect(portionCount(roti, 36 * 21)).toBeNull();
    expect(portionCount({ portions: [] }, 72)).toBeNull();
  });
  it('counts small pieces only when the amount is close to a whole number of them', () => {
    const almond = { portions: [['1 almond', 1.2]] as [string, number][] };
    expect(portionCount(almond, 12)).toEqual({ n: 10, label: 'almond' });
    expect(portionCount(almond, 10)).toBeNull();
  });
  it('words an amount for the list', () => {
    expect(amountSaid(roti, 72)).toBe('2 chapatis (72 g)');
    expect(amountSaid(roti, 80)).toBe('80 g');
  });
  it('steps by the portion only while the amount is a whole number of them', () => {
    expect(amountStep(roti, 72)).toBe(36);
    expect(amountStep(roti, 36)).toBe(36);
    expect(amountStep(roti, 80)).toBe(10);
  });
});
