import { noteFault } from './crash';
import { NKEYS, macroIssue, type NKey, type NVec } from './nutrients';
import { plainPortions, servingName, severalOf, oursIs } from './portions';
import { cut, esc, grams, portionName, sig, timeLimit, withUnits, asParts } from './util';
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
  /** For a home recipe: what went into it, so it can be edited later. `dish`: a dish of the app kept as it is (src/menu.ts). */
  recipe?: { items: { f: Food; g: number }[]; servings: number; cooked: number | null; dish?: string };
}

/** Where a food's numbers come from, in words anyone can read (the food's sheet; the credits in Settings name the sources in full). */
export const SRC_LABEL: Record<Food['src'], string> = { s: 'US food data', f: 'US food data', r: 'Recipe estimate', i: 'Indian recipe', n: 'Indian food tables', u: 'Yours', o: 'Barcode' };

/**
 * The tag on a search row: only the person's own foods and barcode products. Database foods, Indian recipes included,
 * carry none in the list, where a tag on most rows says nothing; the food's own sheet names its source and the
 * recipe estimate note.
 */
export const rowTag = (f: Pick<Food, 'src'>) => (f.src === 'u' || f.src === 'o' ? `<span class="tag">${SRC_LABEL[f.src]}</span>` : '');

type RawRow = [number | string, string, Food['src'], NVec, [string, number][], string?];
interface Raw { v: number; n: string[]; f: RawRow[] }

let foods: Food[] | null = null;
let staple: number[] = [];
let hay: string[] = [];
let byId = new Map<number | string, Food>();
let loading: Promise<Food[]> | null = null;

export const dbReady = () => foods !== null;
let byName: { of: Food[]; lists: Map<readonly string[], Map<string, Food>> } | null = null;
/** The database foods of these names. The table is gone through once for each list, and whoever asks brings the same one every time (src/sources.ts, src/everyday.ts). */
export function namedFoods(names: readonly string[]): Map<string, Food> {
  if (!foods) return new Map();
  if (byName?.of !== foods) byName = { of: foods, lists: new Map() };
  let by = byName.lists.get(names);
  if (!by) {
    const want = new Set(names);
    byName.lists.set(names, (by = new Map(foods.filter((f) => want.has(f.name)).map((f) => [f.name, f]))));
  }
  return by;
}

/** Told once the foods are there after all. The website fetches them, and where it could not, it asks again as soon as there is a connection. */
export const foodsCame: (() => void)[] = [];
let asksAgain = false;
function askAgain(url: string) {
  if (asksAgain) return;
  asksAgain = true;
  const again = () => {
    asksAgain = false;
    void loadDB(url).then(
      () => foodsCame.forEach((f) => f()),
      () => {},
    );
  };
  globalThis.addEventListener?.('online', again, { once: true });
}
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
        askAgain(url);
        noteFault('foods', e);
        throw e;
      });
  }
  return loading;
}

const checkColumns = (raw: Raw) => {
  if (raw.n.join() !== NKEYS.join()) throw new Error('foods.json nutrient columns do not match this app version');
};
/**
 * The amounts of a food as the screens show them: the US table's in everyday words, a usual one for an Indian dish that
 * has none (src/portions.ts), and the others with their names whole (portionName()). Two that then read the same and
 * weigh the same are one.
 */
function named(name: string, src: Food['src'], v: NVec, portions: Food['portions']): Food['portions'] {
  if (src === 'f' || src === 's' || !portions.length || oursIs(name)) return plainPortions({ name, src, v, portions });
  if (portions.every(([l]) => portionName(l) === l)) return portions;
  const out: Food['portions'] = [];
  for (const [l, g] of portions) {
    const n = portionName(l);
    if (!out.some((p) => p[0] === n && p[1] === g)) out.push([n, g]);
  }
  return out;
}
function toFood([id, name, src, v, portions, tags]: RawRow): Food {
  const f = { id, name, src, v } as Food;
  // Worked out when a food is first looked at: for all 5,400 at once it would hold up a cheap phone. To everything else
  // it is a plain field, also when the food is copied or saved.
  const portionsAre = (o: PropertyDescriptor) => Object.defineProperty(f, 'portions', { enumerable: true, configurable: true, ...o });
  portionsAre({
    get() {
      const p = named(name, src, v, portions);
      portionsAre({ value: p, writable: true });
      return p;
    },
    set: (p) => portionsAre({ value: p, writable: true }),
  });
  if (tags) {
    f.diet = tags[0] as Food['diet'];
    f.jain = tags.includes('j');
  }
  return f;
}
/** The table's name as the search reads it. An American biscuit is a soft bun, not what "biscuit" means here. */
const asSearched = (name: string) => name.replace(/^(?=Biscuits?\b)/, 'American ').replace(', excluding honey roasted', '');
/** A sign for cholesterol, for the search only: a mayonnaise without it came up for "chole". */
const NO_CHOLE = 'cstrl';
const hayOf = (f: Food) => ' ' + norm(asSearched(f.name) + (ALIASES[f.name] ? ' ' + ALIASES[f.name] : '')).replace(/\bcholesterol\b/g, NO_CHOLE) + ' ';
function commit(fs: Food[], h: string[]) {
  foods = fs;
  hay = h;
  const order = new Map([...STAPLES].map((n, i) => [n, i]));
  staple = fs.map((f) => (order.has(f.name) ? 14 - order.get(f.name)! * 0.02 : 0));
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
  yoghurt: 'yogurt', dahi: ['yogurt', 'curd'], curd: ['yogurt', 'dahi'], chapati: 'roti',
  phulka: 'roti', roti: 'chapati', capsicum: 'peppers', aubergine: 'eggplant',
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
  parantha: 'paratha', khichdi: ['khichri', 'khitchdi'], poori: 'puri', puri: 'poori',
  idly: 'idli', idlis: 'idli', sambhar: 'sambar', uthappam: 'uttapam', dosai: 'dosa', vadai: 'vada',
  kadai: 'kadhai', karahi: 'kadhai', tinda: 'tinde',
  bhature: 'bhatura',
  chai: 'tea', chawal: 'rice', bhaat: 'rice', sabji: 'sabzi', subzi: 'sabzi', makhana: ['fox nut', 'lotus seed'],
  whisky: 'whiskey', oat: 'oatmeal', oats: 'oatmeal', veg: 'vegetable',
  // The words src/names.ts shows in place of the American ones.
  grilled: 'broiled', flavour: 'flavor', flavoured: 'flavored', fibre: 'fiber', omelette: 'omelet', chilli: 'chili', chillies: ['chili', 'peppers hot'],
};

