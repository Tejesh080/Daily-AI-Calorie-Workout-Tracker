// Everyday names for the foods of the database. The US data names a food from the general to the particular, with codes
// in it ("Yogurt, Greek, low fat milk, plain", "Rice, cooked, NFS"); the Indian data gives every spelling of a dish
// ("Potato parantha/paratha (Aloo ka parantha/paratha)"). Search and saved entries keep the name as the data has it, so
// nothing gets harder to find and nothing saved changes: only what is shown goes through here (shownName(), and
// entryName() in src/foods.ts for something logged).

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const has = (o: Record<string, string>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The parts between commas, leaving a comma inside brackets alone. */
function partsOf(s: string): string[] {
  const out: string[] = [];
  let from = 0,
    depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ',' && !depth) {
      out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(s.slice(from).trim());
  return out.filter(Boolean);
}

/** Names that need words of their own. */
const OWN: Record<string, string> = {
  // A dish is written as any other food: "Paneer, palak Paneer and roti" stood on Saved.
  'Palak Paneer': 'Palak paneer',
  'Kadhai Paneer': 'Kadhai paneer',
  'Sweet Lassi (Meethi lassi)': 'Sweet lassi (meethi lassi)',
  'Ghiya/Lauki Kofta Curry': 'Lauki kofta curry',
  'Gulab Jamun with khoya': 'Gulab jamun with khoya',
  'Hariyali Fish Tikka': 'Hariyali fish tikka',
  'Nutritional powder mix, whey based, NFS': 'Whey protein powder',
  'Nutritional powder mix, protein, NFS': 'Protein powder',
  'Nutritional powder mix, protein, soy based, NFS': 'Soy protein powder',
  'Nutritional powder mix, protein, light, NFS': 'Protein powder, light',
  'Beverages, Protein powder whey based': 'Protein powder, whey',
  'Beverages, Protein powder soy based': 'Protein powder, soy',
  'Beverages, carbonated, orange': 'Orange soda',
  'Alcoholic beverage, rice (sake)': 'Sake (rice wine)',
  // By what they are in India: the same flour, sugar and fat, and coffee with as much milk.
  'Cookie, animal': 'Glucose biscuit (Parle-G style)',
  'Coffee, cafe con leche': 'Filter coffee with milk',
  'Coffee, cafe con leche, decaffeinated': 'Coffee with milk, decaffeinated',
  'Candies, milk chocolate': 'Milk chocolate',
  'Candies, MARS SNACKFOOD US, MILKY WAY Bar': 'Nougat and caramel bar (5 Star style)',
  'Cookie, chocolate sandwich': 'Chocolate cream biscuit (Oreo or Bourbon style)',
  'Sugar, brown': 'Jaggery or brown sugar',
  'Cereal, granola': 'Granola or muesli',
  'Textured vegetable protein, dry': 'Soya chunks, dry',
  // What stands in the kitchen, by the name on the packet there.
  'Pigeon peas (red gram), mature seeds, raw': 'Toor dal (arhar), raw',
  'Lentils, pink or red, raw': 'Masoor dal (red lentils), raw',
  'Lentils, raw': 'Whole masoor (lentils), raw',
  'Mung beans, mature seeds, raw': 'Moong dal (mung beans), raw',
  'Mungo beans, mature seeds, raw': 'Urad dal (black gram), raw',
  'Chickpeas (garbanzo beans, bengal gram), mature seeds, raw': 'Chana (chickpeas), raw',
  'Beans, kidney, red, mature seeds, raw': 'Rajma (red kidney beans), raw',
  'Rice, white, long-grain, regular, raw, unenriched': 'White rice, raw',
  'Chickpea flour (besan)': 'Besan (gram flour)',
  'Semolina, unenriched': 'Suji or rava (semolina)',
  'Wheat flour, white, all-purpose, enriched, unbleached': 'Maida (white flour)',
  'Tapioca, pearl, dry': 'Sabudana (sago), dry',
  'Snacks, corn-based, extruded, puffs or twists, cheese-flavor': 'Corn puffs (Kurkure style)',
  'Bread, chappatti or roti': 'Chapati or roti, ready-made',
  'Bread, crumbs, dry, grated, plain': 'Breadcrumbs, dry, plain',
  'Butter, Clarified butter (ghee)': 'Ghee (clarified butter)',
  'Candies, Tamarind': 'Tamarind candy',
  'Candies, hard': 'Hard candy',
  'Candies, chocolate, dark, NFS (45-59% cacao solids 90%; 60-69% cacao solids 5%; 70-85% cacao solids 5%)': 'Dark chocolate',
  'Fish, cake or patty': 'Fish cake or patty',
  'Fish, stick': 'Fish finger (fish stick)',
  'Ginger root, raw': 'Ginger, raw',
  'Kiwi fruit, raw': 'Kiwi',
  'Milk, whole': 'Whole milk (3.25%)',
  'Mutton, cooked, roasted (Navajo)': 'Mutton, roasted',
  'Oil, corn, peanut, and olive': 'Corn, peanut and olive oil',
  'Snacks, popcorn, cakes': 'Popcorn cakes',
  'Walnuts, excluding honey roasted': 'Walnuts',
  'Yogurt, low fat milk, plain': 'Curd (plain yogurt), low fat',
  'Yogurt, nonfat milk, plain': 'Curd (plain yogurt), fat free',
  'Yogurt, whole milk, plain': 'Curd (plain yogurt), whole milk',
  "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)": 'Whole wheat flour (atta)',
  'Banana groundnut paste/puree': 'Banana and peanut paste',
  'Black channa curry/Bengal gram curry (Kale chane ki curry)': 'Black chana curry (kale chane ki curry)',
  'Black channa pulao/ Bengal gram pulao (Kale chane ka pulao)': 'Black chana pulao (kale chane ka pulao)',
  'Cabbage rolls (curry) ((Pattagobhi rolls)(curry))': 'Cabbage rolls, curry (pattagobhi rolls)',
  'Cabbage rolls (dry) ((Pattagobhi rolls) (dry))': 'Cabbage rolls, dry (pattagobhi rolls)',
  'Chapati/Roti': 'Roti (chapati)',
  "Crispy okra/Crispy lady's fingers (Karare bhindi)": 'Crispy okra (karare bhindi)',
  'Dahi vadas/Dahi bhalla': 'Dahi vada (dahi bhalla)',
  'Eggplant/Brinjal rice (Vangi bhat)': 'Brinjal rice (vangi bhat)',
  'Garlic chutney/Poondu chutney (Lahasun ki chutney)': 'Garlic chutney (lahasun ki chutney)',
  'Indian style egg bhujia (Anda bhujia (Indian style))': 'Egg bhujia (anda bhujia)',
  'Jackfruit/Kathal (dry)': 'Jackfruit, dry (kathal)',
  'Masala dosa paneer fillings': 'Masala dosa with paneer filling',
  "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)": 'Okra fry (bhindi sabzi)',
  'Paneer shaslik/tikka': 'Paneer tikka (shashlik)',
  'Sago cutlet/vadas (Sabudana cutlet/vadas)': 'Sago vada (sabudana vada)',
  'Saunth/Sonth chutney with tamarind/imli': 'Saunth chutney with tamarind',
  'Split bengal gram burfi/fudge (Channa dal burfi)': 'Chana dal burfi',
};

/** Notes of the people who measured, not of the person who eats. */
const CODE = /^(?:NFS|NS as to .+|mature seeds|from raw|drained|fluid|unspecified type|MARS SNACKFOOD US|M&M MARS)$/;
/** A part said in plainer words. An empty one is left out. */
const SAID: Record<string, string> = {
  'lean only eaten': 'lean only',
  'lean and fat eaten': 'lean and fat',
  'dry heat': '',
  'moist heat': '',
  'from dried': 'cooked',
  'from canned': 'canned',
  'fat added': 'with added fat',
  'fried no added fat': 'fried, no added fat',
  'whole-wheat': 'whole wheat',
  'gluten-free': 'gluten free',
  'home recipe': 'homemade',
  'prepared from recipe': 'homemade',
  'prepared-from-recipe': 'homemade',
  'prepared-by-recipe': 'homemade',
  'made from home recipe': 'homemade',
  'commercially prepared': 'ready-made',
  reconstituted: 'made with water',
  'flavors other than chocolate': 'not chocolate',
  'flavors other than fruit': 'not fruit',
  'skin / coating eaten': 'with skin and coating',
  'skin / coating not eaten': 'without skin or coating',
  'coating eaten': 'with coating',
  'coating not eaten': 'without coating',
};
/** American kitchen words in the words of an Indian or Australian kitchen. */
const WORDS: [RegExp, string][] = [
  [/\bseparable fat\b/g, 'fat only'],
  [/\bseparable /g, ''],
  [/\bpan-broil(?:ed)?\b/g, 'pan-grilled'],
  [/\bgrilled or broiled\b/g, 'grilled'],
  [/\bbroiled\b/g, 'grilled'],
  [/\bsauteed\b/g, 'pan-fried'],
  [/\b(skin|peel) not eaten\b/g, 'without $1'],
  [/\b(skin|peel) eaten\b/g, 'with $1'],
  [/\b[Ee]gg omelet\b/g, 'Omelette'],
  [/\bomelet(s?)\b/g, 'omelette$1'],
  [/\bFlavor/g, 'Flavour'],
  [/[- ]flavor/g, ' flavour'],
  [/\bflavor/g, 'flavour'],
  [/\bfiber\b/g, 'fibre'],
  [/\b([Cc])hili\b/g, '$1hilli'],
  [/\blowfat\b/g, 'low fat'],
  [/\bnonfat(?: or fat[- ]free)?\b|\bfat-free\b/g, 'fat free'],
  // "Shrimp salad" is prawn salad, "Shrimp, dried" is prawns.
  [/\bShrimp\b(?= (?!and |or |with |in )[a-z])/g, 'Prawn'],
  [/\bshrimp\b(?= (?!and |or |with |in )[a-z])/g, 'prawn'],
  [/\bShrimp\b/g, 'Prawns'],
  [/\bshrimp\b/g, 'prawns'],
];
/** Shouted brand names in ordinary letters: "CREAM OF WHEAT" is Cream of Wheat. BBQ and KFC stay as they are. */
const calm = (s: string) =>
  s.replace(/McDONALD'S/g, "McDonald's").replace(/\b[A-Z][A-Z']*(?:[ -][A-Z][A-Z']*)*\b/g, (run) =>
    run.replace(/[^A-Z]/g, '').length < 4
      ? run
      : run.replace(/[A-Z][A-Z']*/g, (w, at: number) => (at && /^(?:OF|AND|WITH|THE|IN|TO)$/.test(w) ? w.toLowerCase() : w.length < 4 && !/[AEIOUY]/.test(w) ? w : w[0] + w.slice(1).toLowerCase())),
  );
const said = (x: string) => WORDS.reduce((s, [a, b]) => s.replace(a, b), calm(has(SAID, x) ? SAID[x] : x)).replace(/(\d+) proof/, (_, n: string) => `${+n / 2}% alcohol`);

/** Ways of cooking: after "cooked" one of these says it all. */
const COOKED = /^(?:baked|boiled|hard-boiled|braised|grilled|fried|microwaved|pan-|roasted|simmered|steamed|stewed|stir-fried|toasted)/;
/** A word like this after the food's name says how it is, not which one it is, so it never goes in front of a long name. */
const STATE = /^(?:raw|cooked|baked|boiled|braised|grilled|fried|roasted|steamed|stewed|smoked|toasted|dried|dry|canned|fresh|frozen|pickled|battered|breaded|coated|mixed species|with|without|from|made|for|other|plain|regular|low calorie|reduced|formulated|roe|broth|hard|homemade|ready|as |no |not |all )/i;

/** Heads that only say which shelf the food is on: "Fish, salmon, raw" is salmon. */
const SHELF = /^(?:Fish|Nuts|Seeds|Spices|Snacks|Beverages|Alcoholic [Bb]everage|Crustaceans|Mollusks|Candies|Game meat|Cereals(?: ready-to-eat)?|Fast [Ff]oods?|Leavening agents)$/;
/** After these, a second part that is a food by itself: "Bread, naan" is naan, "Soup, clam chowder" is clam chowder. */
const ALONE: [RegExp, RegExp][] = [
  [/^Bread$/, /^(?:chapp?att?i|naan|paratha|puri|cornbread)\b/],
  [/^Coffee$/, /^(?:latte|cafe|cappuccino|iced|espresso|macchiato|mocha)\b/i],
  [/^Tea$/, /^kombucha$/],
  [/^Milk$/, /^buttermilk$/],
  [/^Soft drink$/, /^(?:cola|root beer|ginger ale|cream soda)$/],
  [/^Potato(?:es)?$/, /(?:fries|hash brown)$/],
  [/^Soup$/, /(?:broth|chowder|bisque|stew|soup|gazpacho|borscht|bouillabaisse|pho|pozole)$/i],
  [/^Cake$/, /(?:cakes?|gingerbread|torte)$/],
  [/^Cookies?$/, /(?:brownies?|gingersnaps|biscotti|macaroon|crackers|bars?|ladyfingers?|biscuit|rugelach|meringue)$/],
  [/^Pie$/, /pies$/],
  [/^Sauce$/, /(?:sauce|salsa|pesto|sofrito)$/],
  [/^Salad dressing$/, /(?:dressing|mayonnaise)$/],
  [/^Cheese$/, /cheese$/],
  [/^Sausage$/, /sausage$/],
  [/^Peppers$/, /^jalapenos$/],
  [/^Candy$/, /(?:leather|snacks|licorice|lollipop|brittle|taffy|marshmallow|caramel)$/],
];

/** Foods whose kind goes in front, as people say it: "Rice, white" is white rice. */
const KIND_FIRST =
  /^(?:Yogurt|Rice|Bread|Cheese|Milk|Milk powder|Oil|Soup|Tea|Coffee|Chocolate|Wheat flour|Corn flour|Cornmeal|Oats|Cookies?|Cake|Cake or cupcake|Pie|Muffins?|Rolls?|Bagel|Croissants?|Biscuits?|Crackers|Pastry|Pancakes|Waffle|Doughnut|Puddings?|Ice creams?|Syrups|Sugars?|Juice|Soft drink|Vinegar|Beans|Peas|Lentils|Onions|Pepper|Peppers|Cabbage|Mushrooms|Corn|Squash|Lettuce|Tomato(?:es)?|Potato(?:es)?|Sweet potato|Tofu|Cream|Salad dressing|Sauce|Gravy|Pasta|Noodles|Sausage|Pizza|Vegetables?|Shortening|Water|Wine|Beer|Butter|Popcorn)$/;
/** The words a kind is made of. Anything else stays after the comma, also what a person typed ("Rice, my way"). */
const KIND = new Set(
  `white whole black brown green red yellow pink orange purple blue dark wild sweet light heavy sour hot iced instant brewed decaffeinated herbal soft firm extra hard mixed
  whole-grain low fat reduced free skim lactose goat sheep buffalo indian soy almond coconut rice corn oat bran wheat grain cracked rye multigrain multi-grain sprouted barley
  pita potato pumpkin raisin fruit vegetable egg cinnamon garlic onion cheese nut oatmeal banana sourdough dough gluten high protein milk condensed evaporated semisweet
  french vienna italian greek irish cuban mexican spanish swiss american english danish chinese japanese polish german turkish thai boston
  cheddar cottage cream feta gouda edam mozzarella parmesan provolone ricotta colby jack brie roquefort camembert monterey muenster gruyere romano neufchatel fontina
  flaxseed olive sunflower safflower canola sesame peanut mustard palm soybean cottonseed grapeseed avocado walnut hazelnut germ
  chicken noodle noodles beef tomato mushroom pea bean lentil split minestrone vegetarian turkey fish prawn prawns miso wonton ramen celery asparagus chow mein
  chocolate chip vanilla strawberry blueberry cherry lemon apple peach berry butter sugar shortbread molasses sandwich wafer wafers marshmallow fudge caramel pecan custard meringue pound sponge carrot
  maple malt powdered granulated turbinado balsamic cider wine kidney pinto navy fava snap mung adzuki northern great turtle small baked chilli winter summer
  shiitake oyster portabella portabello enoki straw savoy napa jalapeno serrano bell romaine arugula iceberg butterhead leaf russet
  barbecue pasta pizza teriyaki tartar steak enchilada hoisin plum duck worcestershire horseradish ranch caesar buttermilk poppyseed honey coleslaw thousand island
  mashed scalloped roasted boiled whipped clarified unsalted salted tap bottled tonic mineral bubble ginger nonalcoholic flavoured
  dinner hamburger dog plain or and of`.split(/\s+/),
);

/** Only a plain word loses its capital in the middle of a name: "Cooked bean sprouts", but "Cooked Brussels sprouts". */
const PROPER = /^(?:Brussels|English|French|Danish|Irish|Italian|Mexican|Chinese|Japanese|Korean|Thai|Greek|Swiss|Boston|Caesar|Cobb|Polish|German|Indian|Jerusalem|Swedish|Vienna|Worcestershire|[A-Z]\S*[A-Z'])/;
export const lower = (s: string) => (PROPER.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** The data names these in the plural, which nobody says of one kind: "Vanilla ice cream". */
const ONE: Record<string, string> = { 'Ice creams': 'ice cream', Syrups: 'syrup', Sugars: 'sugar', Puddings: 'pudding' };

/** Fruit is eaten raw unless it says otherwise, and in India a "raw banana" is a vegetable. */
const FRUIT = /^(?:Apples?|Apricots?|Bananas?|Blackberries|Blueberries|Cantaloupe|Cherries|Dates|Figs?|Grapes|Grapefruit|Guavas?(?: \(.*\))?|Honeydew(?: melon)?|Kiwi ?fruit|Lemons?|Limes?|Lychees?|Mangos?|Nectarines?|Oranges?|Papayas?|Peach(?:es)?|Pears?|Pineapple|Plums?|Pomegranates?|Raspberries|Strawberries|Tangerines?|Watermelon)$/;

/** "Cereal, corn squares, flavored": corn squares cereal. Flakes, granola and shredded wheat say it by themselves. */
function cerealName(p: string[]): string[] {
  const [kind, ...rest] = p.slice(p[1] === 'other' ? 2 : 1);
  if (!kind || kind === 'ready-to-eat') return ['Breakfast cereal', ...rest];
  if (kind !== 'wheat flakes' && /(?:flakes|granola|shredded wheat)$/.test(kind)) return [cap(kind), ...rest];
  const [what, more] = kind.split(' with ');
  return [`${cap(what)} cereal${more ? ` with ${more}` : ''}`, ...rest];
}

function usName(raw: string): string {
  let p = partsOf(raw.replace(/\s*\((?:[Ii]ncludes|industrial)\b[^)]*\)| or NFS\b/g, '').replace(/\s+/g, ' '));
  // "baked, broiled, or roasted" is one part of the name, not three.
  p = p.reduce<string[]>((a, x) => (/^(?:or|and) /.test(x) && a.length > 1 ? [...a.slice(0, -1), `${a[a.length - 1]} ${x}`] : [...a, x]), []);
  p = p.filter((x, i) => !i || !CODE.test(x)).flatMap((x) => partsOf(said(x)));
  // Said twice: "cooked, boiled", "Quaker, Quaker Oat Life".
  p = p.filter((x, i) => x !== p[i - 1] && !(x === 'cooked' && COOKED.test(p[i + 1] ?? '')) && !(p[i + 1] ?? '').toLowerCase().startsWith(`${x.toLowerCase()} `));

  // What India and Australia call a biscuit is a cookie there, and an American biscuit is a soft bun.
  p[0] = p[0].replace(/^Biscuits?\b/, 'American biscuit');
  if (p[0] === 'Peppers' && /^(?:sweet|raw|green|red)$/.test(p[1] ?? '')) p = ['Capsicum', ...p.slice(p[1] === 'sweet' ? 2 : 1)];
  // Nobody drinks raw juice.
  if (/\bjuice$/.test(p[0])) p = p.map((x) => (x === 'raw' ? 'fresh' : x));
  if (p[0] === 'Cereal' && p.length > 1) p = cerealName(p);
  if (SHELF.test(p[0]) && /^(?:distilled|carbonated)$/.test(p[1] ?? '') && p[2]) {
    p = p.slice(2);
    p[0] = cap(p[0].replace(/^all (?=\()/, 'spirits '));
  } else if (p.length > 1 && SHELF.test(p[0]) && !STATE.test(p[1])) {
    p = p.slice(1);
    if (/^wine$/i.test(p[0]) && p[1] === 'table') p.splice(1, 1);
    p[0] = cap(p[0]);
  } else if (p.length > 1 && ALONE.some(([h, x]) => h.test(p[0]) && x.test(p[1]))) p = [cap(p[1]), ...p.slice(2)];
  if (p[0] === 'Corn-based' && p[1] === 'extruded') p = [`Corn ${(p[2] ?? 'snack').replace(/^onion flavour$/, 'snack, onion flavour')}`, ...p.slice(3)];
  if (p[0] === 'Babyfood') p[0] = 'Baby food';
  if (/^Nutritional powder mix/.test(p[0])) p[0] = p[0].replace('Nutritional powder mix', 'Nutrition powder');
  if (p[0] === 'Milk' && p[1] === 'dry') p = ['Milk powder', ...p.slice(2)];

  if (p[0] === 'Egg') {
    if (p[1] === 'whole' && p[2]) p.splice(1, 1);
    else if (/^(?:white|yolk)(?: only)?$/.test(p[1] ?? '')) p = [`Egg ${p[1].split(' ')[0]}`, ...p.slice(2)];
    p = p.filter((x, i) => !(x === 'fresh' && p[i - 1] === 'raw'));
  } else if (p[0] === 'Chicken' && /^broilers? or fryers$|^broiler$/.test(p[1] ?? '')) {
    p.splice(1, 1);
    if (/^(?:breast|back|drumstick|leg|neck|thigh|wing)$/.test(p[1] ?? '')) p = [`Chicken ${p[1]}`, ...p.slice(2)];
  } else if (/^(?:Beef|Chicken|Lamb|Pork|Turkey|Veal)$/.test(p[0]) && p[1] === 'ground') p = [`Minced ${lower(p[0])}`, ...p.slice(2)];
  else if (/^(?:Corn|Millet|Rice|Wheat)$/.test(p[0]) && p[1] === 'puffed') p = [`Puffed ${lower(p[0])}`, ...p.slice(2)];
  else if (p.length > 1 && KIND_FIRST.test(p[0])) {
    // The milk a yogurt is made of says how fat it is.
    if (p[0] === 'Yogurt') p = p.map((x) => x.replace(/^(low fat|fat free) milk$/, '$1'));
    const [, kind, note = ''] = /^(.*?)(\s*\([^()]*\))?$/.exec(p[1])!;
    const words = kind.toLowerCase().split(/\s+/);
    if (kind && !(p[0] === 'Yogurt' && /\bmilk$/.test(kind)) && words.length <= 4 && words.every((w) => KIND.has(w)) && !/^(?:or|and|of|plain)$/.test(words[0]) && !/ (?:or|and|of)$/.test(kind)) p = [`${cap(kind)} ${ONE[p[0]] ?? lower(p[0])}${note}`, ...p.slice(2)];
  }
  if (p.length === 2 && p[1] === 'raw' && FRUIT.test(p[0])) p.pop();
  // Two words read better the way people say them: "Cooked bean sprouts".
  if (p.length === 2 && /^(?:cooked|canned|frozen|pickled|steamed|mashed|creamed|stewed|smoked|sprouted|puffed|stuffed)$/.test(p[1]) && !/[(/]| with | and /.test(p[0])) p = [`${cap(p[1])} ${lower(p[0])}`];
  return cap(p.join(', '));
}

/** One spelling for each Indian dish, and its Hindi or regional name in brackets, in small letters. */
const SPELLING: [RegExp, string][] = [
  [/parantha\/paratha/gi, 'paratha'],
  [/omelette\/omlet/gi, 'omelette'],
  [/pakora\/pakoda|pakoda/gi, 'pakora'],
  [/biryani\/biriyani/gi, 'biryani'],
  [/(?:chilla\/cheela|cheela\/chilla)(?:\/savory pancake)?/gi, 'cheela'],
  [/khi(?:t)?ch(?:d|r)i(?:\/khich(?:d|r)i)?/gi, 'khichdi'],
  [/jeera\/zeera/gi, 'jeera'],
  [/jeere\/zeere/gi, 'jeere'],
  [/sabzi\/sabji\/subji/gi, 'sabzi'],
  [/saunth\/sonth/gi, 'saunth'],
  [/\bchanna\b/gi, 'chana'],
  [/\brajmah\b/gi, 'rajma'],
  [/shaslik/gi, 'shashlik'],
  [/ghiya\/lauki/gi, 'lauki'],
  [/zimikand\/suran/gi, 'suran'],
  // One of two names for the same thing, by the dish it is usually said with.
  [/suji\/rava(?= (?:idli|dosa|upma))/gi, 'rava'],
  [/suji\/rava/gi, 'suji'],
  [/semiya\/seviyan(?= upma)/gi, 'semiya'],
  [/semiya\/seviyan/gi, 'seviyan'],
];
/** What stands in brackets: small letters, and at most two of the names a dish has. */
const inBrackets = (x: string) =>
  `(${x.trim().toLowerCase().replace(/\b(?:indian|english|chinese|bengal)\b/g, cap).split(/\s*[/;]\s*/).slice(0, 2).join(' or ')})`;
function indianName(raw: string): string {
  let s = raw;
  for (const [a, b] of SPELLING) s = s.replace(a, (m) => (/^[A-Z]/.test(m) ? cap(b) : b));
  s = s
    .replace(/\s*\/\s*/g, '/')
    // "Pea potato sandwich (toasted) (Matar aloo ka sandwich)": the first bracket is part of the name.
    .replace(/^([^()]+?) \(([^()]+)\) ?\((.+)\)$/, (_, n: string, how: string, own: string) => `${n}, ${lower(how)} (${own.replace(/\s*\([^()]*\)/g, '').replace(/[()]/g, '')})`)
    .replace(/\(([^()]*)\)/g, (_, x: string) => inBrackets(x))
    // A name in brackets that only repeats the name says nothing.
    .replace(/^(.+?) \((.+)\)$/, (m, a: string, b: string) => (a.toLowerCase() === b.toLowerCase() ? a : m));
  return s.replace(/^([A-Z]\S*) ([A-Z][a-z]+)$/, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).trim();
}

const known = new Map<string, string>();
/**
 * A database food's name as people say it, the same for a name that is plain already. The id tells the two databases
 * apart; the person's own foods, barcodes and AI foods have ids of another kind and keep the name they were given.
 */
export function plainName(raw: string, id: number | string | null | undefined): string {
  const indian = /^i-/.test(String(id));
  if (typeof id !== 'number' && !indian) return raw;
  let s = known.get(raw);
  if (s === undefined) {
    // ’ as printed text has it; the databases have the mark of a keyboard.
    s = ((has(OWN, raw) ? OWN[raw] : indian ? indianName(raw) : usName(raw)) || raw).replace(/(\w)'(?=\w|\s|$)/g, '$1’');
    if (known.size > 2000) known.clear();
    known.set(raw, s);
  }
  return s;
}

/** The name to show for a food. */
export const shownName = (f: { name: string; id: number | string }) => plainName(f.name, f.id);

/** Just the food, for a line that names several: "Greek yogurt" of "Greek yogurt, low fat, plain". */
export const shortName = (name: string) => name.replace(/\s*\([^()]*\)/g, '').split(', ')[0].trim() || name;

/** Names in one line, as people list them: "Dal tadka, roti and cucumber raita". */
export function joinNames(names: string[]): string {
  const n = [...new Set(names)].map((x, i) => (i ? lower(x) : x));
  return n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
/** The same for foods, each by its short name. */
export const listNames = (names: string[]) => joinNames(names.map(shortName));
