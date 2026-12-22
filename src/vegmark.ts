import type { Food } from './foods';

/**
 * The veg mark of a food that came without one. Only the Indian recipes carry it in the data, so dal, rice and yogurt
 * had none beside a marked roti, which reads as "not veg". It is told from the name, and a wrong green dot is worse than
 * none: green only when every word of the name is known to be a plant, plain milk food, or says nothing about what is
 * in it. "Rice, fried" (egg), "Beans, refried" (lard), bread, cheese and anything with a word not listed stay unmarked.
 */
const KNOWN = `
apple apples apricot apricots avocado avocados banana bananas blackberry blackberries blueberry blueberries breadfruit cantaloupe carambola cherry cherries clementine clementines cranberry cranberries currants date dates durian fig figs fruit fruits
gooseberries grape grapes grapefruit guava guavas honeydew jackfruit jujube kiwi kiwifruit lemon lemons lime limes litchis longans loquats lychee mandarin mango mangos melon melons mulberries nectarine nectarines orange oranges papaya papayas passion
peach peaches pear pears persimmon persimmons pineapple plantain plantains plum plums pomegranate pomegranates prune prunes pummelo quince quinces raisin raisins rambutan raspberry raspberries rhubarb sapodilla soursop starfruit strawberry strawberries tamarind tamarinds tangerine tangerines watermelon berries citrus
alfalfa amaranth artichoke artichokes arugula asparagus bamboo basil beet beets broccoli brussels cabbage carrot carrots cassava cauliflower celeriac celery chard chayote chicory chives cilantro collards convolvulus coriander corn cress cucumber cucumbers dandelion drumstick eggplant endive fennel garlic ginger gourd greens hominy
jicama kale kohlrabi leek leeks lettuce lotus maitake morel mushroom mushrooms mustard okra olives onion onions parsley parsnip parsnips pepper peppers portabella potato potatoes pumpkin raab radish radishes rutabaga rutabagas scallions shallots shiitake spinach sprouts squash sweetpotato swiss taro tendergreen tomato tomatoes turnip turnips vegetable vegetables watercress yam yams yambean zucchini
adzuki bean beans blackeyed blackeyes broadbeans chickpeas cowpeas edamame fava garbanzo gram hyacinth legumes lentil lentils lima lupins moong mothbeans mung mungo navy pea peas pigeon pigeonpeas pinto turtle winged yardlong soy soybean soybeans soymilk tofu tempeh natto miso hummus
almond almonds brazil cashew cashews chestnuts coconut coconuts flax flaxseed chia ginkgo hazelnuts hemp macadamia nut nuts peanut peanuts pecan pecans pine pistachio poppy safflower seed seeds sesame sunflower tahini walnut walnuts
arrowroot barley bran buckwheat bulgur corn cornmeal cornstarch couscous farina flour flakes germ grain grits groats millet oat oats oatmeal popcorn puffs quinoa rice rye semolina sorghum spelt tapioca teff wheat
buttermilk butter cream curd dairy ghee lassi milk paneer yogurt canola cottonseed margarine oil olive palm
cocoa honey jams jaggery maple marmalade molasses nectar pickle pickled pickles preserves salt sugar sugars syrup syrups vanilla vinegar yeast
allspice anise bay caraway cardamom cayenne chamomile cinnamon cloves cumin curry fenugreek mace marjoram nutmeg oregano paprika rosemary saffron sage savory spice spices tarragon thyme turmeric
beverage beverages cappuccino chai cider coffee cola drink espresso juice juices latte lemonade mocha punch soda tea water agar kelp laver seaweed spirulina wakame
barfi bengal besan burfi channa chapati chappatti chutney dal dosa firni idli ladoo palak papad paratha puri roti saag sambar upma
all and any as by for from in kind no non not ns nfs of off on only or other than the to type types with without
added air american areas asian baby baked ball black blanched blend blue boiled bottled brewed brown bulb bulbs c california calcium canned carbonated carton cereal cereals chilled chinese chips chloride chopped chunky clarified cob commercial commercially concentrate condensed contains cooked creamy crude crushed cultured cut d decaffeinated decorticated defatted degermed dehydrated desiccated dessert diet diluted dried drained dry
ear eaten enriched european evaporated excluding extra fiber firm flesh florida flowers fluid fortified freeze french fresh frozen fuyu garden globe golden granules grated greek green half halves hard hearts heated heavy high home homemade hot hulled hull iced immature indian ingredient instant italian japanese kernel kernels koyadofu
lactose large leaf leaves leafy less light lightly liquid liquids lite long low lower lowfat made magnesium mashed mature meal medium microwave microwaved mineral mixed moisture napa natural nigari nonfat oriental original pack packed pak choi papad paste peel peeled pink plain plus pod pods popped portion powder powdered prepared pulp puree purple quick raw ready reconstituted red reduced refrigerated regular reheated rinsed ripe roasted root roots round salted sauteed savoy sections seeded serving shelf shoots short shredded
silken skim skin slices small smooth snack snacks snap sodium soft solids sour spring sprouted stable stalks steamed stems stewed stick straightneck crookneck acorn butternut hubbard scallop sulfate sulfured summer sun sweet sweetened tap tender thick thin tips toasted tops tropical tub unenriched unheated unprepared unroasted unsalted unsweetened used vacuum varieties variety vitamin vitamins volume whipped white whole wild winter yellow young
azumaya cubed foods house mori nasoya nu organic premium silk super usa vitasoy
`;
/** Words that mean something else beside their neighbour, put another way before the words are looked up one by one. */
const SAID: [RegExp, string][] = [
  [/\b(?:no added fat|no fat added|fat not added(?: in cooking)?|without fat)\b/g, ' '],
  [/\b(?:whole|low|reduced|full|non)[- ]?fat\b|\bfat[- ]free\b|\bmilkfat\b|%\s*(?:milk ?)?fat\b/g, ' '],
  [/\(liquid (?:expressed )?from [^)]*\)/g, ' '],
  [/\bcoconut meat\b/g, 'coconut'],
  [/\bbeans, kidney\b|\bkidney beans\b/g, 'beans'],
  [/\bmushrooms?, oyster\b|\boyster mushrooms?\b/g, 'mushrooms'],
  [/\bmilk, (?:goat|sheep|indian buffalo)\b/g, 'milk'],
  [/\bsoy sauce\b/g, 'soy'],
  [/\bbread, (?=(?:chap|roti|paratha|puri))/g, ' '],
  [/\bsplit peas\b|\bpeas, (?:green, )?split\b/g, 'peas'],
  [/\bspaghetti squash\b|\bsquash, winter, spaghetti\b/g, 'squash'],
  [/\bpeanuts, (?:spanish|valencia|virginia)\b/g, 'peanuts'],
  [/\b(?:chunk|smooth) style\b/g, ' '],
  [/\bvegetable stew\b|\bindian pudding\b/g, ' '],
];
/** Flesh first in the name makes it non-veg, unless the name goes on to say it is something made to taste like it. */
const FLESH = /^(?:anchov(?:y|ies)|bacon|bass|beef|bison|carp|catfish|chicken|clams?|cod|crab|crustaceans|duck|eel|fish|game meat|goat|goose|haddock|halibut|ham|lamb|lobster|mackerel|meatballs|meatloaf|mollusks|mussels|mutton|octopus|oysters|pike|pork|prawns|quail|salmon|sardines|scallops|shrimp|squid|steak|tilapia|trout|tuna|turkey|veal|venison)\b/;
const NOT_FLESH = /^\w+ (?:bits|butter|cheese|crackers?|flavou?r(?:ed)?|milk|mushrooms?|quarters|sauce|seasoning)\b|\b(?:imitation|meatless|mock|substitutes?|vegan|vegetarian|veggie)\b/;
/** How eggs are cooked and which bird they came from. */
const EGG = new Set('egg eggs fried hard omelet poached scrambled soft white whites yolk yolks duck goose quail turkey'.split(' '));

