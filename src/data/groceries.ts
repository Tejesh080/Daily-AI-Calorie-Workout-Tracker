import { PLAN_FOODS, type PlanMeal } from './plan';
import type { ShopItem } from './shop';
import { num } from '../util';
import type { Diet } from '../nutrients';

// The weekly grocery list worked out from the meal plan, for rupee (India) lists.
// Plan meals are cooked dishes, so each dish is turned into what you buy raw: cooked dal back to dry dal,
// rice to raw rice, roti to atta, a paneer curry to paneer plus vegetables and oil. These are kitchen
// estimates, rounded up to sensible amounts; every price can be changed on the Shop screen.

export interface Grocery {
  id: string;
  name: string;
  store: string;
  product: string;
  /** Typical price in rupees for one unit (per kg, per litre, per dozen or per egg). Checked November 2026. */
  price: number;
  unit: 'kg' | 'L' | 'dozen' | 'egg';
  /** Grams in one unit, to turn weekly grams into units. */
  grams: number;
}

const g = (id: string, name: string, store: string, product: string, price: number, unit: Grocery['unit'], grams: number): Grocery => ({ id, name, store, product, price, unit, grams });

export const GROCERIES: Record<string, Grocery> = Object.fromEntries(
  [
    g('atta', 'Whole wheat atta', 'DMart', 'Atta 5 kg bag', 52, 'kg', 1000),
    g('makki', 'Makki atta (maize flour)', 'DMart', 'Makki atta 500 g', 90, 'kg', 1000),
    g('rice', 'Rice', 'DMart', 'Sona masoori or everyday rice', 62, 'kg', 1000),
    g('toor', 'Toor dal and mixed dals', 'DMart', 'Toor, moong and masoor dal', 150, 'kg', 1000),
    g('chana', 'Chana dal and besan', 'DMart', 'Chana dal or besan 1 kg', 100, 'kg', 1000),
    g('whole', 'Rajma, chole and whole moong', 'DMart', 'Dry rajma, kabuli chana, moong', 140, 'kg', 1000),
    g('soya', 'Soya chunks', 'DMart', 'Soya chunks 200 g packs', 250, 'kg', 1000),
    g('soybean', 'Dry soybeans', 'Local kirana', 'Whole soybeans', 110, 'kg', 1000),
    g('paneer', 'Paneer', 'Local kirana', 'Malai paneer 200 g packs', 460, 'kg', 1000),
    g('tofu', 'Firm tofu', 'BigBasket', 'Tofu 200 g packs', 400, 'kg', 1000),
    g('curd', 'Curd (for hung curd, raita and lassi)', 'Local kirana', 'Toned milk curd 1 kg', 90, 'kg', 1000),
    g('milk', 'Toned milk', 'Local kirana', 'Toned milk 1 L pouches', 62, 'L', 1030),
    g('eggs', 'Eggs', 'Local kirana', 'Eggs, sold by the dozen', 8, 'egg', 50),
    g('chicken', 'Chicken breast, boneless', 'Local kirana', 'Boneless breast', 400, 'kg', 1000),
    g('fish', 'Fish (rohu, basa or seer)', 'Local kirana', 'Fillets or curry cut', 300, 'kg', 1000),
    g('mutton', 'Mutton, curry cut', 'Local kirana', 'Mutton or keema', 750, 'kg', 1000),
    g('whey', 'Whey protein', 'BigBasket', 'Whey 1 kg tub', 2400, 'kg', 1000),
    g('oats', 'Oats and dalia', 'DMart', 'Rolled oats 1 kg', 180, 'kg', 1000),
    g('quinoa', 'Quinoa', 'BigBasket', 'Quinoa 500 g', 400, 'kg', 1000),
    g('poha', 'Poha, rava and batter', 'DMart', 'Poha, rava, idli and dosa batter', 75, 'kg', 1000),
    g('veg', 'Vegetables', 'Local kirana', 'Onion, tomato, greens, seasonal sabzi', 50, 'kg', 1000),
    g('fruit', 'Fruit', 'Local kirana', 'Apples, guava, papaya, orange, pomegranate', 140, 'kg', 1000),
    g('banana', 'Bananas', 'Local kirana', 'Bananas, by the dozen', 60, 'dozen', 1200),
    g('nuts', 'Nuts and seeds', 'DMart', 'Almonds, peanuts, walnuts, pumpkin seeds', 900, 'kg', 1000),
    g('oil', 'Cooking oil and ghee', 'DMart', 'Groundnut or mustard oil 1 L', 170, 'L', 920),
  ].map((x) => [x.id, x]),
);