/**
 * One word written in several ways. Unlike a synonym it is the very word: "daal" must find what "dal" finds, in the same
 * order, and not the dishes that only have it in their names (27 December 2026: pohe, kichdi, pulav and laddu found nothing).
 */
const SPELL: Record<string, string> = Object.fromEntries(
  Object.entries({
    dal: 'daal dhal dahl daul', poha: 'pohe pohay pauha', khichdi: 'kichdi kichadi khichadi khichri kitchari khitchdi', pulao: 'pulav pulaav pulaw pulav palav',
    ladoo: 'laddu laddoo ladu laddus laddoos ladoos', biryani: 'biriyani briyani biriani biryaani', pakora: 'pakoda pakode pakore pakodas pakoras bhajiya bhajia bhajji bajji', chole: 'chhole chola cholay',
    roti: 'rotti', chapati: 'chapathi chappati chapatti chappathi', jaggery: 'gud gur', basmati: 'basmathi', [NO_CHOLE]: 'cholesterol',
  }).flatMap(([is, ways]) => ways.split(' ').map((w) => [w, is])),
);
const spelt = (t: string) => t.split(' ').map((w) => (Object.prototype.hasOwnProperty.call(SPELL, w) ? SPELL[w] : w)).join(' ');

/**
 * Everyday names made of several words, or words the plain word matcher gets wrong, rewritten to what the
 * database calls the food before the search runs. Whole words only: "fries" is rewritten, "fried" is not.
 */
const PHRASES: [string, string][] = [
  // Not among the ALIASES: kheer, a sweet, is the beginning of kheera.
  ['kheera', 'cucumber'],
  ['kitkat', 'kit kat'],
  ['bourbon whisky', 'whiskey'],
  ['bourbon whiskey', 'whiskey'],
  ['kakdi', 'cucumber'],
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
  ['lays', 'potato chips'],
  // The chocolate, not milk from a dairy, and never a drink made without milk.
  ['non dairy milk', 'non dairy milk'],
  ['dairy milk', 'cadbury'],
];

