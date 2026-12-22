import { NKEYS, type NKey, type NVec } from './nutrients';
import { cut, grams, portionName, sig, timeLimit } from './util';
import { plainName, shownName } from './names';
import type { Est } from './estimate';

/**
 * A food with values per 100 g.
 * src: s = USDA SR Legacy, f = USDA FNDDS (dishes), r = home recipe built from USDA ingredients,
 *      i = Indian recipe from the Indian Nutrient Databank, u = user's own food from a label, o = Open Food Facts (barcode)
 * diet (Indian recipes only): v = veg, e = contains egg, n = non-veg. jain: veg with no onion, garlic, roots, mushroom or honey.
 */
export interface Food {
  id: number | string;
  name: string;
  src: 's' | 'f' | 'r' | 'i' | 'n' | 'u' | 'o';
  v: NVec;
  portions: [string, number][];
  brand?: string;
  diet?: 'v' | 'e' | 'n';
  jain?: boolean;
  /** Nutrients only partly known (a home recipe where some ingredients had no data); v holds the known part. */
  x?: NKey[];
  /** Nutrients estimated from a similar database food (src/estimate.ts), and which food. */
  est?: Est;
  /** For a home recipe: what went into it, so it can be edited later. */
  recipe?: { items: { f: Food; g: number }[]; servings: number; cooked: number | null };
}

/** Where a food's numbers come from, in words anyone can read (the food's sheet; the credits in Settings name the sources in full). */
export const SRC_LABEL: Record<Food['src'], string> = { s: 'US food data', f: 'US food data', r: 'Recipe estimate', i: 'Indian recipe', n: 'Indian food tables', u: 'Yours', o: 'Barcode' };

/** The tag on a search row: USDA and IFCT foods carry none (the source is in the note on the amount screen). */
/**
 * The tag on a search row: only the person's own foods and barcode products. Database foods, Indian recipes included,
 * carry none in the list, where a tag on most rows says nothing; the food's own sheet names its source and the
 * recipe estimate note.
 */
export const rowTag = (f: Pick<Food, 'src'>) => (f.src === 'u' || f.src === 'o' ? `<span class="tag">${SRC_LABEL[f.src]}</span>` : '');

type RawRow = [number | string, string, Food['src'], NVec, [string, number][], string?];
interface Raw { v: number; n: string[]; f: RawRow[] }

let foods: Food[] | null = null;
let staple: boolean[] = [];
let hay: string[] = [];
let byId = new Map<number | string, Food>();
let loading: Promise<Food[]> | null = null;

export const dbReady = () => foods !== null;

export function loadDB(url = 'foods.json'): Promise<Food[]> {
  if (foods) return Promise.resolve(foods);
  if (!loading) {
    loading = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json() as Promise<Raw>;
      })
      .then((raw) => buildDB(raw))
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

const checkColumns = (raw: Raw) => {
  if (raw.n.join() !== NKEYS.join()) throw new Error('foods.json nutrient columns do not match this app version');
};
/** The portions with their names whole (portionName()). Two that then read the same and weigh the same are one. */
function named(portions: Food['portions']): Food['portions'] {
  if (portions.every(([l]) => portionName(l) === l)) return portions;
  const out: Food['portions'] = [];
  for (const [l, g] of portions) {
    const n = portionName(l);
    if (!out.some((p) => p[0] === n && p[1] === g)) out.push([n, g]);
  }
  return out;
}
function toFood([id, name, src, v, portions, tags]: RawRow): Food {
  const f: Food = { id, name, src, v, portions: named(portions) };
  if (tags) {
    f.diet = tags[0] as Food['diet'];
    f.jain = tags.includes('j');
  }
  return f;
}
const hayOf = (f: Food) => ' ' + norm(f.name + (ALIASES[f.name] ? ' ' + ALIASES[f.name] : '')) + ' ';
function commit(fs: Food[], h: string[]) {
  foods = fs;
  hay = h;
  staple = fs.map((f) => STAPLES.has(f.name));
  byId = new Map(fs.map((f) => [f.id, f]));
  return fs;
}