/** Jain meals leave out onion, garlic and root vegetables, so a line whose usual product names them says what to buy instead. */
const JAIN_PRODUCT: Partial<Record<string, string>> = {
  veg: 'Tomato, greens, bhindi, lauki, seasonal sabzi (no onion or roots)',
};

/** What to buy for a grocery line on this diet's plan. */
export const productFor = (gr: Grocery, diet: Diet): string => (diet === 'jain' && JAIN_PRODUCT[gr.id]) || gr.product;

/** What earlier versions of the app wrote on a line, so it is not taken for the person's own words. */
const WAS: Partial<Record<string, string[]>> = { nuts: ['Almonds and peanuts', 'Almonds 250 g, roasted peanuts'] };

/** The words on a plan line: the person's own when they typed some, else the app's of today. */
const ownWords = (id: string, theirs: string, ours: string) => {
  const gr = GROCERIES[id.slice('plan-'.length)];
  return !theirs || [gr?.name, gr?.product, JAIN_PRODUCT[gr?.id], ...(WAS[gr?.id] ?? [])].includes(theirs) ? ours : theirs;
};

type Part = [string, number]; // grocery id, grams bought per gram of the plan food
/**
 * First match wins. Each pattern is matched against the plan food's label. Every dish needs its main ingredients here:
 * `tests/groceries.test.ts` lists them and fails on a dish that is missing one.
 */
