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
    ['Boiled egg', 'boiled-eggs'], ['Hard-boiled eggs', 'boiled-eggs'], ['Omelette', 'plain-omelette'], ['Steamed basmati rice', 'rice'], ['Whole wheat roti', 'roti'],
    ['Chapati', 'roti'], ['Plain curd (dahi)', 'curd'], ['Toned milk', 'milk'], ['Masala chai', 'chai'], ['Tea with milk', 'chai'], ['Black coffee', 'black-coffee'],
    ['Greek yogurt, low fat, plain', 'low-fat-hung-curd'], ['Bananas', 'banana'], ['Tomatoes', 'tomato'], ['Raw onion', 'onion'], ['Dal tadka', 'plain-dal'],
    ['Whey protein powder', 'protein-shake-in-water'], ['Whey protein with milk', 'protein-shake-in-toned-milk'], ['Grilled chicken breast', 'roasted-chicken-breast'],
    ['Palak Paneer', 'palak-paneer'], ['Matar paneer with jeera pulao', 'matar-paneer'], ['Chicken curry with rice', 'chicken-curry'], ['Vegetable sandwich', 'veg-sandwich'],
  ]; // prettier-ignore
  for (const [name, k] of want) expect(pic(name), name).toBe(k);
});
it('shows none where the food is another one, or one it does not know', () => {
  for (const name of [
    'Oat milk', 'Coconut milk', 'Almond milk', 'Milk powder', 'Milk cake', 'Banana chips', 'Mango pickle', 'Mango lassi', 'Raw mango', 'Raw banana', 'Orange juice', 'Apple pie',
    'Curd rice', 'Jeera rice', 'Brown rice, cooked', 'Rice cake', 'White rice, raw', 'Potato chips', 'Potato with curd', 'Aloo paratha', 'Tomato soup', 'Ladyfinger', 'Fried okra',
    'Paneer butter masala', 'Paneer tikka masala', 'Egg curry', 'Egg whites', 'Poached egg', 'Raw egg', 'Butter chicken', 'Chicken biryani', 'Peanut butter', 'Soybean oil', 'Tofu',
    'Pasta with cream sauce', 'Pasta with meat sauce', 'Pasta salad', 'Black coffee with milk', 'Cappuccino', 'Iced tea', 'Green tea', 'White bread', 'Masala dosa', 'Rajma curry', '', 'constructor',
  ]) expect(pic(name), name).toBeUndefined(); // prettier-ignore
});
it('never shows meat, fish or egg for a veg food, nor a veg dish for a meal that has them', () => {
  const flesh = /chicken|fish|egg|omelette/;
  const said = /chicken|fish|egg|omelett?e|meat|poultry|seafood|squid|shrimp|prawn|beef|pork|lamb|mutton|turkey|bacon|\bham\b|sausage|tuna|salmon|crab|clam|oyster/i;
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
  for (const f of readdirSync('src/foodpics')) {
    expect(f).toMatch(/^[a-z0-9-]+\.webp$/);
    expect(statSync(`src/foodpics/${f}`).size, f).toBeLessThan(15_000);
  }
});