export function setDB(raw: Raw): Food[] {
  checkColumns(raw);
  const fs = raw.f.map(toFood);
  return commit(fs, fs.map(hayOf));
}

/** Lets the page handle a tap or draw a frame before the next slice of work. */
const yieldToMain = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * setDB in slices of `slice` foods with a pause before each, so reading the database on a cheap phone never holds up
 * a tap for long. The new database replaces the old one only once it is whole.
 */
export async function buildDB(raw: Raw, pause: () => Promise<void> = yieldToMain, slice = 1500): Promise<Food[]> {
  checkColumns(raw);
  const fs: Food[] = [],
    h: string[] = [];
  for (let i = 0; i < raw.f.length; i += slice) {
    await pause();
    for (const row of raw.f.slice(i, i + slice)) {
      const f = toFood(row);
      fs.push(f);
      h.push(hayOf(f));
    }
  }
  return commit(fs, h);
}

export const getFood = (id: number | string) => byId.get(id) ?? null;

/**
 * The name to show for something logged. A database food is saved under the database's name and shown under its everyday
 * one (src/names.ts); a name that was typed, or given by the AI, stays as it is.
 */
export function entryName(e: { name: string; fid?: number | string | null }): string {
  const f = e.fid == null ? null : byId.get(e.fid);
  return f && f.name !== e.name ? e.name : plainName(e.name, e.fid);
}

export const norm = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();

/**
 * Other names for a word: Australian and British words for the US terms USDA uses, and Indian names in their
 * common spellings. A search word matches a food if the word itself or any of these alternatives matches.
 */
export const SYN: Record<string, string | string[]> = {
  yoghurt: 'yogurt', dahi: ['yogurt', 'curd'], curd: ['yogurt', 'dahi'], chapati: 'roti', chapathi: 'roti', chappati: 'roti',
  phulka: 'roti', roti: 'chapati', dahl: 'dal', dhal: 'dal', daal: 'dal', capsicum: 'peppers', aubergine: 'eggplant',
  brinjal: 'eggplant', baingan: ['eggplant', 'brinjal'], courgette: 'zucchini', coriander: 'cilantro', mince: 'ground',
  minced: 'ground', prawn: 'shrimp', prawns: 'shrimp', rockmelon: 'cantaloupe', beetroot: 'beets', silverbeet: 'chard',
  biscuit: 'cookie', biscuits: 'cookies', lollies: 'candy', crisps: 'chips', chickpea: ['chickpeas', 'chana', 'channa'],
  chana: ['chickpea', 'channa', 'bengal gram'], channa: ['chickpea', 'chana'], chole: ['channa', 'chana', 'chickpea'],
  rajma: 'rajmah', rajmah: 'rajma', bhindi: ['okra', 'ladyfinger'], ladyfinger: 'okra', palak: 'spinach',
  aloo: 'potato', alu: 'potato', gobi: 'cauliflower', gobhi: 'cauliflower', atta: ['whole wheat flour', 'flour whole'],
  maida: ['refined flour', 'flour white'], besan: ['chickpea flour', 'bengal gram flour'], jeera: 'cumin', haldi: 'turmeric',
  wholemeal: 'whole wheat', porridge: ['oatmeal', 'daliya'], muesli: 'granola', rocket: 'arugula', spud: 'potato',
  spuds: 'potatoes', snowpeas: 'snow peas', tomatoe: 'tomato', tinned: 'canned', tin: 'canned', icing: 'powdered',
  cornflour: 'cornstarch', scone: 'biscuit', mandarin: 'tangerine', kumara: 'sweet potato', pawpaw: 'papaya',
  moong: ['mung', 'green gram'], mung: 'moong', toor: ['tuvar', 'arhar', 'pigeon peas', 'red gram'], tur: ['tuvar', 'arhar', 'pigeon peas'],
  tuvar: ['toor', 'arhar', 'pigeon peas'], arhar: ['toor', 'tuvar', 'pigeon peas'], masoor: ['lentils', 'red lentil'],
  urad: ['black gram', 'urd'], jowar: 'sorghum', bajra: ['pearl millet', 'millet'], ragi: ['finger millet', 'nachni'],
  sooji: ['semolina', 'suji', 'rava'], suji: ['semolina', 'sooji', 'rava'], rava: ['semolina', 'suji', 'sooji'],
  rawa: ['semolina', 'rava'], kurma: 'korma', anda: 'egg', ande: 'egg', murgh: 'chicken', murg: 'chicken',
  machli: 'fish', macchi: 'fish', machhi: 'fish', gosht: 'mutton', keema: ['mince', 'ground'], paratha: 'parantha',
  parantha: 'paratha', khichdi: ['khichri', 'khitchdi'], khichri: ['khichdi', 'khitchdi'], poori: 'puri', puri: 'poori',
  chai: 'tea', chawal: 'rice', bhaat: 'rice', sabji: 'sabzi', subzi: 'sabzi', makhana: ['fox nut', 'lotus seed'],
  // The words src/names.ts shows in place of the American ones.
  grilled: 'broiled', flavour: 'flavor', flavoured: 'flavored', fibre: 'fiber', omelette: 'omelet', chilli: 'chili', chillies: ['chili', 'peppers hot'],
};