const RULES: [RegExp, Part[]][] = [
  // Dishes a general word further down would get wrong come first. "Daliya" is porridge of broken wheat or rava, not
  // dal, and the ones with chana, moong or sprouts named are weighed dry.
  [/^meetha daliya$/, [['oats', 0.1], ['milk', 0.55]]],
  [/^sweet dalia$/, [['oats', 0.25], ['milk', 0.6]]],
  [/^rava daliya$/, [['poha', 0.12], ['milk', 0.8]]],
  [/^dal suji daliya$/, [['poha', 0.15], ['toor', 0.1]]],
  [/^sprouted moong daliya$/, [['oats', 0.15], ['whole', 0.1], ['veg', 0.1], ['oil', 0.04]]],
  [/^namkeen daliya$/, [['oats', 0.55], ['veg', 0.2], ['oil', 0.05]]],
  [/^dalia moong dal$/, [['oats', 0.6], ['toor', 0.35]]],
  [/^seviyan porridge$/, [['poha', 0.12], ['milk', 0.55]]],
  [/^poha with curd$/, [['poha', 0.25], ['curd', 0.65]]],
  [/^poha and roasted chana$/, [['poha', 0.65], ['whole', 0.3]]],
  [/^sprouted moong poha$/, [['poha', 0.3], ['whole', 0.1], ['veg', 0.15], ['oil', 0.06]]],
  [/^sprouts upma$/, [['poha', 0.45], ['whole', 0.2], ['veg', 0.15], ['oil', 0.08]]],
  [/^paneer masala dosa$/, [['poha', 0.55], ['paneer', 0.25], ['veg', 0.15], ['oil', 0.04]]],
  [/^moong dal chilla$/, [['toor', 0.3], ['veg', 0.1], ['oil', 0.05]]],
  [/^dal dhokli$/, [['toor', 0.08], ['atta', 0.08], ['veg', 0.1], ['oil', 0.02]]],
  [/^chana dal pulao$/, [['rice', 0.25], ['chana', 0.08], ['oil', 0.02]]],
  [/^vegetable pulao$/, [['rice', 0.25], ['veg', 0.2], ['oil', 0.03]]],
  [/^quinoa khichdi$/, [['quinoa', 0.12], ['toor', 0.06], ['veg', 0.2], ['oil', 0.02]]],
  [/^makki ki roti$/, [['makki', 0.4], ['oil', 0.12]]],
  [/^soya chunks korma$/, [['soya', 0.08], ['curd', 0.2], ['veg', 0.3], ['oil', 0.07]]],
  // An egg white is 33 g of a 50 g egg.
  [/^egg white$/, [['eggs', 1.52]]],
  [/^boiled egg$/, [['eggs', 1]]],
  [/egg curry|anda|bhurji|omelette|baked eggs|egg in a pepper|deviled egg|beetroot egg/, [['eggs', 0.55], ['veg', 0.3], ['oil', 0.04]]],
  [/^roasted chicken breast$|^roast chicken$/, [['chicken', 1.3], ['oil', 0.02]]],
  [/mutton|keema/, [['mutton', 0.6], ['veg', 0.25], ['oil', 0.05]]],
  [/chicken/, [['chicken', 0.6], ['veg', 0.25], ['oil', 0.05]]],
  [/fish in coconut|fish curry/, [['fish', 0.55], ['veg', 0.15], ['oil', 0.04]]],
  [/fish|prawn|^tuna$/, [['fish', 1.2], ['oil', 0.03]]],
  [/^paneer$/, [['paneer', 1]]],
  [/paneer chilla/, [['paneer', 0.35], ['chana', 0.25], ['oil', 0.05]]],
  [/paneer tikka/, [['paneer', 0.75], ['veg', 0.2], ['oil', 0.03]]],
  [/paneer/, [['paneer', 0.35], ['veg', 0.45], ['oil', 0.05]]],
  [/tofu/, [['tofu', 1]]],
  [/soya chunks|roasted soya|soya seekh/, [['soya', 1]]],
  [/soyabean tikki/, [['soya', 0.3], ['veg', 0.4], ['oil', 0.05]]],
  [/soya matar|soyabean curry/, [['soya', 0.2], ['veg', 0.5], ['oil', 0.04]]],
  [/boiled soybeans/, [['soybean', 0.45]]],
  [/soya roti/, [['atta', 0.6], ['soya', 0.15]]],
  [/hung curd/, [['curd', 2]]],
  [/^curd$|curd dip/, [['curd', 1]]],
  [/lassi|buttermilk/, [['curd', 0.5]]],
  [/raita|curd salad/, [['curd', 0.65], ['veg', 0.3]]],
  [/toned milk/, [['milk', 1]]],
  [/whey/, [['whey', 1]]],
  [/oats|oatmeal/, [['oats', 0.3], ['milk', 0.5]]],
  [/daliy?a/, [['oats', 0.25], ['toor', 0.08], ['veg', 0.2], ['oil', 0.02]]],
  [/khichdi/, [['rice', 0.2], ['toor', 0.12], ['veg', 0.2], ['oil', 0.03]]],
  [/rice|pulao/, [['rice', 0.35], ['oil', 0.02]]],
  [/roti|thepla|khakhra/, [['atta', 0.75], ['oil', 0.02]]],
  [/idli|dosa|uttapam/, [['poha', 0.9], ['oil', 0.02]]],
  [/poha|upma|seviyan/, [['poha', 0.35], ['veg', 0.25], ['oil', 0.05]]],
  [/dahi vada/, [['toor', 0.15], ['curd', 0.5], ['oil', 0.05]]],
  [/handvo/, [['chana', 0.3], ['rice', 0.15], ['veg', 0.2], ['oil', 0.05]]],
  [/besan|chilla|dhokla|pesarattu/, [['chana', 0.45], ['veg', 0.15], ['oil', 0.06]]],
  [/sprout/, [['whole', 0.5], ['veg', 0.3]]],
  [/lobia phali|chaulai|petha|drumstick|\btori\b|sarson leaves|boiled karela|cooked capsicum/, [['veg', 1.1], ['oil', 0.03]]],
  [/rajma|chole|chickpea|lobia|black chana|kabuli|matki|boiled whole moong|boiled urad|boiled val|boiled white beans|boiled butter beans|tuvar lilva/, [['whole', 0.35], ['veg', 0.2], ['oil', 0.03]]],
  [/chana dal/, [['chana', 0.3], ['oil', 0.02]]],
  [/rasam/, [['toor', 0.1], ['veg', 0.2]]],
  [/dal|sambar|dalma|dhansak/, [['toor', 0.3], ['veg', 0.15], ['oil', 0.02]]],
  [/murmura/, [['poha', 0.5], ['whole', 0.3]]],
  [/thoran|aloo|methi|jalfrezi|stir fry|musallam|kakdi|tinde|karela|bharwa|capsicum|gobhi|green peas/, [['veg', 1.1], ['oil', 0.03]]],
  [/almonds|peanuts|walnuts|pumpkin seeds|sesame/, [['nuts', 1]]],
  [/^banana$/, [['banana', 1]]],
  [/apple|orange|guava|papaya|pomegranate|^pear$|watermelon|mango|muskmelon|grapes|kiwi|strawberr/, [['fruit', 1.1]]],
  [/spinach|bhindi|tomato|cucumber|bharta|sabzi|bhujia|matar|stew|saag|avial|foogath|coconut|cauliflower|vadi|cabbage|lauki|gratin|mushroom|salad|broccoli|french beans|pumpkin/, [['veg', 1.1], ['oil', 0.03]]],
];