/** The search text with everyday phrases swapped for the database's words. */
export function rewriteQuery(q: string): string {
  let t = ` ${spelt(norm(q))} `;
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
  // Toned milk has 3% fat, double toned 1.5%, full cream 6%, as buffalo milk nearly has.
  'Milk, whole': 'doodh toned milk haldi doodh turmeric milk golden milk',
  'Milk, malted': 'horlicks bournvita boost',
  'Milk, malted, dry mix, not reconstituted': 'horlicks bournvita boost powder',
  'Milk, reduced fat (2%)': 'double toned milk',
  'Milk, fat free (skim)': 'skimmed',
  'Milk, indian buffalo, fluid': 'full cream milk',
  'Rice, white, cooked, no added fat': 'chawal bhaat basmati',
  'Curd rice (Dahi bhaat/Dahi chawal/ Perugu annam/Daddojanam/Thayir saadam)': 'thayir sadam thayir satham',
  'Nuts, coconut water (liquid from coconuts)': 'nariyal pani nariyal paani',
  'Chickpea flour (besan)': 'gram flour',
  'Semolina, unenriched': 'suji sooji rava rawa',
  'Wheat flour, white, all-purpose, enriched, unbleached': 'maida',
  'Egg, whole, boiled or poached': 'anda ubla anda',
  'Nutritional powder mix, whey based, NFS': 'whey protein powder',
  "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)": 'atta',
  'Lentils, from dried, no added fat': 'masoor dal',
  'Mung beans, mature seeds, cooked, boiled, without salt': 'moong dal',
  'Pigeon peas (red gram), mature seeds, cooked, boiled, without salt': 'toor dal arhar dal tuvar dal',
  'Chickpeas, from dried, no added fat': 'chana kabuli chana',
  'Peanuts, roasted, unsalted': 'moongphali groundnut',
  Paneer: 'cottage cheese',
  // Fruit, nuts and vegetables by the name at the market.
  'Mango, raw': 'aam', 'Banana, raw': 'kela', 'Apple, raw': 'seb saib', 'Orange, raw': 'santra narangi', 'Grapes, raw': 'angoor',
  'Papaya, raw': 'papita', 'Pomegranate, raw': 'anar anaar', 'Guava, raw': 'amrud amrood peru', 'Java-plum, (jambolan), raw': 'jamun',
  'Sapodilla, raw': 'chikoo chiku sapota', 'Watermelon, raw': 'tarbooz tarbuj', 'Pear, raw': 'nashpati', 'Pineapple, raw': 'ananas',
  'Sugar-apples, (sweetsop), raw': 'sitaphal custard apple sharifa', 'Cantaloupe, raw': 'kharbuja kharbooja', 'Lemon, raw': 'nimbu',
  'Almonds, unsalted': 'badam', 'Cashews, unsalted': 'kaju', 'Walnuts, excluding honey roasted': 'akhrot', 'Pistachio nuts, unsalted': 'pista',
  Raisins: 'kishmish', 'Dates, medjool': 'khajur khajoor', 'Fig, dried': 'anjeer', 'Onions, raw': 'pyaz pyaaz kanda',
  'Tomatoes, raw': 'tamatar', 'Carrots, raw': 'gajar', 'Sweet potato, boiled, no added fat': 'shakarkandi', 'Pumpkin, cooked': 'kaddu sabzi',
  'Butter, NFS': 'makkhan', Honey: 'shahad', 'Sugar, white, granulated or lump': 'cheeni', 'Coconut, fresh': 'nariyal',
  'Chai (tea with milk and sugar)': 'masala chai',
  'Bread, whole wheat': 'brown bread atta bread',
  'Instant noodles (Maggi style), cooked': 'maggi',
  'Salad, kachumber (cucumber, tomato, onion)': 'kachumber green salad',
  'Potato bonda (Aloo bonda)': 'batata vada',
  Buttermilk: 'chaas chaach mattha',
  // Dishes people ask for by another name than the tables have, or that the tables have only under a near one.
  'Chole (chickpea curry), home style': 'chana masala chickpea masala',
  'Chapati/Roti': 'chapathi chappati phulka fulka tandoori roti tawa roti rumali roti',
  Naan: 'butter naan garlic naan tandoori naan plain naan',
  'Dal tadka (toor dal), home style': 'dal fry yellow dal',
  "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)": 'bhindi masala bhindi fry',
  'Cabbage, green, cooked with oil': 'cabbage sabzi patta gobi pattagobhi band gobi',
  'Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt': 'turai tori ridge gourd sabzi',
  'Balsam-pear (bitter gourd), pods, cooked, boiled, drained, without salt': 'karela',
  'Pea keema curry (Matar keema ki sabzi)': 'keema matar',
  'Rice kheer (Chawal ki kheer)': 'payasam',
  'Semolina halwa (Suji ka halwa)': 'sheera',
  'Paneer curry': 'paneer butter masala makhani',
  'Shahi paneer': 'paneer butter masala makhani',
  'Brinjal bhartha (Baingan ka bhartha)': 'baingan bharta bhurta',
  'Wonton, dumpling or pot sticker, steamed': 'momo momos chicken momos',
  'Dumpling, no meat': 'momo momos veg momos',
  'Wonton, dumpling or pot sticker, fried': 'fried momo momos',
  'Fish, NS as to type, fried': 'fish fry',
  'Peppers, raw, NFS': 'capsicum shimla mirch',
  'Textured vegetable protein, dry': 'soya chunks soy chunks nutri nuggets',
  'Potato chips, plain': 'crisps',
  'Cereal, corn flakes, plain': 'cornflakes',
  'Cereal, granola': 'muesli',
  'Sugar, brown': 'jaggery',
  'Sugar cane beverage': 'sugarcane juice ganne ka ras',
  'Mango nectar': 'mango juice frooti maaza',
  'Water, carbonated, plain': 'soda water club soda',
  'Paneer kofta curry': 'malai kofta',
  'Thickened sweetened milk (Rabri)': 'basundi',
  'Potato patty': 'aloo tikki',
  Lemonade: 'nimbu pani shikanji',
  'Rice, fried, meatless': 'veg fried rice vegetable',
  'Chow mein or chop suey, meatless, with noodles': 'veg hakka noodles chowmein vegetable',
  'Chicken or turkey chow mein or chop suey with noodles': 'chicken hakka noodles chowmein',
  'Pasta with cream sauce, home recipe': 'white sauce pasta',
  'Pasta with tomato-based sauce, home recipe': 'red sauce pasta',
  'Coffee, brewed': 'americano',
  'Coffee, cafe con leche': 'filter coffee with milk kaapi',
  'Trail mix with nuts and fruit': 'dry fruits dry fruit mix',
  'Chicken breast, stewed, skin not eaten': 'boiled chicken breast',
  'Chicken, ground': 'chicken keema',
  'Lamb, ground': 'keema mutton keema',
  // Millets by the names of the states that eat them.
  'Jowar roti (sorghum)': 'jowar ki roti chapati bhakri jolada rotti jonna rotte',
  'Bajra roti (pearl millet)': 'bajre ki roti chapati bhakri rotla',
  'Ragi roti (finger millet)': 'ragi ki roti chapati bhakri nachni rotti',
  'Ragi porridge with water (ragi java)': 'ragi ambali kanji ganji nachni',
  'Ragi porridge with milk and sugar (ragi malt)': 'nachni ragi milk',
  'Lauki sabzi (bottle gourd curry), home style': 'ghiya doodhi dudhi sorakaya',
  'Jeera aloo (cumin potatoes), home style': 'zeera aloo sookhi aloo sabzi',
  'Makhana (fox nuts), plain': 'phool makhana makhane',
  'Makhana roasted in ghee (fox nuts)': 'phool makhana makhane bhuna masala',
  // Packets by the name on them, where a plain food of the tables is the same thing (their labels were compared).
  'Cookie, animal': 'parle g glucose biscuit tiger biscuit',
  'Cookie, butter or sugar': 'good day butter biscuit',
  'Snacks, corn-based, extruded, puffs or twists, cheese-flavor': 'kurkure cheetos',
  'Candies, milk chocolate': 'cadbury chocolate bar',
  'Cookie, chocolate sandwich': 'oreo bourbon biscuit chocolate cream biscuit',
  'Candies, MARS SNACKFOOD US, MILKY WAY Bar': '5 star five star',
  'Bhujia sev (packet namkeen)': 'haldiram bikaji aloo bhujia mixture farsan',
  'Roasted chana (chickpeas)': 'bhuna chana bhune chane phutana sattu',
  'Chicken kathi roll, home style': 'chicken frankie roll',
  'Paneer kaathi roll': 'paneer kathi roll frankie veg roll',
  'Mango pickle (Aam ka achaar)': 'achar aam ka achar',
  'Pani puri (golgappa), home style': 'gol gappa puchka gupchup',
  'Misal pav, home style': 'usal pav',
  'Chicken fillet wrap sandwich, grilled, from fast food': 'chicken shawarma',
  'Mutton do piaza': 'mutton curry rogan josh',
  'Jowar flour (sorghum)': 'jowar atta',
  'Bajra flour (pearl millet)': 'bajra atta bajre ka',
  'Ragi flour (finger millet)': 'ragi atta nachni',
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
  "Milk, whole",
  "Milk, low fat (1%)",
  "Milk, reduced fat (2%)",
  "Milk, fat free (skim)",
  "Banana, raw",
  "Apple, raw",
  "Orange, raw",
  "Bread, whole wheat",
  "Bread, white",
  "Bread, whole wheat, toasted",
  "Bread, white, toasted",
  "Cheese, Cheddar",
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
  "Marie biscuit",
  "Fruit juice, NFS",
  "Potato chips, plain",
  "Cereal, corn flakes, plain",
  "Walnuts, excluding honey roasted",
  "Watermelon, raw",
  "Bread, chappatti or roti",
  "Dal",
  "Coffee, brewed",
  "Tea, hot, with milk",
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
  "Yogurt, low fat milk, plain",
  "Mung beans, mature seeds, cooked, boiled, without salt",
  "Pigeon peas (red gram), mature seeds, cooked, boiled, without salt",
  "Chickpeas, from dried, no added fat",
  "Chapati/Roti",
  "Jowar roti (sorghum)",
  "Bajra roti (pearl millet)",
  "Ragi roti (finger millet)",
  "Makhana (fox nuts), plain",
  "Makhana roasted in ghee (fox nuts)",
  "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)",
  "Wheat flour, white, all-purpose, enriched, unbleached",
  "Plain dosa",
  "Idli",
  "Poha",
  "Plain khitchdi (Plain khichri/khichdi)",
  "Papaya, raw",
  "Pomegranate, raw",
  "Guava, raw",
  "Java-plum, (jambolan), raw",
  "Pineapple, raw",
  "Raisins",
  "Dates, medjool",
  "Chickpea flour (besan)",
]);