/**
 * Everyday names made of several words, or words the plain word matcher gets wrong, rewritten to what the
 * database calls the food before the search runs. Whole words only: "fries" is rewritten, "fried" is not.
 */
const PHRASES: [string, string][] = [
  ['spring onion', 'green onion'],
  ['flat white', 'latte'],
  ['long black', 'coffee brewed'],
  ['black coffee', 'coffee brewed'],
  ['coffee black', 'coffee brewed'],
  ['hot chips', 'french fries'],
  ['french fries', 'french fries'],
  ['fries', 'french fries'],
  ['donuts', 'doughnut'],
  ['donut', 'doughnut'],
  ['icecream', 'ice cream'],
  ['weetbix', 'weetabix'],
  ['weet bix', 'weetabix'],
  ['vegemite', 'yeast extract'],
  ['schnitzel', 'breaded fillet'],
  ['crumpet', 'english muffin'],
  ['crumpets', 'english muffin'],
  ['without skin', 'skin not eaten'],
  ['no skin', 'skin not eaten'],
  ['skinless', 'skin not eaten'],
  ['with skin', 'skin eaten'],
  // Soft drinks by the name on the bottle.
  ['coke zero', 'soft drink cola diet'],
  ['diet coke', 'soft drink cola diet'],
  ['diet pepsi', 'soft drink cola diet'],
  ['coca cola', 'soft drink cola'],
  ['coke', 'soft drink cola'],
  ['pepsi', 'soft drink cola'],
  ['thums up', 'soft drink cola'],
  ['thumbs up', 'soft drink cola'],
  ['7up', 'lemon lime'],
  ['7 up', 'lemon lime'],
  ['limca', 'lemon lime'],
  ['fanta', 'carbonated orange'],
];

/** The search text with everyday phrases swapped for the database's words. */
export function rewriteQuery(q: string): string {
  let t = ` ${norm(q)} `;
  const done: string[] = [];
  // Each phrase is swapped for a marker first, so a replacement is never itself rewritten ("fries" inside "french fries").
  PHRASES.forEach(([from], i) => {
    t = t.split(` ${from} `).join(` @${i}@ `); // the cleaned search text can never contain "@"
    done[i] = PHRASES[i][1];
  });
  return t.replace(/@(\d+)@/g, (_, i: string) => done[+i]).trim();
}

/** Extra search words for everyday foods, so Indian names find the plain food (not shown to the user). */
export const ALIASES: Record<string, string> = {
  'Yogurt, whole milk, plain': 'curd dahi',
  'Yogurt, low fat milk, plain': 'curd dahi low fat',
  'Tea, hot, with milk': 'chai',
  'Hot tea (Garam Chai)': 'chai',
  'Milk, whole': 'doodh',
  'Rice, white, cooked, no added fat': 'chawal bhaat',
  'Egg, whole, boiled or poached': 'anda ubla anda',
  'Nutritional powder mix, whey based, NFS': 'whey protein powder',
  "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)": 'atta',
  'Lentils, from dried, no added fat': 'masoor dal',
  'Mung beans, mature seeds, cooked, boiled, without salt': 'moong dal',
  'Pigeon peas (red gram), mature seeds, cooked, boiled, without salt': 'toor dal arhar dal tuvar dal',
  'Chickpeas, from dried, no added fat': 'chana kabuli chana',
  'Peanuts, roasted, unsalted': 'moongphali groundnut',
  Paneer: 'cottage cheese',
  'Chai (tea with milk and sugar)': 'masala chai',
  'Bread, whole wheat': 'brown bread atta bread',
  'Instant noodles (Maggi style), cooked': 'maggi',
  'Salad, kachumber (cucumber, tomato, onion)': 'kachumber green salad',
  'Potato bonda (Aloo bonda)': 'batata vada',
  Buttermilk: 'chaas chaach mattha',
};