/** What one gram of a plan food turns into at the shop. Unknown foods fall back to vegetables. */
export function partsFor(id: number | string): Part[] {
  const label = PLAN_FOODS[String(id)]?.l ?? '';
  for (const [re, parts] of RULES) if (re.test(label)) return parts;
  return [['veg', 1]];
}

/** Weekly grams of each grocery for a week of scaled plan days. */
export function weeklyGrams(days: PlanMeal[][]): Map<string, number> {
  const out = new Map<string, number>();
  for (const day of days)
    for (const meal of day)
      for (const [id, grams] of meal.items)
        for (const [gid, f] of partsFor(id)) out.set(gid, (out.get(gid) ?? 0) + grams * f);
  return out;
}

const to3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The week's amount in the grocery's own unit (kilos, litres, dozens or eggs), rounded to what you would weigh or count
 * out. The words on the list and what the line costs both come from this, so the price is always for the amount shown.
 */
export function weekUnits(gr: Grocery, grams: number): number {
  const units = grams / gr.grams;
  if (gr.unit === 'egg') return Math.max(1, Math.round(units));
  if (gr.unit === 'dozen') return to3(Math.max(1, Math.round(units * 12)) / 12);
  const step = grams < 100 ? 10 : grams < 250 ? 25 : 50; // in steps of 50, 123 g became 100 g: a fifth too little
  const r = Math.max(step, Math.round(grams / step) * step) / gr.grams;
  const small = gr.unit === 'L' ? Math.round(r * 100) / 100 : to3(r); // in steps of 10 ml
  return small < 1 ? small : Math.round(r * 4) / 4;
}

/** The weekly amount in words: 6 eggs, 350 g, 1.25 kg. */
export function qtyText(gr: Grocery, grams: number): string {
  const n = weekUnits(gr, grams);
  const count = (c: number, one: string) => `${c} ${one}${c > 1 ? 's' : ''}`;
  if (gr.unit === 'egg') return count(n, 'egg');
  if (gr.unit === 'dozen') return count(Math.round(n * 12), 'banana');
  return n < 1 ? `${Math.round(n * 1000)} ${gr.unit === 'L' ? 'ml' : 'g'}` : `${n} ${gr.unit}`;
}

/** The words an amount can be typed with, for each unit of the list, and how much of that unit each one is. */
const UNIT_WORDS: Record<Grocery['unit'], [RegExp, number][]> = {
  kg: [
    [/^(kg|kgs|kilo|kilos)$/, 1],
    [/^(g|gm|gms|gram|grams)$/, 0.001],
  ],
  L: [
    [/^(l|ltr|litre|litres|liter|liters)$/, 1],
    [/^ml$/, 0.001],
  ],
  dozen: [
    [/^dozens?$/, 1],
    [/^(bananas?)?$/, 1 / 12],
  ],
  egg: [
    [/^(eggs?)?$/, 1],
    [/^dozens?$/, 12],
  ],
};
/**
 * Another amount the person typed for a line of the plan ("1 kg", "750 g", "12 eggs"), in the grocery's own unit, so that
 * the cost follows it. Null when it cannot be read that way ("2 bags"), or when the line is not from the plan.
 */
