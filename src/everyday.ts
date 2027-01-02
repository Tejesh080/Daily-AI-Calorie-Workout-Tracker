import { namedFoods, type Food } from './foods';
import { OUT } from './leaveout';
import { shownName } from './names';
import type { Diet } from './nutrients';
import type { Slot } from './state';
import { vegMark } from './vegmark';

// What the log sheet offers at a meal until the person has foods of their own to fill it with: what many people in India have
// then, each with a picture and an amount that is one helping. Nobody is told to eat it, it only saves typing "roti".

/** By their names in the food database (tests/everyday.test.ts looks each one up), the most usual first. */
const MEALS: Record<Slot, readonly string[]> = {
  b: ['Chai (tea with milk and sugar)', 'Poha', 'Idli', 'Egg, whole, boiled or poached', 'Plain parantha/paratha', 'Plain dosa', 'Banana, raw', 'Upma', 'Milk, whole', 'Yogurt, whole milk, plain', 'Almonds, unsalted', 'Apple, raw', 'Papaya, raw'],
  l: ['Chapati/Roti', 'Dal tadka (toor dal), home style', 'Rice, white, cooked, no added fat', 'Yogurt, whole milk, plain', 'Chicken curry', 'Rajma (kidney bean curry), home style', 'Paneer curry', 'Salad, kachumber (cucumber, tomato, onion)', 'Chole (chickpea curry), home style', 'Sambar', 'Raita (cucumber yoghurt)', 'Buttermilk', 'Plain parantha/paratha', 'Banana, raw', 'Papaya, raw', 'Almonds, unsalted'],
  s: ['Chai (tea with milk and sugar)', 'Banana, raw', 'Vegetable samosa', 'Peanuts, roasted, unsalted', 'Apple, raw', 'Egg, whole, boiled or poached', 'Makhana (fox nuts), plain', 'Almonds, unsalted', 'Buttermilk', 'Milk, whole', 'Papaya, raw', 'Yogurt, whole milk, plain'],
  d: ['Chapati/Roti', 'Dal tadka (toor dal), home style', 'Rice, white, cooked, no added fat', 'Palak Paneer', 'Yogurt, whole milk, plain', 'Chicken curry', 'Fish curry (Machli curry)', 'Jeera rice, home style', 'Paneer curry', 'Plain khitchdi (Plain khichri/khichdi)', 'Salad, kachumber (cucumber, tomato, onion)', 'Sambar', 'Raita (cucumber yoghurt)', 'Milk, whole', 'Plain parantha/paratha', 'Banana, raw', 'Papaya, raw'],
};
/** One thing and nothing else, or made without onion, garlic and roots: for these the database has no mark of its own. */
const JAIN = new Set(['Chai (tea with milk and sugar)', 'Banana, raw', 'Milk, whole', 'Yogurt, whole milk, plain', 'Almonds, unsalted', 'Apple, raw', 'Papaya, raw', 'Rice, white, cooked, no added fat', 'Buttermilk', 'Raita (cucumber yoghurt)', 'Makhana (fox nuts), plain', 'Peanuts, roasted, unsalted']);
/** What is in it and its name does not say, for those who leave that out (src/leaveout.ts reads names). */
const HOLDS: Record<string, string> = { 'Chai (tea with milk and sugar)': 'milk', 'Milk, whole': 'milk', 'Raita (cucumber yoghurt)': 'curd', Buttermilk: 'curd' };
export const EVERYDAY_NAMES: readonly string[] = [...new Set(Object.values(MEALS).flat())];

/** Whether someone with this way of eating has it. Only where the app is sure: a food without a mark is offered to nobody who leaves something out. */
function fits(f: Food, diet: Diet): boolean {
  const mark = vegMark(f);
  if (diet === 'nonveg') return true;
  if (diet === 'egg') return mark === 'v' || mark === 'e';
  return mark === 'v' && (diet === 'veg' || !!f.jain || JAIN.has(f.name));
}
/** The everyday foods of a meal for this person, without what they leave out. None until the food database is there. */
export function everyday(slot: Slot, diet: Diet, out: readonly string[] = []): Food[] {
  const by = namedFoods(EVERYDAY_NAMES),
    not = OUT.filter((o) => out.includes(o.k));
  return MEALS[slot].map((n) => by.get(n)).filter((f): f is Food => !!f && fits(f, diet) && !not.some((o) => HOLDS[f.name] === o.k || o.has.test(`${f.name} ${shownName(f)}`)));
}