// The user's own and scanned foods beat even a staple of exactly the name typed (that one can gain about 44).
const SRC_BONUS: Record<Food['src'], number> = { u: 52, o: 50, i: 8, n: 8, r: 6, f: 5, s: 0 };
// All but a dish of the app they kept as it is: its name is a list of foods, so "roti" and "rice" would lead to dinners.
// Its first words put it right under the plain food of that name, any other word counts for nothing.
const KEPT_BONUS = 24;

/** Matching is by word prefix, so a rough singular stem lets "eggs", "potatoes" and "berries" match too. */
export const stem = (w: string) =>
  // "berries" becomes "berr", but a short word like "fries" or "pies" only loses its s: cutting "ies" off those
  // left "fr" and "p", which matched almost anything. "cookies" is cookie: as "cook" it found cooked pasta.
  w.length <= 3
    ? w
    : /ies$/.test(w) && w.length > 5 && !/^(cook|brown|smooth|vegg)ies$/.test(w)
      ? w.slice(0, -3)
      : // One strawberry finds the strawberries.
        /[^aeiou]y$/.test(w) && w.length > 4
        ? w.slice(0, -1)
        : /(oes|ches|shes)$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w;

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

/** What people mean by a dish's one word, where the tables have twenty kinds and none is called just that. */
const USUAL: Record<string, string> = {
  kheer: 'Rice kheer (Chawal ki kheer)', payasam: 'Rice kheer (Chawal ki kheer)', halwa: 'Semolina halwa (Suji ka halwa)',
  chocolate: 'Candies, milk chocolate', atta: "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)", 'aloo bhujia': 'Bhujia sev (packet namkeen)',
  'kathi roll': 'Chicken kathi roll, home style', frankie: 'Chicken kathi roll, home style', namkeen: 'Bhujia sev (packet namkeen)', bhujia: 'Bhujia sev (packet namkeen)', sev: 'Bhujia sev (packet namkeen)',
  'soya chunks': 'Textured vegetable protein, dry', 'soy chunks': 'Textured vegetable protein, dry', chana: 'Chickpeas, from dried, no added fat',
  rasam: 'Rasam with tamarind (Puli rasam/ Chintapandu rasam/ Charu/Saaru)', pakora: 'Mixed vegetable pakora/pakoda', oreo: 'Cookie, chocolate sandwich', bourbon: 'Cookie, chocolate sandwich',
  besan: 'Chickpea flour (besan)', 'gram flour': 'Chickpea flour (besan)', maida: 'Wheat flour, white, all-purpose, enriched, unbleached', suji: 'Semolina, unenriched', sooji: 'Semolina, unenriched', rava: 'Semolina, unenriched', rawa: 'Semolina, unenriched', semolina: 'Semolina, unenriched',
  pickle: 'Mango pickle (Aam ka achaar)', achar: 'Mango pickle (Aam ka achaar)', achaar: 'Mango pickle (Aam ka achaar)',
  keema: 'Pea keema curry (Matar keema ki sabzi)', bhindi: "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)", 'bhindi masala': "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)", 'bhindi fry': "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)",
};