let known: Set<string> | null = null;
const seen = new Map<string, Food['diet']>();

function byName(name: string): Food['diet'] {
  known ??= new Set(KNOWN.trim().split(/\s+/));
  let s = name.toLowerCase();
  if (FLESH.test(s)) return NOT_FLESH.test(s) ? undefined : 'n';
  for (const [re, to] of SAID) s = s.replace(re, to);
  const w: string[] = s.replace(/['’]/g, '').match(/[a-z]+/g) ?? [];
  if (/^eggs?$/.test(w[0] ?? '')) return w.every((x) => EGG.has(x) || known!.has(x)) ? 'e' : undefined;
  if (!w.length || !w.every((x) => known!.has(x))) return undefined;
  // American baked beans are often cooked with pork, and flavoured yogurt can be set with gelatine.
  if (w.includes('baked') && w.some((x) => /^beans?$/.test(x))) return undefined;
  return w.includes('yogurt') && !w.includes('plain') ? undefined : 'v';
}

/** The app's own recipes (src r) and its one food from the Indian tables (src n), whose names are dishes. */
const ownDish = (name: string): Food['diet'] => (/chicken/i.test(name) ? 'n' : /^egg/i.test(name) ? 'e' : /noodles/i.test(name) ? undefined : 'v');

/** Veg, contains egg or non-veg; nothing when the name does not say. Never guessed for a person's own food or a barcode. */
export function vegMark(f: Pick<Food, 'name' | 'src' | 'diet'>): Food['diet'] {
  if (f.diet) return f.diet;
  if (f.src === 'r' || f.src === 'n') return ownDish(f.name);
  if (f.src !== 's' && f.src !== 'f') return undefined;
  if (!seen.has(f.name)) seen.set(f.name, byName(f.name));
  return seen.get(f.name);
}