/** Everyday foods that should beat mixed dishes when the search is a single word like 'rice' or 'egg'. */
export const STAPLES = new Set([
  "Rice, white, cooked, no added fat",
  "Rice, brown, cooked, no added fat",
  "Egg, whole, boiled or poached",
  "Egg, whole, fried no added fat",
  "Egg omelet or scrambled egg, no added fat",
  "Egg, whole, raw",
  "Fish, tuna, canned",
  "Fish, salmon, canned",
  "Fish, salmon, baked or broiled",
  "Potato, boiled, NFS",
  "Potato, baked, peel eaten",
  "Chicken breast, baked, broiled, or roasted, skin not eaten, from raw",
  "Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw",
  "Nutritional powder mix, whey based, NFS",
  "Oats, raw",
  "Oatmeal, regular or quick, made with water, no added fat",
  "Milk, low fat (1%)",
  "Milk, whole",
  "Milk, reduced fat (2%)",
  "Milk, fat free (skim)",
  "Banana, raw",
  "Apple, raw",
  "Orange, raw",
  "Bread, whole wheat",
  "Bread, white",
  "Cheese, cottage, low fat",
  "Yogurt, Greek, nonfat milk, plain",
  "Yogurt, whole milk, plain",
  "Lentils, from dried, no added fat",
  "Chickpeas, from canned, no added fat",
  "Kidney beans, from canned, no added fat",
  "Beef, ground",
  "Turkey, ground",
  "Peanut butter, smooth style, without salt",
  "Almonds, unsalted",
  "Peanuts, roasted, unsalted",
  "Cashews, unsalted",
  "Olive oil",
  "Butter, NFS",
  "Ghee, clarified butter",
  "Cheese, Cheddar",
  "Tofu, raw, firm, prepared with calcium sulfate",
  "Pasta, cooked",
  "Quinoa, no added fat",
  "Avocado, raw",
  "Broccoli, fresh, cooked, no added fat",
  "Cauliflower, fresh, cooked, no added fat",
  "Corn, fresh, cooked, no added fat",
  "Green peas, frozen, cooked, no added fat",
  "Sweet potato, baked, no added fat",
  "Spinach, raw",
  "Tomatoes, raw",
  "Onions, raw",
  "Carrots, raw",
  "Cucumber, raw",
  "Peppers, raw, NFS",
  "Mushrooms, raw",
  "Lettuce, raw",
  "Strawberries, raw",
  "Blueberries, raw",
  "Grapes, raw",
  "Mango, raw",
  "Watermelon, raw",
  "Bread, chappatti or roti",
  "Dal",
  "Coffee, brewed",
  "Tea, hot, leaf, black",
  "Sugar, white, granulated or lump",
  "Honey",
  "Paneer",
  "Buttermilk",
  "Chai (tea with milk and sugar)",
  "Dal tadka (toor dal), home style",
  "Moong dal (yellow), home style",
  "Jeera rice, home style",
  "Salad, kachumber (cucumber, tomato, onion)",
  "Tea, hot, with milk",
  "Yogurt, low fat milk, plain",
  "Mung beans, mature seeds, cooked, boiled, without salt",
  "Pigeon peas (red gram), mature seeds, cooked, boiled, without salt",
  "Chickpeas, from dried, no added fat",
  "Chapati/Roti",
  "Plain dosa",
  "Idli",
  "Poha",
  "Plain khitchdi (Plain khichri/khichdi)",
]);

