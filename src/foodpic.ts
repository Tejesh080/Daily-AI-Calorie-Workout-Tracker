// Which picture of the app's own set goes with a food that was logged without a photo ("Protein pasta with red sauce" gets
// the pasta). A wrong picture is worse than none, so this goes by whole words and lets nothing through that it does not
// know: every word of the name has to belong to the picture. "Mango" has one and "Mango pickle" has none.

/** Words that say nothing about what a food looks like. */
const SOFT = 'nfs plain fresh home homemade made style indian large medium small piece slice sliced bowl cup glass plate of the a no added fat unsalted without salt ns as to form type regular organic ka ki ke';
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
  roti: { is: ['roti', 'chapati', 'chapatti', 'chappatti', 'phulka'], may: 'wheat whole atta flour bread soft commercially prepared ready or' },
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
  grapes: { is: ['grape', 'angoor'], may: 'raw green seedless' },
  pomegranate: { is: ['pomegranate', 'anar'], may: 'raw seed aril' },
  guava: { is: ['guava', 'amrood'], may: 'raw ripe common' },
  pineapple: { is: ['pineapple', 'ananas'], may: 'raw' },
  strawberries: { is: ['strawberry'], may: 'raw' },
  carrot: { is: ['carrot', 'gajar'], may: 'raw', alone: true },
  spinach: { is: ['spinach', 'palak'], may: 'raw leaf', alone: true },
  cauliflower: { is: ['cauliflower', 'gobhi', 'gobi', 'phool gobhi'], may: 'raw boiled steamed cooked', alone: true },
  broccoli: { is: ['broccoli'], may: 'raw boiled steamed cooked', alone: true },
  capsicum: { is: ['capsicum', 'shimla mirch', 'bell pepper'], may: 'raw green sweet', alone: true },
  'green-peas': { is: ['green pea', 'matar'], may: 'raw boiled steamed cooked frozen', alone: true },
  'sweet-potato': { is: ['sweet potato', 'shakarkandi'], may: 'raw boiled baked roasted cooked', alone: true },
  mushrooms: { is: ['mushroom', 'khumb'], may: 'raw white button', alone: true },
  sweetcorn: { is: ['sweetcorn', 'sweet corn', 'corn cob', 'bhutta'], may: 'raw boiled steamed cooked yellow on kernel', alone: true },
  'green-salad': { is: ['green salad', 'garden salad', 'vegetable salad', 'veg salad', 'mixed salad', 'kachumber'], may: 'salad vegetable veg mixed' },
  cashews: { is: ['cashew', 'kaju'], may: 'raw roasted whole nut' },
  walnuts: { is: ['walnut', 'akhrot'], may: 'raw half nut kernel english' },
  dates: { is: ['date', 'khajoor', 'khajur'], may: 'dried medjool' },
  'peanut-butter': { is: ['peanut butter'], may: 'smooth creamy natural unsweetened salted' },
  butter: { is: ['butter', 'makhan'], may: 'salted' },
  cheese: { is: ['cheese'], may: 'cheddar processed' },
  tofu: { is: ['tofu', 'soya paneer'], may: 'raw firm soft', alone: true },
  'brown-rice': { is: ['brown rice', 'brown chawal'], may: 'cooked boiled steamed basmati long grain' },
  'jeera-rice': { is: ['jeera rice', 'cumin rice'], may: 'basmati white cooked' },
  'vegetable-pulao': { is: ['vegetable pulao', 'veg pulao', 'vegetable pulav', 'veg pulav'], may: 'basmati mixed' },
  'chicken-biryani': { is: ['chicken biryani', 'chicken biriyani'], may: 'hyderabadi dum' },
  paratha: { is: ['paratha', 'parantha'], may: 'wheat whole tawa' },
  'aloo-paratha': { is: ['aloo paratha', 'potato paratha', 'aloo parantha', 'potato parantha'], may: 'stuffed' },
  naan: { is: ['naan'], may: 'butter tandoori bread' },
  dosa: { is: ['dosa'], may: 'sada' },
  samosa: { is: ['samosa'], may: 'aloo potato vegetable veg punjabi' },
  chole: { is: ['chole', 'chana masala', 'channa masala', 'chickpea curry'], may: 'masala punjabi' },
  'rajma-curry': { is: ['rajma', 'rajma curry', 'rajma masala', 'kidney bean curry'], may: 'rajmah punjabi' },
  'aloo-gobi': { is: ['aloo gobi', 'aloo gobhi'], may: 'sabzi sabji dry' },
  'bhindi-sabzi': { is: ['bhindi sabzi', 'bhindi sabji', 'bhindi fry', 'bhindi masala', 'stir fried okra'], may: 'dry okra' },
  sambar: { is: ['sambar', 'sambhar'], may: 'vegetable veg' },
  pizza: { is: ['pizza'], may: 'veg vegetable cheese thin crust' },
  'veg-burger': { is: ['veg burger', 'vegetable burger', 'veggie burger', 'aloo tikki burger'] },
  noodles: { is: ['noodle', 'chow mein', 'chowmein'], may: 'veg vegetable hakka stir fried cooked' },
  'potato-chips': { is: ['potato chip', 'aloo chip', 'potato crisp'], may: 'salted' },
  biscuits: { is: ['biscuit'], may: 'marie tea glucose digestive' },
  chocolate: { is: ['chocolate'], may: 'dark milk bar', not: /chocolate milk|hot chocolate|milk with/i },
  'ice-cream': { is: ['ice cream'], may: 'vanilla chocolate strawberry scoop' },
  cornflakes: { is: ['cornflake', 'corn flake'], may: 'cereal milk with' },
  buttermilk: { is: ['buttermilk', 'chaas', 'chaach'], may: 'masala spiced salted low skim' },
  'milk-coffee': { is: ['milk coffee', 'latte', 'cappuccino', 'filter coffee', 'flat white'], may: 'coffee milk with hot sugar' },
  rasam: { is: ['rasam'], may: 'tomato tamarind with lemon pepper tamatar' },
  'masala-dosa': { is: ['masala dosa', 'dosa with potato'] },
  'medu-vada': { is: ['medu vada', 'vada', 'urad dal vada'], may: 'medu plain' },
  'coconut-chutney': { is: ['coconut chutney', 'nariyal chutney'] },
  'curd-rice': { is: ['curd rice', 'dahi chawal', 'dahi bhaat', 'thayir saadam'], may: 'yogurt' },
  'lemon-rice': { is: ['lemon rice', 'chitranna', 'pulihora'], may: 'nimbu' },
  pongal: { is: ['pongal'], may: 'ven' },
  appam: { is: ['appam'], may: 'palappam' },
  avial: { is: ['avial', 'aviyal'] },
  'jowar-roti': { is: ['jowar roti', 'jowar bhakri', 'sorghum roti'], may: 'chapati' },
  'bajra-roti': { is: ['bajra roti', 'bajra bhakri', 'pearl millet roti'], may: 'chapati' },
  'ragi-roti': { is: ['ragi roti', 'finger millet roti', 'nachni roti'], may: 'chapati bhakri' },
  'ragi-porridge': { is: ['ragi porridge', 'ragi malt', 'ragi java', 'ragi ambali', 'finger millet porridge'], may: 'with milk' },
  'sabudana-khichdi': { is: ['sabudana khichdi', 'sabudana khichri', 'sago khichdi', 'sabudana khitchdi'], may: 'khichri khitchdi sago' },
  makhana: { is: ['makhana', 'fox nut', 'phool makhana'], may: 'roasted salted masala' },
  'mixed-vegetable-sabzi': { is: ['mixed vegetable', 'mix veg', 'mixed veg', 'mixed vegetable curry', 'vegetable sabzi'], may: 'sabzi sabji curry cooked vegetable' },
  'baingan-bharta': { is: ['baingan bharta', 'baingan bhartha', 'brinjal bhartha'], may: 'brinjal aubergine eggplant roasted mashed' },
  'lauki-sabzi': { is: ['lauki sabzi', 'lauki sabji', 'lauki', 'ghiya sabzi', 'bottle gourd curry', 'cooked lauki'], may: 'bottle gourd curry cooked sabzi' },
  kadhi: { is: ['kadhi'], may: 'pakora pakoda pakodi punjabi with besan' },
  raita: { is: ['raita'], may: 'cucumber kheere yoghurt yogurt curd' },
  'mutton-curry': { is: ['mutton curry', 'mutton rogan josh', 'rogan josh', 'lamb curry', 'mutton masala'] },
  'prawn-curry': { is: ['prawn curry', 'jhinga curry', 'shrimp curry'], may: 'with coconut' },
  'fish-fry': { is: ['fish fry', 'fried fish', 'machli fry'], may: 'tali hui machli masala' },
  puri: { is: ['puri', 'poori'], may: 'bread' },
  'pumpkin-seeds': { is: ['pumpkin seed'], may: 'raw roasted salted kernel dried hulled' },
  'jeera-aloo': { is: ['jeera aloo', 'cumin potato'], may: 'sabzi dry' },
  'sweet-lassi': { is: ['lassi', 'sweet lassi'], may: 'meethi' },
  // The app's dishes under the other names people have for them.
  'boiled-eggs': { is: ['egg', 'anda', 'egg boiled or poached'], may: 'whole boiled hard soft cooked', not: /^poached|cooked, poached/i },
  'plain-omelette': { is: ['omelette', 'omelet', 'omlet', 'egg omelet or scrambled egg'], may: 'egg whole cooked anda' },
  'plain-dal': { is: ['dal', 'daal'], may: 'cooked tadka fry toor tur arhar yellow lentil' },
  'oatmeal-porridge': { is: ['oats porridge', 'oatmeal', 'oats'], may: 'porridge cooked rolled quick or' },
  'boiled-chickpeas': { is: ['chickpea', 'kabuli chana'], may: 'boiled cooked from canned dried' },
  'plain-rajma': { is: ['kidney bean', 'boiled rajma'], may: 'red boiled cooked from canned dried rajma' },
  'boiled-soybeans': { is: ['soybean cooked', 'soybean boiled'] },
  'boiled-lobia': { is: ['black eyed pea', 'boiled lobia'], may: 'boiled cooked from canned dried' },
  'low-fat-hung-curd': { is: ['hung curd', 'greek yogurt', 'greek yoghurt', 'greek curd'], may: 'whole milk low nonfat reduced full high protein' },
  'protein-shake-in-water': { is: ['protein shake', 'whey protein', 'whey shake', 'whey'], may: 'powder water in with isolate concentrate scoop vanilla protein shake' },
  'protein-shake-in-toned-milk': { is: ['protein shake milk', 'whey milk'], may: 'protein shake whey in with toned low skim whole vanilla' },
  'roasted-chicken-breast': { is: ['chicken breast'], may: 'grilled roasted baked broiled or boneless skinless skin not eaten cooked' },
  'chicken-curry': { is: ['chicken curry', 'murgh curry'] },
  'khaman-dhokla': { is: ['dhokla', 'khaman'] },
  'besan-chilla': { is: ['chilla', 'cheela', 'chila'], may: 'besan chickpea flour' },
  'paneer-chilla': { is: ['paneer chilla', 'paneer cheela'], may: 'stuffed besan' },
  'rava-upma': { is: ['upma'], may: 'rava suji semolina' },
  'egg-white': { is: ['egg white'], may: 'boiled cooked' },
  'egg-bhurji': { is: ['egg bhurji', 'anda bhurji'] },
  'egg-curry': { is: ['egg curry', 'anda curry'] },
  'butter-chicken': { is: ['butter chicken', 'murgh makhani', 'chicken makhani'] },
  'roast-chicken': { is: ['roast chicken', 'roasted chicken'] },
  tuna: { is: ['tuna'], may: 'canned in water oil drained light chunk fish' },
  'keema-matar': { is: ['keema matar', 'mutton keema'] },
  idli: { is: ['idli', 'idly'], may: 'steamed rice cake' },
  poha: { is: ['poha'], may: 'kanda onion flattened rice' },
  uttapam: { is: ['uttapam', 'uthappam'], may: 'vegetable veg onion' },
  'kadhai-paneer': { is: ['kadhai paneer', 'kadai paneer', 'karahi paneer'] },
  'methi-thepla': { is: ['thepla'], may: 'methi' },
  'moong-dal': { is: ['moong dal', 'mung dal'], may: 'yellow cooked tadka', not: /\b(whole|sabut|sprouted)\b/i },
  'chana-dal': { is: ['chana dal', 'channa dal'], may: 'cooked tadka' },
  'poshtik-khichdi': { is: ['khichdi', 'khichri'], may: 'dal moong vegetable veg masala' },
  'seviyan-porridge': { is: ['seviyan', 'sevai', 'vermicelli kheer'], may: 'kheer porridge vermicelli sweet milk' },
  'stir-fried-moong-sprouts': { is: ['moong sprout', 'sprouted moong', 'bean sprout'], may: 'stir fried steamed boiled cooked' },
  'sprouted-moong-salad': { is: ['sprout salad'], may: 'moong sprouted' },
};