const PLACE = /, (?:from )?(fast food|restaurant|school lunch|school|other sources)$/i;

/** Whether a stem that ends at `i` is the whole word: "pea" in "peas", "berr" in "berry" and "berries", "mince" in "minced". */
function wordEnds(h: string, i: number) {
  const c = h[i];
  if (c === ' ') return true;
  if (c === 's' || c === 'y' || c === 'd') return h[i + 1] === ' ';
  return (c === 'e' && (h[i + 1] === 's' || h[i + 1] === 'd') && h[i + 2] === ' ') || (c === 'i' && h.startsWith('ies ', i));
}
const WHOLE = 14;

/** How well one word matches a food's text: 14 for a whole word, 10 for a word start, 2 inside a word, 0 for no match. */
function wordScore(h: string, t: string) {
  const word = ' ' + t;
  let at = h.indexOf(word);
  if (at < 0) return h.includes(t) ? 2 : 0;
  for (; at >= 0; at = h.indexOf(word, at + 1)) if (wordEnds(h, at + word.length)) return WHOLE;
  return 10;
}

/**
 * Best score among a query word's alternatives; a phrase alternative needs all its words.
 * A match through a synonym counts for 70% of a match on the word itself, so "rajma" prefers rajma curry over
 * plain kidney beans. Returns [score, alternative, matched the word itself, matched whole words].
 */
function groupScore(h: string, alts: string[]): [number, string, boolean, boolean] {
  let best: [number, string, boolean] = [0, '', false],
    whole = false;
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
    whole ||= s === WHOLE * ws.length;
    s = (s / ws.length) * (i === 0 ? 1 : 0.7);
    if (s > best[0]) best = [s, a, i === 0];
  }
  return [...best, whole];
}

/** Words that say how a food is, not what it is. */
const HOW =
  /\b(?:raw|cooked|fresh(?:ly squeezed)?|plain|(?:hard )?boiled|poached|fried|baked|grilled|roasted|toasted|steamed|dried|brewed|bottled|tap|canned|(?:lightly |un)?salted|100%|(?:low|reduced|no added) fat|fat free|whole|with(?:out)? (?:skin|peel|salt|added fat)|or)(?![a-z0-9])/g;
const stems = (s: string) => s.split(' ').filter(Boolean).map(stem);
const thing = (s: string) => stems(s.replace(HOW, ' ')).sort().join(' ');
/** A food's name in the forms itself() compares, worked out once: a search looks at the same foods at every letter. */
const forms = new Map<string, [name: string, words: string, what: string]>();
function formsOf(food: string) {
  let x = forms.get(food);
  if (!x) {
    const name = norm(food.replace(/\s*\([^()]*\)|, whole milk\b|, NFS$/g, ''));
    if (forms.size > 4000) forms.clear();
    forms.set(food, (x = [name, stems(name).join(' '), thing(name)]));
  }
  return x;
}
/**
 * The food itself comes before what is made of it: for "pineapple" the fruit and not its jam, for "cola" Cola and not
 * "Rum and cola". Gives what a food's name is worth for what was typed: more for just that than for a name that also
 * says how the food is.
 */