// The user's own and scanned foods beat even a staple matched by name (a staple can gain about 36).
const SRC_BONUS: Record<Food['src'], number> = { u: 40, o: 38, i: 8, n: 8, r: 6, f: 5, s: 0 };

/** Matching is by word prefix, so a rough singular stem lets "eggs", "potatoes" and "berries" match too. */
export const stem = (w: string) =>
  // "berries" becomes "berr", but a short word like "fries" or "pies" only loses its s: cutting "ies" off those
  // left "fr" and "p", which matched almost anything.
  w.length <= 3 ? w : /ies$/.test(w) && w.length > 5 ? w.slice(0, -3) : /(oes|ches|shes)$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w;

/** A word's synonyms. Only the list's own words: "constructor" is a word people can type too. */
const synOf = (w: string) => (Object.prototype.hasOwnProperty.call(SYN, w) ? SYN[w] : undefined);

/** Each query word becomes its alternatives: the stemmed word plus its synonyms. A synonym may be a phrase. */
export function tokens(q: string): string[][] {
  return rewriteQuery(q)
    .split(' ')
    .filter(Boolean)
    .map((w) => {
      const syn = synOf(w) ?? synOf(stem(w)) ?? [];
      const alts = [stem(w), ...(Array.isArray(syn) ? syn : [syn]).map((x) => norm(x).split(' ').map(stem).join(' '))];
      return [...new Set(alts)];
    });
}

const PLACE = /, from (fast food|restaurant|school lunch|school|other sources)$/i;

/** How well one word matches a food's text: 14 for a whole word, 10 for a word start, 2 inside a word, 0 for no match. */
function wordScore(h: string, t: string) {
  const at = h.indexOf(' ' + t);
  if (at >= 0) return h.startsWith(' ' + t + ' ', at) ? 14 : 10;
  return h.includes(t) ? 2 : 0;
}

/**
 * Best score among a query word's alternatives; a phrase alternative needs all its words.
 * A match through a synonym counts for 70% of a match on the word itself, so "rajma" prefers rajma curry over
 * plain kidney beans. Returns [score, alternative, matched the word itself].
 */
function groupScore(h: string, alts: string[]): [number, string, boolean] {
  let best: [number, string, boolean] = [0, '', false];
  for (let i = 0; i < alts.length; i++) {
    const a = alts[i];
    const ws = a.split(' ');
    let s = 0;
    for (const w of ws) {
      const x = wordScore(h, w);
      if (!x) {
        s = 0;
        break;
      }
      s += x;
    }
    s = (s / ws.length) * (i === 0 ? 1 : 0.7);
    if (s > best[0]) best = [s, a, i === 0];
  }
  return best;
}

/** How the search results can be ordered: the search's own order, or by a nutrient per 100 g. */
export type SortKey = 'best' | 'protein' | 'kcal' | 'fibre';
export const SORTS: { k: SortKey; label: string }[] = [
  { k: 'best', label: 'Best match' },
  { k: 'protein', label: 'Most protein' },
  { k: 'kcal', label: 'Fewest calories' },
  { k: 'fibre', label: 'Most fibre' },
];
/** Reorders a copy of the results by a nutrient per 100 g. Foods with no value for it go last, and ties keep the search
 * order. Among equal protein, the food with more protein per calorie comes first. */
export function sortFoods(list: readonly Food[], by: SortKey): Food[] {
  if (by === 'best') return [...list];
  const i = NKEYS.indexOf(by);
  const at = (f: Food, k: NKey) => f.v[NKEYS.indexOf(k)];
  const rank = list.map((f, n) => ({ f, n, x: f.v[i] ?? null }));
  const per = (f: Food) => {
    const p = at(f, 'protein'),
      c = at(f, 'kcal');
    return p != null && c ? p / c : -1;
  };
  rank.sort((a, b) => {
    if (a.x == null || b.x == null) return a.x == null && b.x == null ? a.n - b.n : a.x == null ? 1 : -1;
    const d = by === 'kcal' ? a.x - b.x : b.x - a.x;
    return d || (by === 'protein' ? per(b.f) - per(a.f) : 0) || a.n - b.n;
  });
  return rank.map((r) => r.f);
}