export function typedUnits(itemId: string, text: string): number | null {
  const gr = itemId.startsWith('plan-') ? GROCERIES[itemId.slice('plan-'.length)] : undefined;
  const [, amount, word] = text.trim().match(/^([\d.,]+)\s*([a-z]*)\.?$/i) ?? [];
  const n = num(amount);
  if (!gr || !n || n <= 0) return null;
  const per = UNIT_WORDS[gr.unit].find(([re]) => re.test(word.toLowerCase()))?.[1];
  return per ? to3(n * per) : null;
}

/** Shop list lines for a week of plan days, in rupees. Ids start with "plan-" so they can be refreshed later. */
export function planShopItems(days: PlanMeal[][], checked: string, diet: Diet): ShopItem[] {
  const grams = weeklyGrams(days);
  return Object.values(GROCERIES)
    .filter((gr) => (grams.get(gr.id) ?? 0) > 0)
    .map((gr) => {
      const gm = grams.get(gr.id)!;
      return {
        id: 'plan-' + gr.id,
        name: gr.name,
        qty: qtyText(gr, gm),
        store: gr.store,
        product: productFor(gr, diet),
        pack: gr.price,
        use: weekUnits(gr, gm),
        unit: gr.unit === 'egg' ? '/egg' : `/${gr.unit}`,
        checked,
      };
    });
}

/** A line worked out from the meal plan, not one the person added. */
export const planLine = (i: ShopItem) => i.id.startsWith('plan-');

/**
 * Puts plan lines into an existing list: plan lines are replaced with fresh amounts but keep any name, price, store or
 * product the user set, also from the last time the line was on the list (`kept`); the user's own lines are left alone.
 * Words the app wrote are refreshed, so a change of diet (or a Jain list built before Jain lines left out onion) gets
 * the right vegetables.
 */
export function mergePlanItems(current: ShopItem[], fresh: ShopItem[], kept: ShopItem[] = []): ShopItem[] {
  const old = new Map([...kept, ...current.filter(planLine)].map((i) => [i.id, i]));
  const merged = fresh.map((f) => {
    const o = old.get(f.id);
    return o ? { ...f, name: ownWords(o.id, o.name, f.name), pack: o.pack ?? f.pack, store: o.store, product: ownWords(o.id, o.product, f.product), checked: o.checked ?? f.checked } : f;
  });
  return [...merged, ...current.filter((i) => !planLine(i))];
}

/**
 * The plan lines not in this week's plan that the person filled in (saving one records the date, `checked`). Mutton is
 * in one week of the four, and its price must still be there when it is back.
 */
export function keptLines(current: ShopItem[], fresh: ShopItem[], kept: ShopItem[] = []): ShopItem[] {
  const now = new Set(fresh.map((f) => f.id));
  return [...new Map([...kept, ...current.filter(planLine)].map((i) => [i.id, i])).values()].filter((i) => !now.has(i.id) && i.checked);
}

/**
 * The kitchen groups the grocery list is shown in (product plan, 21 December 2026): what kind of food it is, not
 * which store sells it. The person's own items come last.
 */
export const KITCHEN_GROUPS: [string, string[]][] = [
  ['Grains and flour', ['atta', 'makki', 'rice', 'oats', 'quinoa', 'poha']],
  ['Dal, beans and soya', ['toor', 'chana', 'whole', 'soya', 'soybean']],
  ['Dairy, eggs and tofu', ['paneer', 'curd', 'milk', 'eggs', 'tofu']],
  ['Meat and fish', ['chicken', 'fish', 'mutton']],
  ['Vegetables', ['veg']],
  ['Fruit', ['fruit', 'banana']],
  ['Nuts, oil and other', ['nuts', 'oil', 'whey']],
];
export const OWN_GROUP = 'Your items';
/** The kitchen group of a list line: plan lines by their grocery, anything else is the person's own. */
export function kitchenGroup(itemId: string): string {
  const gid = itemId.startsWith('plan-') ? itemId.slice('plan-'.length) : '';
  return KITCHEN_GROUPS.find(([, ids]) => ids.includes(gid))?.[0] ?? OWN_GROUP;
}