function itself(typed: string): (food: string) => number {
  const asked = stems(typed).join(' '),
    of = thing(typed),
    how = typed.match(HOW) ?? [];
  return (food) => {
    const [name, words, what] = formsOf(food);
    if (words === asked) return 14;
    return of && what === of && how.every((w) => ` ${name} `.includes(` ${w} `)) ? 10 : 0;
  };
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
  const scored: [score: number, food: Food, whole: boolean, bonus: number][] = [];
  const plainQuery = !qt.some((g) => g.includes('with'));
  // The last word may still be being typed, unless its ending says it is whole ("peas", "strawberry"): "pan" and
  // "straw" are on their way to paneer and strawberries.
  const typed = spelt(norm(q)),
    last = typed.slice(typed.lastIndexOf(' ') + 1),
    typing = stem(last) === last ? qt.length - 1 : -1;
  const scan = (f: Food, h: string, bonus = 0) => {
    let s = 0;
    let first = '';
    let literal = true;
    let firstLiteral = true;
    let whole = true;
    for (let i = 0; i < qt.length; i++) {
      const [x, alt, lit, all] = groupScore(h, qt[i]);
      if (!x) return;
      s += x;
      // Letters in the middle of a word ("gur" in yogurt) do not name the food.
      literal &&= lit && x > 2;
      whole &&= all || i === typing;
      if (i === 0) {
        first = alt;
        firstLiteral = lit;
      }
    }
    const starts = h.startsWith(' ' + first);
    if (starts) s += firstLiteral ? 8 : 4;
    // The staple boost is for the food the user actually named, not for foods reached through a synonym.
    s += (f.recipe?.dish ? (starts ? KEPT_BONUS : 0) : SRC_BONUS[f.src]) + (recent.get(f.id) ?? 0) * 0.5 + Math.min(used[String(f.id)]?.[0] ?? 0, 12) * 1.5;
    // Among several everyday foods the order of the list counts, not how long the table's name is.
    if (!literal) bonus = 0;
    s += bonus || -h.length / 18;
    if (!bonus && / (nfs|ns as to) /.test(h)) s -= 1;
    if (plainQuery && / with /.test(h) && !(bonus && starts)) s -= 4; // prefer the plain food over mixed dishes
    if (/ plain /.test(h)) s += 2;
    scored.push([s, f, whole, bonus]);
  };
  for (const f of extra) scan(f, ' ' + norm(f.name + ' ' + (f.brand ?? '')) + ' ');
  if (foods) for (let i = 0; i < foods.length; i++) scan(foods[i], hay[i], staple[i]);
  // Peas are not peanuts: a word's beginning counts for less once whole words were found.
  if (scored.some((x) => x[2])) for (const x of scored) if (!x[2]) x[0] -= 12 + x[3];
  scored.sort((a, b) => b[0] - a[0]);
  const is = itself(typed),
    usual = Object.prototype.hasOwnProperty.call(USUAL, typed) ? USUAL[typed] : null,
    // The usual food of a word is looked at however far down it stands: two hundred foods have "chocolate" in their names.
    best = scored.filter((x, i) => i < 120 || x[1].name === usual),
    others = scored.slice(120).filter((x) => x[1].name !== usual);
  for (const x of best) x[0] += is(shownName(x[1])) || is(asSearched(x[1].name)) || (x[1].name === usual ? 30 : 0);
  best.sort((a, b) => b[0] - a[0]);
  const own = new Set(extra);
  const seen = new Set<string>();
  const out: Food[] = [];
  // The same food eaten out is listed once for every kind of place. Show the best match only, unless the
  // search names a place.
  const named = /\b(fast food|restaurant|school|other sources)\b/.test(typed);
  for (const [, f] of best.concat(others)) {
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

/** Two foods that are eaten together and have one name, but stand in the tables as two: "rajma chawal", "bread butter". */
const TOGETHER =
  /^(rajma|dal|daal|kadhi|chole|chhole|chola|chana|idli|idly|dosa|vada|bread|roti|chapati|poori|puri)(?: (?:and|aur|with))? (chawal|rice|bhature|bhatura|sambar|sambhar|butter|omelette|omelet|egg|dal|sabzi|puri|poori)$/;
/**
 * Who made it, or where it is from: said on the pack or the menu and in no food table. "Amul butter" and "Hyderabadi
 * biryani" found nothing. Left out only when the whole search finds nothing, for some tables do name a maker.
 */
const MAKER =
  /(^| )(amul|mother dairy|nandini|aavin|verka|gowardhan|milky mist|epigamia|country delight|britannia|parle|sunfeast|unibic|haldirams?|bikaji|bikano|nestle|nestle a|patanjali|aashirvaa?d|pillsbury|fortune|saffola|tata|tata sampann|mtr|itc|id|kissan|cadbury|hershey s|quaker|kellogg s|kelloggs|licious|everest|mdh|hyderabadi|lucknowi|punjabi|bengali|gujarati|kolkata|delhi|bombay|mumbai|homemade|home made|ghar ka|ghar ki)(?= |$)/g;
/**
 * The search as a person reads it: for two foods in one the first of each comes before the rest. Not in search(), which
 * also finds the food for what the AI saw, and would take rajma alone for a plate of rajma and rice.
 */
export function findFoods(...[q, ...rest]: Parameters<typeof search>): Food[] {
  const all = search(q, ...rest),
    two = TOGETHER.exec(norm(q));
  if (!all.length) {
    const plain = norm(q).replace(MAKER, ' ').trim();
    if (plain && plain !== norm(q)) return findFoods(plain, ...rest);
  }
  if (!two) return all;
  const both = [two[1], two[2]].flatMap((x) => search(x, ...rest).slice(0, 1));
  return [...new Set([...both, ...all])];
}

/**
 * What goes into a pot, by the names on the packet at home, and the raw food of the tables that it is. The recipe weighs
 * before cooking, and the search of the log is about what is on the plate: 200 g of toor dal counted as 242 calories instead of
 * 690 (27 December 2026). In the order they are asked for.
 */
const RAW: [food: string, words: string][] = [
  ['Pigeon peas (red gram), mature seeds, raw', 'toor dal tuvar dal tur dal arhar dal'],
  ['Lentils, pink or red, raw', 'masoor dal malka dal red lentils'],
  ['Mung beans, mature seeds, raw', 'moong dal mung dal green gram sabut moong'],
  ['Mungo beans, mature seeds, raw', 'urad dal black gram'],
  ['Chickpeas (garbanzo beans, bengal gram), mature seeds, raw', 'chana dal kabuli chana kala chana chole chickpeas'],
  ['Beans, kidney, red, mature seeds, raw', 'rajma kidney beans'],
  ['Lentils, raw', 'whole masoor lentils'],
  ['Rice, white, long-grain, regular, raw, unenriched', 'rice chawal basmati rice sona masoori'],
  ["Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)", 'brown rice'],
  ["Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)", 'atta whole wheat flour'],
  ['Wheat flour, white, all-purpose, enriched, unbleached', 'maida white flour'],
  ['Chickpea flour (besan)', 'besan gram flour'],
  ['Semolina, unenriched', 'suji sooji rava rawa semolina'],
  ['Rice flour, white, unenriched', 'rice flour chawal ka atta'],
  ['Oats, raw', 'oats'],
  ['Pasta, dry, unenriched', 'pasta macaroni spaghetti'],
  ['Textured vegetable protein, dry', 'soya chunks soy chunks nutri nuggets'],
  ['Tapioca, pearl, dry', 'sabudana sago'],
  ['Potatoes, flesh and skin, raw', 'potato aloo potatoes'],
  ['Okra, raw', 'bhindi okra'],
  ['Cauliflower, raw', 'gobi gobhi cauliflower phool gobi'],
  ['Peas, green, raw', 'matar peas green peas'],
  ['Spinach, raw', 'palak spinach'],
  ['Eggplant, raw', 'baingan brinjal eggplant'],
  ['Egg, whole, raw', 'egg eggs anda'],
  ['Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw', 'chicken breast'],
  ['Chicken, broilers or fryers, dark meat, thigh, meat only, raw', 'chicken thigh leg'],
  ['Game meat, goat, raw', 'mutton goat'],
  ['Crustaceans, shrimp, raw', 'prawns prawn shrimp jhinga'],
  ['Cabbage, raw', 'cabbage patta gobi gobhi'],
  ['Beans, snap, green, raw', 'beans green beans french beans'],
];
/** A food that is as it comes from the shop, and not a dish or something cooked. */
const UNCOOKED = /\b(raw|dry|uncooked|flour|semolina|oil|ghee|butter|paneer|milk|cream|yogurt|sugar|salt|honey|spices?|seeds|almonds|cashews|peanuts|raisins)\b/i,
  COOKED = /\b(cooked|boiled|fried|baked|roasted|grilled|broiled|braised|stewed|canned|sandwich|soup)\b/i;
/** The search of the recipe: what goes into the pot raw comes first, then as the log finds it. */
export function findIngredients(...[q, ...rest]: Parameters<typeof search>): Food[] {
  const asked = spelt(norm(q)).split(' ').filter(Boolean),
    all = findFoods(q, ...rest);
  if (!asked.length) return all;
  // Every word is one of its names, the last one perhaps still being typed: "toor d".
  const whole: Food[] = [],
    begun: Food[] = [];
  for (const [name, words] of RAW) {
    const own = words.split(' '),
      is = asked.every((w) => own.includes(w)),
      last = asked[asked.length - 1];
    if (!is && !(last.length > (asked.length > 1 ? 0 : 2) && asked.slice(0, -1).every((w) => own.includes(w)) && own.some((o) => o.startsWith(last)))) continue;
    const f = foods?.find((x) => x.name === name);
    if (f) (is ? whole : begun).push(f);
  }
  const raw = [...whole, ...(whole.length ? [] : begun)];
  const rank = (f: Food) => (f.src === 'u' || f.src === 'o' ? 0 : UNCOOKED.test(f.name) && !COOKED.test(f.name) && f.src !== 'i' && f.src !== 'r' ? 1 : 2);
  return [...new Set([...all.filter((f) => rank(f) === 0), ...raw, ...all.filter((f) => rank(f) === 1), ...all])];
}

/** Nutrients for `grams` of a food (values are per 100 g). */
export const forGrams = (f: Pick<Food, 'v'>, grams: number): NVec => f.v.map((x) => (x == null ? null : sig((x * grams) / 100)));

/** A portion's label for a chip that also shows its grams: "1 bowl (150 g)" becomes "1 bowl". */
export function chipLabel(label: string, grams: number) {
  const m = /\s*\(([\d.,]+)\s*g\)$/.exec(label);
  return m && Math.abs(parseFloat(m[1].replace(/,/g, '')) - grams) < 0.6 ? label.slice(0, m.index) : label;
}

/** The words on a portion's button: its name and its grams, or the weight alone where that is all it is ("85 g"). */
export function chipText(label: string, g: number) {
  // An amount in parts of something, kept from before, is its weight.
  if (asParts(chipLabel(label, g))) return esc(withUnits(grams(g)));
  const only = /^[\d.,]+ g$/.test(label) && Math.abs(parseFloat(label.replace(/,/g, '')) - g) < 0.6;
  return only ? esc(withUnits(label)) : `${esc(withUnits(chipLabel(label, g)))} <small>${grams(g)}</small>`;
}

/**
 * A portion that `g` is a whole number of (within half a gram, or a tenth of a small piece), with how many. Only what
 * can be counted: nobody has "2 × 85 g", "3 × 30 ml" or "2 × from 1 cup dry". `one` is the portion's own name.
 */
function wholePortion(f: Pick<Food, 'portions'>, g: number, min: number): { n: number; one: string; label: string; grams: number } | null {
  for (const [l, pg] of f.portions) {
    if (!(pg > 0) || asParts(chipLabel(l, pg)) || /^([\d.,]+ (g|ml)$|from |about |enough )/.test(l)) continue;
    const n = Math.round(g / pg),
      one = chipLabel(l, pg);
    if (n >= min && n <= 20 && Math.abs(g - n * pg) <= Math.min(0.5, pg / 10)) return { n, one, label: one.replace(/^1\s+/, ''), grams: pg };
  }
  return null;
}

/** Whether an amount is counted in pieces, one of them or more: then a tap more or less is a piece. */
export const byPiece = (f: Pick<Food, 'portions'>, g: number) => !!wholePortion(f, g, 1);

/** How many chapatis 72 g are, of a food with a 36 g chapati: only for two or more, a single portion stays a chip. */
export function portionCount(f: Pick<Food, 'portions'>, g: number): { n: number; label: string } | null {
  const m = wholePortion(f, g, 2);
  return m && { n: m.n, label: m.label };
}

/** An amount as a person says it: "2 chapatis (72 g)" when it is whole portions, "2 glasses (500 ml)", else "80 g". */
export function amountSaid(f: Pick<Food, 'portions'>, g: number): string {
  const p = wholePortion(f, g, 1);
  if (!p) return grams(g);
  const t = p.n > 1 ? severalOf(p.n, p.label) : p.one;
  if (/ ml\)/.test(t)) return t;
  return t.endsWith(')') ? `${t.slice(0, -1)}, ${grams(g)})` : `${t} (${grams(g)})`;
}

/** The same without the grams, where there is little room: "2 chapatis", "1 cup", else "80 g". */
export function amountShort(f: Pick<Food, 'portions'>, g: number): string {
  const p = wholePortion(f, g, 1);
  return p ? (p.n > 1 ? severalOf(p.n, p.label) : p.one).replace(/ \([^)]*\)$/, '') : grams(g);
}

