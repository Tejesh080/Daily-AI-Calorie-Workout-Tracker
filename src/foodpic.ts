// Which picture of the app's own set goes with a food that was logged without a photo ("Protein pasta with red sauce" gets
// the pasta). A wrong picture is worse than none, so this goes by whole words and lets nothing through that it does not
// know: every word of the name has to belong to the picture. "Mango" has one and "Mango pickle" has none.

/** Words that say nothing about what a food looks like. */
const SOFT = 'nfs plain fresh home homemade made style indian large medium small piece slice sliced bowl cup glass plate of the a no added fat unsalted without salt ns as to form type regular organic';
interface Rule {
  /** One of these has to be in the name, with all its words. */
  is: string[];
  /** Words that may stand beside it. */
  may?: string;
  /** Not for a meal of it with something else: a raw potato is no picture of "Potato with curd". */
  alone?: true;
  not?: RegExp;
}
/** By the name of the file in src/foodpics/. A dish of the app needs no line of its own: its file is called after it. */
const RULES: Record<string, Rule> = {
  banana: { is: ['banana', 'kela'], may: 'raw ripe peeled' },
  apple: { is: ['apple', 'seb'], may: 'raw red with skin' },
  mango: { is: ['mango', 'aam'], may: 'raw ripe alphonso' },
  tomato: { is: ['tomato', 'tamatar'], may: 'raw red ripe', alone: true },
  okra: { is: ['okra', 'bhindi'], may: 'raw', alone: true },
  rice: { is: ['rice', 'chawal'], may: 'white basmati cooked boiled steamed long grain' },
  roti: { is: ['roti', 'chapati', 'chapatti', 'chappatti', 'phulka'], may: 'wheat whole atta flour bread soft commercially prepared ready' },
  curd: { is: ['curd', 'dahi', 'yogurt', 'yoghurt'], may: 'whole milk low nonfat reduced full toned skim skimmed cow' },
  milk: { is: ['milk', 'doodh'], may: 'whole low reduced free skim skimmed toned double full cream cow buffalo lactose 1 2 3 25 % hot warm cold' },
  bread: { is: ['wheat bread', 'brown bread', 'atta bread'], may: 'whole wheat brown atta' },
  chai: { is: ['chai', 'milk tea', 'tea with milk'], may: 'hot garam tea with and milk masala ginger adrak elaichi cardamom sugar' },
  'black-coffee': { is: ['black coffee', 'coffee brewed', 'americano'], may: 'hot brewed coffee', alone: true },
  potato: { is: ['potato', 'aloo'], may: 'raw boiled cooked peeled', alone: true },
  onion: { is: ['onion', 'pyaz', 'pyaaz'], may: 'raw red', alone: true },
  cucumber: { is: ['cucumber', 'kheera'], may: 'raw peeled with peel' },
  orange: { is: ['orange', 'santra'], may: 'raw' },
  papaya: { is: ['papaya', 'papita'], may: 'raw ripe' },
  watermelon: { is: ['watermelon', 'tarbooz'], may: 'raw' },
  almonds: { is: ['almond', 'badam'], may: 'raw whole nut soaked' },
  peanuts: { is: ['peanut', 'groundnut', 'moongphali', 'mungfali'], may: 'raw roasted dry salted' },
  paneer: { is: ['paneer'], may: 'raw low cube cottage cheese' },
  ghee: { is: ['ghee'], may: 'clarified butter desi cow buffalo pure' },
  'pasta-red-sauce': { is: ['pasta', 'penne'], may: 'cooked protein penne red tomato sauce with in arrabbiata whole wheat' },
  'veg-sandwich': { is: ['veg sandwich', 'vegetable sandwich'] },
  // The app's dishes under the other names people have for them.
  'boiled-eggs': { is: ['egg', 'anda', 'egg boiled or poached'], may: 'whole boiled hard soft cooked', not: /^poached|cooked, poached/i },
  'plain-omelette': { is: ['omelette', 'omelet', 'omlet', 'egg omelet or scrambled egg'], may: 'egg whole cooked anda' },
  'plain-dal': { is: ['dal', 'daal'], may: 'cooked tadka fry toor tur arhar yellow lentil' },
  'oatmeal-porridge': { is: ['oats porridge', 'oatmeal', 'oats'], may: 'porridge cooked rolled quick or' },
  'boiled-chickpeas': { is: ['chickpea', 'kabuli chana'], may: 'boiled cooked from canned dried' },
  'plain-rajma': { is: ['kidney bean'], may: 'red boiled cooked from canned dried rajma' },
  'boiled-soybeans': { is: ['soybean cooked', 'soybean boiled'] },
  'boiled-lobia': { is: ['black eyed pea', 'boiled lobia'], may: 'boiled cooked from canned dried' },
  'low-fat-hung-curd': { is: ['hung curd', 'greek yogurt', 'greek yoghurt', 'greek curd'], may: 'whole milk low nonfat reduced full high protein' },
  'protein-shake-in-water': { is: ['protein shake', 'whey protein', 'whey shake', 'whey'], may: 'powder water in with isolate concentrate scoop vanilla protein shake' },
  'protein-shake-in-toned-milk': { is: ['protein shake milk', 'whey milk'], may: 'protein shake whey in with toned low skim whole vanilla' },
  'roasted-chicken-breast': { is: ['chicken breast'], may: 'grilled roasted baked broiled or boneless skinless skin not eaten cooked' },
  'chicken-curry': { is: ['chicken curry', 'murgh curry'] },
  'khaman-dhokla': { is: ['dhokla', 'khaman'] },
  'besan-chilla': { is: ['chilla', 'cheela', 'chila'], may: 'besan chickpea flour' },
  'rava-upma': { is: ['upma'], may: 'rava suji semolina' },
};

