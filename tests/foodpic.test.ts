import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { foodPic } from '../src/foodpic';
import { shownName } from '../src/names';

// The picture beside a food that was logged without a photo. A wrong one is worse than none.
const have = new Set(readdirSync('src/foodpics').map((f) => f.replace('.webp', '')));
const pic = (name: string) => foodPic(name, (k) => have.has(k));

it('finds the picture under the names people, the AI and the food list have for a food', () => {
  const want: [string, string][] = [
    ['Protein Pasta with Red Sauce', 'pasta-red-sauce'], ['Penne pasta in tomato sauce', 'pasta-red-sauce'], ['Oats with whey and milk', 'oatmeal-porridge'],
    ['Boiled egg', 'boiled-egg'], ['Hard-boiled eggs', 'boiled-eggs'], ['Omelette', 'plain-omelette'], ['Steamed basmati rice', 'rice'], ['Whole wheat roti', 'roti'],
    ['Chapati', 'roti'], ['Plain curd (dahi)', 'curd'], ['Toned milk', 'milk'], ['Masala chai', 'chai'], ['Tea with milk', 'chai'], ['Black coffee', 'black-coffee'],
    ['Greek yogurt, low fat, plain', 'low-fat-hung-curd'], ['Bananas', 'banana'], ['Tomatoes', 'tomato'], ['Raw onion', 'onion'], ['Dal tadka', 'plain-dal'],
    ['Whey protein powder', 'protein-shake-in-water'], ['Whey protein with milk', 'protein-shake-in-toned-milk'], ['Grilled chicken breast', 'roasted-chicken-breast'],
    ['Palak Paneer', 'palak-paneer'], ['Matar paneer with jeera pulao', 'matar-paneer'], ['Chicken curry with rice', 'chicken-curry'], ['Vegetable sandwich', 'veg-sandwich'],
    ['Butter Chicken', 'butter-chicken'], ['Chicken biryani', 'chicken-biryani'], ['Egg curry with rice', 'egg-curry'], ['Rajma', 'rajma-curry'], ['Boiled rajma', 'plain-rajma'], ['Chole', 'chole'],
    ['Aloo paratha with curd', 'aloo-paratha'], ['Brown rice, cooked', 'brown-rice'], ['Jeera rice', 'jeera-rice'], ['Veg pulao', 'vegetable-pulao'], ['Masala chaas', 'buttermilk'], ['Cappuccino', 'milk-coffee'],
    ['Strawberries', 'strawberries'], ['Peanut butter, smooth', 'peanut-butter'], ['Egg whites', 'egg-white'], ['Milk chocolate', 'chocolate'], ['Corn flakes with milk', 'cornflakes'], ['Moong dal khichdi', 'poshtik-khichdi'],
    ['Pizza, cheese', 'pizza'], ['Idli with sambar', 'idli'], ['Kanda poha', 'poha'], ['Aloo gobi', 'aloo-gobi'], ['Plain dosa', 'dosa'], ['Tofu', 'tofu'], ['Marie biscuit', 'biscuits'],
    ['Jowar roti', 'jowar-roti'], ['Bajra roti with ghee', 'bajra-roti'], ['Ragi roti', 'ragi-roti'], ['Ragi malt', 'ragi-porridge'], ['Jowar roti (sorghum)', 'jowar-roti'], ['Ragi porridge with milk and sugar (ragi malt)', 'ragi-porridge'], ['Ragi porridge with water (ragi java)', 'ragi-porridge'], ['Sabudana khichdi', 'sabudana-khichdi'], ['Roasted makhana', 'makhana'],
    ['Tomato rasam', 'rasam'], ['Masala dosa', 'masala-dosa'], ['Curd rice (dahi chawal)', 'curd-rice'], ['Ven pongal', 'pongal'], ['Mix veg sabzi', 'mixed-vegetable-sabzi'], ['Kadhi pakora', 'kadhi'],
    ['Cucumber raita', 'raita'], ['Mutton curry with rice', 'mutton-curry'], ['Prawn curry (with coconut)', 'prawn-curry'], ['Poori', 'puri'], ['Sweet lassi', 'sweet-lassi'], ['Jeera aloo', 'jeera-aloo'], ['Lauki sabzi (bottle gourd curry), home style', 'lauki-sabzi'], ['Makhana roasted in ghee (fox nuts)', 'makhana'], ['Paneer bhurji, home style', 'paneer-bhurji'],
    // By either of its two names, but one word in brackets says what kind it is.
    ['Spinach paneer (palak paneer)', 'palak-paneer'], ['Fish curry (machli curry)', 'fish-curry'], ['Boiled rice (uble chawal)', 'rice'], ['Semolina dosa (rava dosa)', 'rava-dosa'], ['Chapati or roti, ready-made', 'roti'], ['Pumpkin seeds, unsalted', 'pumpkin-seeds'],
  ]; // prettier-ignore
  for (const [name, k] of want) expect(pic(name), name).toBe(k);
});
it('shows none where the food is another one, or one it does not know', () => {
  for (const name of [
    'Oat milk', 'Coconut milk', 'Almond milk', 'Milk powder', 'Milk cake', 'Banana chips', 'Mango pickle', 'Mango lassi', 'Raw mango', 'Raw banana', 'Orange juice', 'Apple pie',
    'Rajma chawal', 'Dahi vada', 'Vada pav', 'Bhel puri', 'Ragi biscuit', 'Makhana kheer', 'Mixed vegetable pickle', 'Mixed vegetable juice', 'Salted lassi', 'Lauki kheer', 'Potato raita', 'Banana appam', 'Soup (tomato)', 'Whole moong (moong ki dal)', 'Mango pickle (aam ka achaar)', 'Makhana kheer (fox nut pudding)', 'Rice cake', 'White rice, raw', 'Potato with curd', 'Potato bread', 'Tomato soup', 'Sweet potato fries', 'Ladyfinger', 'Fried okra',
    'Paneer butter masala', 'Paneer tikka masala', 'Poached egg', 'Raw egg', 'Mutton biryani', 'Soybean oil', 'Tofu bhurji roll', 'Garlic naan', 'Keema naan', 'Chicken burger', 'Burger', 'Pepperoni pizza', 'Pizza with pepperoni', 'Pizza with ham', 'Egg noodles', 'Chicken noodles', 'Chocolate milk', 'Hot chocolate', 'Chocolate cake', 'Ice cream cake', 'Butter cookies', 'Cheese sauce', 'Cream cheese', 'Date syrup', 'Spinach soup', 'Mushroom soup', 'Keema samosa',
    'Pasta with cream sauce', 'Pasta with meat sauce', 'Pasta salad', 'Black coffee with milk', 'Iced tea', 'Green tea', 'White bread', '', 'constructor',
  ]) expect(pic(name), name).toBeUndefined(); // prettier-ignore
});
it('never shows meat, fish or egg for a veg food, nor a veg dish for a meal that has them', () => {
  const flesh = /chicken|fish|egg|omelette|tuna|mutton|prawn|keema-matar|anda/;
  const said = /chicken|fish|egg|omelett?e|meat|poultry|seafood|squid|shrimp|prawn|beef|pork|lamb|mutton|turkey|bacon|\bham\b|sausage|tuna|salmon|crab|clam|oyster|duck|veal|steak|liver|pepperoni|salami|chorizo|frankfurter|lobster|anchov|sardine|venison|goose|\banda\b|macher|machli/i;
  const { f } = JSON.parse(readFileSync('public/foods.json', 'utf8')) as { f: [number | string, string][] };
  let n = 0;
  for (const [id, name] of f)
    for (const s of [name, shownName({ name, id })]) {
      const k = pic(s);
      if (!k) continue;
      n++;
      // "NS as to fat type" and "animal fat" are how it was cooked, not what is on the plate.
      expect(flesh.test(k), `${s}: ${k}`).toBe(said.test(s));
    }
  expect(n).toBeGreaterThan(300);
});
it('has a small picture of every dish that has a large one, and none that is heavy', () => {
  for (const f of readdirSync('src/dishes').filter((x) => x !== '.gitkeep')) expect(existsSync(`src/foodpics/${f}`), f).toBe(true);
  let all = 0;
  for (const f of readdirSync('src/foodpics')) {
    expect(f).toMatch(/^[a-z0-9-]+\.webp$/);
    const size = statSync(`src/foodpics/${f}`).size;
    expect(size, f).toBeLessThan(17_000); // the see-through ground of a cut-out takes a few KB more (31 December 2026)
    all += size;
  }
  expect(all).toBeLessThan(2.5e6);
});
it('is the food alone, without a ground, so it can lie on any wall (31 December 2026)', () => {
  // The first 30 bytes of a WebP say whether it has see-through parts: a VP8X head with the alpha flag.
  for (const dir of ['src/dishes', 'src/foodpics'])
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.webp'))) {
      const b = readFileSync(`${dir}/${f}`);
      expect(b.toString('latin1', 12, 16), f).toBe('VP8X');
      expect(b[20] & 0x10, f).toBe(0x10);
      expect(b.readUIntLE(24, 3), f).toBe(b.readUIntLE(27, 3)); // a square, so all plates have one size
    }
});