/** Ranked search across the database plus the user's own foods; foods already logged (`used`) rank higher. Every query word (or one of its alternatives) must match. */
export function search(q: string, extra: Food[] = [], recentIds: (number | string)[] = [], limit = 40, used: Record<string, [number, number, number]> = {}): Food[] {
  const qt = tokens(q);
  if (!qt.length) return [];
  const recent = new Map(recentIds.map((id, i) => [id, 30 - i]));
  const scored: [number, Food][] = [];
  const plainQuery = !qt.some((g) => g.includes('with'));
  const scan = (f: Food, h: string, isStaple = false) => {
    let s = 0;
    let first = '';
    let literal = true;
    let firstLiteral = true;
    for (let i = 0; i < qt.length; i++) {
      const [x, alt, lit] = groupScore(h, qt[i]);
      if (!x) return;
      s += x;
      literal &&= lit;
      if (i === 0) {
        first = alt;
        firstLiteral = lit;
      }
    }
    if (h.startsWith(' ' + first)) s += firstLiteral ? 8 : 4;
    // The staple boost is for the food the user actually named, not for foods reached through a synonym.
    s += SRC_BONUS[f.src] + (recent.get(f.id) ?? 0) * 0.5 + Math.min(used[String(f.id)]?.[0] ?? 0, 12) * 1.5 + (isStaple && literal ? 14 : 0);
    s -= h.length / 18;
    if (/ (nfs|ns as to) /.test(h)) s -= 1;
    if (plainQuery && / with /.test(h)) s -= 4; // prefer the plain food over mixed dishes
    if (/ plain /.test(h)) s += 2;
    scored.push([s, f]);
  };
  for (const f of extra) scan(f, ' ' + norm(f.name + ' ' + (f.brand ?? '')) + ' ');
  if (foods) for (let i = 0; i < foods.length; i++) scan(foods[i], hay[i], staple[i]);
  scored.sort((a, b) => b[0] - a[0]);
  const own = new Set(extra);
  const seen = new Set<string>();
  const out: Food[] = [];
  // The same food eaten out is listed once for every kind of place. Show the best match only, unless the
  // search names a place.
  const named = /\b(fast food|restaurant|school|other sources)\b/.test(norm(q));
  for (const [, f] of scored) {
    // Two foods of the databases that read the same: once is enough. The person's own foods all show, and hide none.
    if (!own.has(f)) {
      const shown = shownName(f),
        key = (named ? shown : shown.replace(PLACE, ', eaten out')).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(f);
    if (out.length >= limit) break;
  }
  return out;
}

/** Nutrients for `grams` of a food (values are per 100 g). */
export const forGrams = (f: Pick<Food, 'v'>, grams: number): NVec => f.v.map((x) => (x == null ? null : sig((x * grams) / 100)));

/** A portion's label for a chip that also shows its grams: "1 bowl (150 g)" becomes "1 bowl". */
export function chipLabel(label: string, grams: number) {
  const m = /\s*\(([\d.,]+)\s*g\)$/.exec(label);
  return m && Math.abs(parseFloat(m[1].replace(/,/g, '')) - grams) < 0.6 ? label.slice(0, m.index) : label;
}

/** A portion that `g` is a whole number of (within half a gram, or a tenth of a small piece), with how many. */
function wholePortion(f: Pick<Food, 'portions'>, g: number, min: number): { n: number; label: string; grams: number } | null {
  for (const [l, pg] of f.portions) {
    if (!(pg > 0)) continue;
    const n = Math.round(g / pg);
    if (n >= min && n <= 20 && Math.abs(g - n * pg) <= Math.min(0.5, pg / 10)) return { n, label: chipLabel(l, pg).replace(/^1\s+/, ''), grams: pg };
  }
  return null;
}

/** "2 × chapati" for 72 g of a food with a 36 g chapati: only for two or more, a single portion stays a chip. */
export function portionCount(f: Pick<Food, 'portions'>, g: number): { n: number; label: string } | null {
  const m = wholePortion(f, g, 2);
  return m && { n: m.n, label: m.label };
}

/** An amount as a person says it: "2 × chapati (72 g)" when it is whole portions, else "80 g". */
export function amountSaid(f: Pick<Food, 'portions'>, g: number): string {
  const p = portionCount(f, g);
  return p ? `${p.n} × ${p.label} (${grams(g)})` : grams(g);
}

/** What the + and − on the amount screen change by: one portion while the amount is whole portions, else a round step. */
export function amountStep(f: Pick<Food, 'portions'>, g: number): number {
  const m = wholePortion(f, g, 1);
  return m ? m.grams : gramStep(g);
}

/** The amount after a tap on + or −: never under a gram, or under one portion or what it was when that is less. */
export function stepAmount(f: Pick<Food, 'portions'>, g: number, way: number): number {
  const step = amountStep(f, g),
    least = Math.min(1, step, g > 0 ? g : 1);
  return Math.max(least, Math.round((g + way * step) * 10) / 10);
}

/** Step size for the amount buttons when no portion fits: about a tenth of the amount, in round grams. */
export const gramStep = (g: number) => (g < 10 ? 1 : g <= 30 ? 5 : g <= 120 ? 10 : g <= 400 ? 25 : 50);

export function defaultGrams(f: Food) {
  return f.portions[0]?.[1] ?? 100;
}

// ---------- Open Food Facts (barcode lookup) ----------
const OFF_MAP: [string, (typeof NKEYS)[number], number][] = [
  ['proteins', 'protein', 1], ['carbohydrates', 'carbs', 1], ['fat', 'fat', 1], ['saturated-fat', 'satfat', 1],
  ['sugars', 'sugar', 1], ['fiber', 'fibre', 1], ['sodium', 'sodium', 1000], ['potassium', 'potassium', 1000],
  ['calcium', 'calcium', 1000], ['iron', 'iron', 1000], ['magnesium', 'magnesium', 1000], ['zinc', 'zinc', 1000],
  ['phosphorus', 'phosphorus', 1000], ['selenium', 'selenium', 1e6], ['vitamin-a', 'vitA', 1e6], ['vitamin-c', 'vitC', 1000],
  ['vitamin-d', 'vitD', 1e6], ['vitamin-e', 'vitE', 1000], ['vitamin-k', 'vitK', 1e6], ['vitamin-b1', 'thiamin', 1000],
  ['vitamin-b2', 'riboflavin', 1000], ['vitamin-pp', 'niacin', 1000], ['vitamin-b6', 'vitB6', 1000],
  ['vitamin-b9', 'folate', 1e6], ['vitamin-b12', 'vitB12', 1e6], ['cholesterol', 'cholesterol', 1000],
];

export function fromOFF(code: string, p: Record<string, any>): Food | null {
  const n = p.nutriments ?? {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null);
  if (kcal == null || n['proteins_100g'] == null) return null;
  const v: NVec = NKEYS.map(() => null);
  v[0] = sig(+kcal);
  for (const [k, key, mul] of OFF_MAP) {
    const x = n[k + '_100g'];
    if (x != null && Number.isFinite(+x)) v[NKEYS.indexOf(key)] = sig(+x * mul);
  }
  if (v[NKEYS.indexOf('sodium')] == null && n['salt_100g'] != null) v[NKEYS.indexOf('sodium')] = sig(+n['salt_100g'] * 400);
  const portions: [string, number][] = [];
  const sq = +p.serving_quantity;
  if (sq > 0) portions.push([`1 serving${p.serving_size ? ' (' + cut(String(p.serving_size), 20) + ')' : ''}`, sq]);
  const name = cut(String(p.product_name || p.generic_name || 'Product ' + code), 80);
  const brand = Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0];
  return { id: 'o-' + code, name, brand: brand || undefined, src: 'o', v, portions };
}

export async function lookupBarcode(code: string): Promise<Food | null> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) return null;
  const r = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=product_name,generic_name,brands,serving_size,serving_quantity,nutriments`,
    { signal: timeLimit(15_000) }, // no answer on a bad connection: say so, rather than "Looking up…" for minutes
  );
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  if (d.status !== 1 || !d.product) return null;
  return fromOFF(clean, d.product);
}