/** A word as it is compared: one of several and one alone are the same. */
const one = (w: string) => (w.length > 3 && w.endsWith('oes') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\bfrom raw\b/g, ' ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(one);
const set = (s: string) => new Set(words(s));
const soft = set(SOFT);
const MEAT = /\b(chicken|mutton|lamb|beef|pork|bacon|ham|sausages?|turkey|poultry|seafood|squid|clams?|oysters?|meat|meatballs?|keema|fish|tuna|salmon|prawns?|shrimps?|crab|eggs?|omelette?s?)\b/i;
/** Said first, these are green and cooked as a vegetable: "Raw mango", but not the "Mango, raw" of the food list. */
const UNRIPE = /^(raw|green|unripe|kach+[ai]) (banana|kela|mango|aam|papaya|papita)/i;

const KNOWN = Object.entries(RULES).map(([k, r]) => ({ k, is: r.is.map(words), all: new Set([...soft, ...r.is.flatMap(words), ...words(r.may ?? '')]) }));
/** The picture whose words are the words of this name, the closest one: "Greek yogurt" is more than "yogurt". */
function whole(name: string, has: (k: string) => boolean): string | undefined {
  const ws = new Set(words(name));
  if (UNRIPE.test(name.trim())) return undefined;
  let best: string | undefined,
    most = 0;
  for (const { k, is, all } of KNOWN) {
    if (!has(k) || RULES[k].not?.test(name) || [...ws].some((x) => !all.has(x))) continue;
    const n = Math.max(...is.map((p) => (p.every((x) => ws.has(x)) ? p.length : 0)));
    if (n > most) [best, most] = [k, n];
  }
  return best;
}
const file = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The picture for a food by its name, or none. A dish is shown by what stands before "with" ("Oats with whey and milk"),
 * as in Meals, but never a veg picture for a meal that has meat, fish or egg beside it.
 */
export function foodPic(name: string, has: (k: string) => boolean): string | undefined {
  const as = (s: string) => (has(file(s)) ? file(s) : whole(s, has));
  const all = as(name);
  if (all) return all;
  const main = name.split(/,? with /i)[0],
    beside = name.slice(main.length),
    pic = beside ? as(main) : undefined;
  // What a sauce is made of changes the look of all of it: a pasta with cream sauce is not the red one.
  if (!pic || RULES[pic]?.alone || /sauce|gravy/i.test(beside) || (MEAT.test(beside) && !MEAT.test(main))) return undefined;
  return pic;
}