/** A word as it is compared: one of several and one alone are the same. */
const one = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('oes') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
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
const MEAT = /\b(chicken|mutton|lamb|beef|pork|bacon|ham|sausages?|turkey|poultry|duck|veal|steak|liver|pepperoni|salami|chorizo|frankfurters?|seafood|squid|clams?|oysters?|lobster|anchov(?:y|ies)|sardines?|meat|meatballs?|keema|fish|tuna|salmon|prawns?|shrimps?|crab|eggs?|omelette?s?)\b/i;
/** Said first, these are green and cooked as a vegetable: "Raw mango", but not the "Mango, raw" of the food list. */
const UNRIPE = /^(raw|green|unripe|kach+[ai]) (banana|kela|mango|aam|papaya|papita)/i;

const KNOWN = Object.entries(RULES).map(([k, r]) => ({ k, is: r.is.map(words), all: new Set([...soft, ...r.is.flatMap(words), ...words(r.may ?? '')]) }));
/** The picture whose words are the words of this name, the closest one: "Greek yogurt" is more than "yogurt". */
function whole(name: string, has: (k: string) => boolean, full = name): string | undefined {
  const ws = new Set(words(name));
  if (UNRIPE.test(name.trim())) return undefined;
  let best: string | undefined,
    most = 0;
  for (const { k, is, all } of KNOWN) {
    if (!has(k) || RULES[k].not?.test(full) || [...ws].some((x) => !all.has(x))) continue;
    const n = Math.max(...is.map((p) => (p.every((x) => ws.has(x)) ? p.length : 0)));
    if (n > most) [best, most] = [k, n];
  }
  return best;
}
const file = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The picture for a food by its name, or none. A dish is shown by what stands before "with" ("Oats with whey and milk"),
 * as in Meals, but never a veg picture for a meal that has meat, fish or egg beside it. `meal`: the name of several foods,
 * which goes by the first one it names ("Rajma, rice and salad"). A food by itself has commas that say what kind it is.
 */
export function foodPic(name: string, has: (k: string) => boolean, meal = false): string | undefined {
  const as = (s: string) => (has(file(s)) ? file(s) : whole(s, has, name));
  name = name.replace(/, (home style|homemade)$/i, '');
  const all = as(name);
  if (all) return all;
  // "Spinach paneer (palak paneer)": the same dish by two names, and one of them is enough. Two words at least, because one
  // word in brackets often says what kind it is: "Soup (tomato)".
  const two = /^([^()]+) \(([^()]+)\)$/.exec(name);
  for (const s of two ? [two[1], ...two[2].split(/ or |, /)] : []) {
    const one = words(s).length > 1 ? as(s) : undefined;
    if (one) return one;
  }
  const main = name.split(meal ? /,? with |, | and | & /i : /,? with /i)[0],
    beside = name.slice(main.length),
    pic = beside ? as(main) : undefined;
  // What a sauce is made of changes the look of all of it: a pasta with cream sauce is not the red one.
  if (!pic || RULES[pic]?.alone || /sauce|gravy/i.test(beside) || (MEAT.test(beside) && !MEAT.test(main))) return undefined;
  return pic;
}