/** What the + and − on the amount screen change by: one portion while the amount is whole portions, else a round step. */
export function amountStep(f: Pick<Food, 'portions'>, g: number): number {
  const m = wholePortion(f, g, 1);
  return m ? m.grams : gramStep(g);
}

/**
 * The amount after a tap on + or −: never under a gram, or what it was when that is less. One piece stays one: it went from
 * an idli to 1 g, which the row's + then logged again (27 December 2026), and there are no halves here. Less is typed in grams.
 */
export function stepAmount(f: Pick<Food, 'portions'>, g: number, way: number): number {
  if (way < 0 && wholePortion(f, g, 1)?.n === 1) return g;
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

/**
 * A product as the app keeps it, or null when it lacks the numbers. An empty field is no number: it made a pack of 0 calories
 * that could be logged. Where a label was typed in by the serving only, 100 g is worked out from the weight of one.
 */
export function fromOFF(code: string, p: Record<string, any>): Food | null {
  const all = p.nutriments ?? {},
    read = (x: unknown) => (x == null || x === '' || !Number.isFinite(+(x as string)) || +(x as string) < 0 ? null : +(x as string)),
    serving = read(p.serving_quantity) || 0;
  let per = '_100g',
    times = 1;
  const at = (k: string) => {
    const x = read(all[k + per]);
    return x == null ? null : x * times;
  };
  const energy = () => at('energy-kcal') ?? (at('energy') != null ? at('energy')! / 4.184 : null);
  if (energy() == null && serving > 0) {
    per = '_serving';
    times = 100 / serving;
  }
  const kcal = energy();
  if (kcal == null || at('proteins') == null) return null;
  const v: NVec = NKEYS.map(() => null);
  v[0] = sig(+kcal);
  for (const [k, key, mul] of OFF_MAP) {
    const x = at(k);
    if (x != null) v[NKEYS.indexOf(key)] = sig(x * mul);
  }
  if (v[NKEYS.indexOf('sodium')] == null && at('salt') != null) v[NKEYS.indexOf('sodium')] = sig(at('salt')! * 400);
  if (macroIssue(v, 100)) return null; // typed in wrong there: the pack's own label is the way to log it
  const portions: [string, number][] = [];
  if (serving > 0) portions.push([servingName(String(p.serving_size ?? '')), serving]);
  const name = cut(String(p.product_name || p.generic_name || 'Product ' + code), 80);
  const brand = Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0];
  return { id: 'o-' + code, name, brand: brand || undefined, src: 'o', v, portions };
}

/** The product; null when the code is not on file, and its name alone when it is there without the numbers it takes. */
export async function lookupBarcode(code: string): Promise<Food | { bare: string } | null> {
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
  return fromOFF(clean, d.product) ?? { bare: cut(String(d.product.product_name || d.product.generic_name || ''), 80) };
}
