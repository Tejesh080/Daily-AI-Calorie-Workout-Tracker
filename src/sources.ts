// Everyday foods with a lot of one vitamin or mineral, for the page of a nutrient (src/views/nutrition.ts). Which ones come first is
// worked out from the food database, for the amount one person has at one time, and never written down here: this is only the list of
// foods to look among, what a kitchen or a shop in India has. Whether a food is veg comes from its veg mark (src/vegmark.ts).
import { namedFoods, type Food } from './foods';
import { OUT } from './leaveout';
import { microAmount, type Diet, type NKey } from './nutrients';
import { vegMark } from './vegmark';

/** The food's name in the database, the grams of it one person has, and what it is called here. */
export const EVERYDAY: readonly [name: string, g: number, called: string][] = [
  ['Milk, whole', 258, 'Milk'],
  ['Yogurt, whole milk, plain', 150, 'Curd'],
  ['Paneer', 50, 'Paneer'],
  ['Buttermilk', 258, 'Buttermilk'],
  ['Ragi roti (finger millet)', 72, 'Ragi roti'],
  ['Chapati/Roti', 72, 'Roti'],
  ['Bajra roti (pearl millet)', 72, 'Bajra roti'],
  ['Jowar roti (sorghum)', 72, 'Jowar roti'],
  ['Rice, brown, cooked, no added fat', 195, 'Brown rice, cooked'],
  ['Dal tadka (toor dal), home style', 150, 'Toor dal, cooked'],
  ['Moong dal (yellow), home style', 150, 'Moong dal, cooked'],
  ['Lentils, from dried, no added fat', 180, 'Masoor dal, cooked'],
  ['Rajma (kidney bean curry), home style', 250, 'Rajma'],
  ['Chole (chickpea curry), home style', 250, 'Chole'],
  ['Tofu, raw, firm, prepared with calcium sulfate', 125, 'Tofu'],
  ['Roasted chana (chickpeas)', 30, 'Roasted chana'],
  ['Peanuts, roasted, unsalted', 30, 'Peanuts'],
  ['Almonds, unsalted', 24, 'Almonds'],
  ['Walnuts, excluding honey roasted', 30, 'Walnuts'],
  ['Cashews, unsalted', 30, 'Cashews'],
  ['Sesame seeds', 16, 'Sesame seeds'],
  ['Flax seeds', 10.5, 'Flax seeds'],
  ['Pumpkin seeds, unsalted', 30, 'Pumpkin seeds'],
  ['Sunflower seeds, plain, unsalted', 30, 'Sunflower seeds'],
  ['Spinach, fresh, cooked, no added fat', 180, 'Spinach (palak), cooked'],
  ['Palak Paneer', 200, 'Palak paneer'],
  ['Amaranth leaves, cooked, boiled, drained, without salt', 132, 'Chaulai leaves, cooked'],
  ['Drumstick leaves, cooked, boiled, drained, without salt', 42, 'Drumstick leaves, cooked'],
  ['Broccoli, fresh, cooked, no added fat', 100, 'Broccoli, cooked'],
  ['Cauliflower, fresh, cooked, no added fat', 130, 'Cauliflower, cooked'],
  ['Cabbage, cooked, boiled, drained, without salt', 150, 'Cabbage, cooked'],
  ['Carrots, raw', 60, 'Carrot'],
  ['Peppers, raw, NFS', 120, 'Capsicum'],
  ['Tomatoes, raw', 120, 'Tomatoes'],
  ['Potato, boiled, NFS', 170, 'Boiled potato'],
  ['Sweet potato, baked, no added fat', 150, 'Sweet potato, cooked'],
  ['Pumpkin, cooked', 230, 'Pumpkin (kaddu), cooked'],
  ['Okra, fresh, cooked, no added fat', 160, 'Bhindi, cooked'],
  ['Green peas, frozen, cooked, no added fat', 160, 'Green peas, cooked'],
  ['Mushrooms, fresh, cooked, no added fat', 100, 'Mushrooms, cooked'],
  ['Guava, raw', 100, 'Guava'],
  ['Orange, raw', 154, 'Orange'],
  ['Papaya, raw', 150, 'Papaya'],
  ['Mango, raw', 210, 'Mango'],
  ['Banana, raw', 126, 'Banana'],
  ['Kiwi fruit, raw', 75, 'Kiwi'],
  ['Oats, raw', 40, 'Oats'],
  ['Egg, whole, boiled or poached', 100, 'Boiled eggs'],
  ['Chicken breast, baked, broiled, or roasted, skin not eaten, from raw', 120, 'Chicken breast, cooked'],
  ['Fish curry (Machli curry)', 254, 'Fish curry'],
  ['Fish, salmon, baked or broiled', 140, 'Salmon, cooked'],
  ['Fish, sardines, canned', 75, 'Sardines, canned'],
  ['Fish, tuna, canned', 75, 'Tuna, canned'],
  ['Mutton yakhni', 232, 'Mutton yakhni'],
];
/** Below this part of a day's target a food is no source worth naming. */
const LEAST = 0.08;
/** What grows under the ground, and mushrooms, which Jain food leaves out. */
const NOT_JAIN = /potato|carrot|mushroom/i;
const NAMES = EVERYDAY.map((e) => e[0]);
const EATEN: Record<Diet, string> = { veg: 'v', jain: 'v', egg: 've', nonveg: 'ven' };

export interface Source {
  f: Food;
  g: number;
  called: string;
  /** How much of a day's target this amount gives, in whole per cent. */
  pct: number;
}
/** The everyday foods that give the most of a nutrient, best first, among those this person eats. None while the database is not read. */
export function sourcesOf(key: NKey | 'omega3', target: number, diet: Diet, out: readonly string[] = [], most = 5): Source[] {
  const db = namedFoods(NAMES),
    no = OUT.filter((o) => out.includes(o.k));
  return EVERYDAY.flatMap(([name, g, called]): Source[] => {
    const f = db.get(name),
      mark = f && vegMark(f);
    if (!f || !mark || !EATEN[diet].includes(mark)) return [];
    // A dish says itself whether it has onion or garlic in it; a plain food is told by its name.
    if (diet === 'jain' && (NOT_JAIN.test(name) || ((f.src === 'i' || f.src === 'r') && !f.jain))) return [];
    if (no.some((o) => o.has.test(called) || o.has.test(name))) return [];
    const part = ((microAmount(f.v, key) / 100) * g) / target;
    return part >= LEAST ? [{ f, g, called, pct: Math.floor(part * 100) }] : [];
  })
    .sort((a, b) => b.pct - a.pct)
    .slice(0, most);
}
