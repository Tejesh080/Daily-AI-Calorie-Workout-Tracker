// What the amounts of a food from the US data are called. The data writes them for its own tables: "3 oz", "1 fl oz (with
// ice)", "1 small or thin/very thin slice", "1 can (303 x 406)", "1 piece, cooked, excluding refuse (yield from 1 lb raw
// meat". On screen an amount is something a person can picture in a kitchen in India: grams, millilitres, a glass, a spoon,
// a piece. Amounts nobody eats by (a square inch of pizza, a drop, what a pound of raw bird leaves) are not offered, and
// one that cannot be said in plain words is offered by its weight. The Indian recipes have such amounts already, but a
// quarter of them had none at all, so one tap logged 100 g of pickle or of garam masala: INDIAN has one for each.
// Foods go through here as they are read (toFood() in src/foods.ts), and so do the copies saved on a phone (cleanFood()).
import { cut, fmt, asParts, portionName } from './util';

export type Portion = [label: string, grams: number];
interface Of { name: string; src: string; v: (number | null)[]; portions: Portion[] }

/** Grams in a US ounce and in a pound; millilitres in a US fluid ounce. */
const OZ = 28.35;
const LB = 453.6;
const FL_OZ = 29.5735;

/** Counted by the fluid ounce and yet not poured into a glass: from a spoon, frozen, or cooked with. */
const NOT_POURED = /^(coffee creamer|cream|cream substitute|sauce|salad dressing|soup|fish broth|pectin|popsicle|freezer pop|snow cone|frozen (novelties|dessert|fruit juice bar))\b|\b(lemon|lime) juice\b|^beverages, cocktail mix|margarita mix|sour mix|espresso|evaporated|undiluted|not reconstituted|cooking|\((sake)\)/i;
const HOT = /\bhot\b|^coffee(?! creamer)|^tea(?!, iced)|coffee, brewed|tea, brewed/i;
const WINE = /\b(wine|sangria|champagne)\b/i;
/** What a glass of this drink holds, in ml; 0 for what is not drunk by the glass. A shot or a cocktail has an amount of its own. */
function glassOf(f: Of) {
  if ((f.v[0] ?? 0) > 150 || NOT_POURED.test(f.name) || f.portions.some(([l]) => /^1 (cocktail|shot|jigger|highball|drink)( \(|$)/i.test(l))) return 0;
  return WINE.test(f.name) ? 150 : 250;
}

/** Not an amount anybody eats, or one that cannot be understood without the table it comes from. */
const NOBODY = /^[\d.]+ units?\b|^1 piece,? cooked(, excluding refuse)?$|\b(surface|linear) inch\b|^[\d.]+ (oz|lb) yields?$|^1 drops?$|guideline amount|per item/i;
/** What is left when a label could not be put into plain words. */
const TABLE = /["=#]|\b(oz|lbs?|fl|NFS|NS|NLEA|refuse|yields?|dia|approx\w*|inch\w*|includes?|label|pkg)\b|\d\.\d|^0 |^\d+\/\d+ .*\d\/\d/i;

const near = (x: number, step: number) => Math.round(x / step) * step;
/** 28 g is 30 g and 453.6 g is 450 g: what a kitchen scale is read to. */
const handy = (g: number) => (g < 12 ? Math.max(1, Math.round(g)) : g < 400 ? near(g, 5) : near(g, 50));
const weight = (g: number): Portion => [`${handy(g)} g`, handy(g)];
/** "3-1/2", "1/8" and "0.33" as numbers. */
function num(s: string) {
  const m = /^(?:(\d+)[- ])?(\d+)\/(\d+)$/.exec(s);
  return m ? +(m[1] ?? 0) + +m[2] / +m[3] : +s;
}
/** A volume as it is printed on a can or a bottle: 355, 500, 240 ml. */
function inMl(flOz: string) {
  const ml = num(flOz) * FL_OZ;
  return Math.abs(ml - near(ml, 5)) <= 1 || ml < 20 ? near(ml, 5) : near(ml, 10);
}
const cm = (inches: string) => Math.max(1, Math.round(num(inches) * 2.54));

const SIGN: Record<string, string> = { '1/2': '½', '1/4': '¼', '3/4': '¾' };
const PART: Record<string, string> = { '.5': '½', '.25': '¼', '.75': '¾', '.33': '1/3', '.67': '2/3', '.66': '2/3', '.2': '1/5', '.12': '1/8', '.13': '1/8', '.125': '1/8', '.08': '1/12', '.1': '1/10', '.17': '1/6', '.16': '1/6' };
/** "0.5 cup" is "½ cup" and "1.33 cup" is "1 1/3 cup". */
function counted(whole: string, part: string) {
  const p = PART[part];
  return !p ? whole + part : whole === '0' ? p : p.length > 1 ? `${whole} ${p}` : whole + p;
}

const INCHES = '(\\d+(?:-\\d+\\/\\d+|\\/\\d+|\\.\\d+)?)"';
const FROM_TO = new RegExp(`\\((?:about |approx )?${INCHES.replace(/"$/, '"?')} (?:to|-) ${INCHES} (dia|diameter|long)\\b[^()]*\\)`, 'gi');
const ACROSS = new RegExp(`\\((?:about |approx )?${INCHES} (dia|diameter|long)\\.?\\)`, 'gi');
const side = (k: string) => (/^dia/i.test(k) ? 'wide' : 'long');

/** What the numbers of the table mean here: millilitres, centimetres, and no weight where the grams stand beside the amount. */
const metric = (s: string) =>
  s
    .replace(/\(([\d./-]+) fl oz\b[^()]*\)/gi, (_, n: string) => `(${inMl(n)} ml)`)
    .replace(/ ([\d.]+) fl oz\b/gi, (_, n: string) => ` (${inMl(n)} ml)`)
    .replace(/ (\d+) ml$/i, ' ($1 ml)')
    .replace(/(\([^()]*\)) \1/g, '$1')
    .replace(/\s*\([^()]*\b[\d./]+[ -]?(oz|lb)\b[^()]*\)/gi, '')
    .replace(/\b(about )?[\d./]+[ -]?oz\b\.?\s*/gi, '')
    .replace(/\(1\/(\d+) (of [^()]*|cake|pie|pizza|loaf)\)/g, '(1/$1 of a whole one)')
    .replace(FROM_TO, (_, a: string, b: string, k: string) => `(${cm(a) === cm(b) ? '' : `${cm(a)} to `}${cm(b)} cm ${side(k)})`)
    .replace(ACROSS, (_, a: string, k: string) => `(${cm(a)} cm ${side(k)})`)
    .replace(/\s*\([^()]*("| in\.)[^()]*\)/g, '')
    .replace(/,? ?\b\d[\d/-]*("| in\.)( (x|to|high|long|thick|wide|dia(meter)?)\b\.?)*,?/g, '');

/** Words of the tables and the words for them, in this order. */
const SAY: [RegExp, string][] = [
  // Codes, and notes about the table itself.
  [/\s*\(\s*yield from [^()]*\)/i, ''],
  [/( slice| ear)? \(yield after cooking\)$/i, '$1'],
  [/ [A-Z][\w']+ label 2011$| 2011 label$/, ''],
  [/"([A-Z][^"]+)"/, '$1'],
  [/, mix \+ drained berries$| as purchased\b| i$| pkg\.?$/, ''],
  [/,? edible yield$/i, ' yields'],
  [/, fluid \(yields[^()]*\)$/i, ''],
  [/\s*\(#\d+ scoop\)/, ''],
  [/\s*\((approx[^()]*|mean weight[^()]*|analytical[^()]*)\)/gi, ''],
  [/,? ?\bNS as to [a-z ]+$/i, ''],
  [/,? ?\(?\bNFS\b\)?/g, ''],
  [/\s*\((1 )?(NLEA )?servings?( for adults)?\)/gi, ''],
  [/\bNLEA serving\b/gi, 'serving'],
  [/^approximate serving size$/i, '1 serving'],
  [/(\w) \d serving$/i, '$1'],
  [/^1 serving \.167 pie$/i, '1/6 pie'],
  [/^1 (sicle|foot)$/i, '1 piece'],
  [/^1 serving \d (?=[a-z])/i, '1 '],
  [/^1 serving child\b/i, '1 child-size serving'],
  [/^1 serving dry mix\b.*/i, '1 cup, made up'],
  [/^1 serving (\([\d]+ ml\)) (pop|bar|can)$/i, '1 $2 $1'],
  [/^1 serving (pudding cup|packet|fun size.*)$/i, '1 $1'],
  [/^1 serving shelf stable$/i, '1 serving'],
  [/^1 serving \.25 cup$/i, '0.25 cup'],
  [/^8 bottle /, '1 bottle '],
  [/^(1 pack(age)?)( box)?,? (\d) servings$/i, '$1 ($4 servings)'],
  [/^(1 pack(age)?) \d (packages?|cups?)$/i, '$1'],
  [/^(1 cookie)\b.* cookie dough$|^(1 cookie) dough for .*|^1 portion, dough .*/i, '1 cookie'],
  [/^8 wafers mini wafers$/i, '8 mini wafers'],
  [/ 1\/6 of the loaf$/i, ''],
  [/^1 piece miniature\b.*/i, '1 mini piece'],
  [/ pieces average$/i, ' pieces'],
  [/^6 piece chips$/i, '6 chips'],
  [/\bpiece (?=bagel)/i, ''],
  [/, regular size\b/i, ''],
  [/^(1 slice) presliced$/i, '$1'],
  [/^1 each\b.*/i, '1 piece'],
  [/\bchappatti or roti\b/i, 'chapati'],
  [/\b(tbsp|tablespoon) (un)?sifted$/i, '$1'],
  [/ (SUGAR TWIN|brownulated)$/, ''],
  [/\s*\(\d+ x \d+\)/g, ''], // the size code of a can
  [/\s*\(?total can contents\)?/i, ''],
  [/\b\d+ FO, /, ''],
  [/ From \d+$/, ''],
  [/,? ?(excluding|without) refuse\b/gi, ''],
  [/\s*\([^()]*\b(refuse|removed|average weight|equivalent|includes?|seed\/juice sacs|1\/8 cup)\b[^()]*\)/gi, ''],
  [/,? ?\bany (size|cut)\b/gi, ''],
  [/,?\s*\(?\b(not |un|firmly |loosely |well )?packed\b\)?/gi, ''],
  [/, unthawed$/i, ', frozen'],
  [/\b([a-z]+) \1\b/gi, '$1'],
  // What the amount was before it was cooked or shelled.
  [/^1 (recipe yield|recipe)\b.*/i, '1 whole recipe'],
  [/^1 package yield\b/i, '1 package'],
  [/^(.+?),? (?:yields?\b.*|\(?yield after cooking\)?)$/i, 'from $1'],
  [/^from (.+?), (dry|raw|unpopped|in shell)$/i, 'from $1 $2'],
  [/\bin shell\b/gi, 'in the shell'],
  [/^1 portion, amount (?:of dry mix )?to make /i, 'enough for '],
  [/^1 (?:NLEA )?serving \(makes (?:about )?(.+?)(?: prepared)?\)$/i, 'enough for $1'],
  // Two words for one size.
  [/\bsmall or thin\/very thin\b/i, 'thin'],
  [/\blarge or thick\b/i, 'thick'],
  [/\bmedium or regular (?=slice)/i, ''],
  [/\bregular or small\b/i, 'small'],
  [/\bsmall or thin\b/i, 'thin'],
  [/\bsmall or frozen\b/i, 'small'],
  [/\bsmall\/regular (?=fillet)/i, ''],
  [/\bsmall\/regular\b/i, 'regular'],
  [/\bmedium\/regular(\/sandwich size)?\b/i, 'medium'],
  [/\bregular\/large\b|\blarge\/king size\b|\blarge\/jumbo\b|\bbun length\/jumbo\b/i, 'large'],
  [/\bsmall\/individual\b|\bsmall\/medium\b|\bvalue\/dollar menu\b/i, 'small'],
  [/\b(miniature\/(bite size\/fun size|bite size|slider|small|fun size)|cocktail\/miniature|cocktail or miniature|miniature|mini\/(small|fun size))\b/i, 'mini'],
  [/\bfun\/snack size\b/i, 'snack size'],
  [/\bsharing\/movie theater size\b/i, 'sharing size'],
  [/\bregular\/thin\b/i, 'thin'],
  [/\bthick \/ Belgian\b/i, 'thick'],
  [/\bchild\/senior\b/i, 'child-size'],
  [/\b(snack size\/)?pouch\/regular size\b|\bsnack size\/pouch\b/i, 'pouch'],
  [/\bbite size\/nugget\b/i, 'nugget'],
  [/\b(piece|section|wedge)\/slice\b|\bslice\/(chunk|ring)\b|\bslice or wedge\b|\bstrip or slice\b/i, 'slice'],
  [/\bstick\/twist\b|\bstrip\/stick\b/i, 'stick'],
  [/\bscoop\/packet\b/i, 'scoop'],
  [/\bbox\/pouch\b/i, 'box'],
  [/\bbottle\/can\b/i, 'can or bottle'],
  [/\bchip\/crisp\/thin\b/i, 'chip'],
  [/\bsnack\/mini\b/i, 'small'],
  [/\btender(, strip,)? or finger\b/i, 'strip'],
  // American words, and the words of a factory.
  [/^1 (prepackaged )?single serving$/i, '1 pack'],
  [/\bsingle serving (?=bag|container|box)/i, ''],
  [/^1 100 calorie package$/i, '1 pack of 100 calories'],
  [/\bindividual school container\b/i, 'small carton'],
  [/\b(dipping|snack)[- ]size (container|tub\/can)\b|\bindividual container\b|\bcontainer, individual\b/i, 'small tub'],
  [/\bSpaghettio's snack size.*/i, 'small tub'],
  [/\bindividual (?=packet|serving)/i, ''],
  [/\bindividual (?=\w)/i, 'small '],
  [/^1 individual\b/i, '1 small cup'],
  [/\b(pre)?packages?\b/gi, 'pack'],
  [/\benvelope\b/gi, 'sachet'],
  [/\bfast food order\b/i, 'order'],
  [/\bjigger\b/i, 'shot'],
  [/\bfloweret/i, 'floret'],
  [/\bbreakfast size link\b/i, 'small sausage'],
  [/\bbun-size or griller link\b/i, 'large sausage'],
  [/\blink\b/i, 'sausage'],
  [/\bfrozen (personal size|small|medium|large) pizza\b/i, '$1 pizza'],
  [/\bpersonal size\b/i, 'personal'],
  [/^1 (piece|slice), extra-large pizza$/i, '1 slice of an extra-large pizza'],
  [/^1 (piece|slice), (large|medium|small) pizza$/i, '1 slice of a $2 pizza'],
  [/\bslice( regular)?, crust not eaten\b/i, 'slice, no crust'],
  [/\bregular or submarine\b/i, 'sub (15 cm long)'],
  [/\bsubmarine\b/i, 'sub'],
  [/\bsub, hoagie roll\b/i, 'sub roll'],
  [/\bstraight cut\b/i, 'fry'],
  [/^1-3 ring (thick|thin) pretzel\b/i, '1 $1 pretzel'],
  [/^1 rod$/i, '1 thick pretzel stick'],
  [/^1 1-inch stack$/i, '1 small stack'],
  [/^1 pat\b.*/i, '1 small piece'],
  [/^1 cut piece$/i, '1 piece'],
  [/^1 bird\b.*/i, '1 whole bird'],
  [/\bshishkabob\b/i, 'kebab'],
  [/\b(regular )?ear\b/i, 'cob'],
  [/\bmini cob\b/i, 'small cob'],
  [/\bcubic inch\b/i, 'small cube'],
  [/^1 roll \(pan, dinner, or small roll\)$/i, '1 small roll'],
  [/^1 roll \(hamburger, frankfurter roll\)$/i, '1 burger or hot dog bun'],
  [/^1 roll medium submarine, hoagie$/i, '1 medium sub roll'],
  [/^1 roll \(foot long frankfurter roll\)$/i, '1 long hot dog bun'],
  [/\bcrust, single\b/i, 'pie crust'],
  [/\bheaping\b/gi, 'heaped'],
  [/\bpureed\b/gi, 'puréed'],
  [/\breconstituted\b/gi, 'made up'],
  [/^1 (can|pack|packet|microwave cup|cup),? prepared$/i, '1 $1, made up'],
  [/^1 can,? drained\b.*/i, '1 can, drained'],
  [/\bliter\b/gi, 'litre'],
  [/\bshrimp\b/gi, 'prawn'],
  [/^1 serving (?=(bag|pack|box|bar|tube|cookie)\b)/i, '1 '],
  [/^1 leg (bottom|hindshank|trotter)\b.*/i, '1 whole leg'],
  [/^Skin (of|from) /, 'skin of '],
  [/^Juice (of|from) /, 'juice of '],
  [/^Topping (of|from) /, 'topping of '],
  // The size and the way it is cut stand where people say them: "1 thin slice", "1 cup, sliced".
  [/^(\S+) (?!cup\b)([a-z]+), (extra large|large|medium|small|thin|thick|regular|mini)\b/i, '$1 $3 $2'],
  [/^(\S+) (cracker|waffle),? round(,? large)?\b/i, '$1$3 round $2'],
  [/^(\S+) (potato|cob|slice|head|doughnut|pita|croissant|pizza|corndog|drink|spear|stick|serving|patty|strip|muffin|tortilla) (extra large|large|medium|small|thin|thick|regular|mini)\b/i, '$1 $3 $2'],
  [/^(\S+) cup (chopped|sliced|diced|shredded|grated|mashed|whole|halves|pieces|kernels|cubes|chunks)$/i, '$1 cup, $2'],
  [/\bcup,? slices\b/i, 'cup, sliced'],
  [/^(\S+) cup, (cooked, diced|diced, cooked)$/i, '$1 cup, diced'],
  [/^(\S+) cup, cooked$/i, '$1 cup'],
];

/** What a label of the table becomes: its words, and the grams that go with them. */
type Said = (g: number) => Portion;
/** The same label is on many foods (2,650 labels on 26,000 amounts), so each is put into words once. */
const told = new Map<string, Said | null>();
function said(raw: string, glass: number, hot: boolean, squeezed: boolean) {
  const key = `${glass}${hot ? 'h' : ''}${squeezed ? 's' : ''} ${raw}`;
  let x = told.get(key);
  if (x === undefined) told.set(key, (x = reworded(raw, glass, hot, squeezed)));
  return x;
}

/** One label in everyday words; null for an amount that is not offered. */
function reworded(raw: string, glass: number, hot: boolean, squeezed: boolean): Said | null {
  const s = portionName(raw).replace(/\bfluid oz\b/i, 'fl oz').replace(/(\d) ?inch(es)?\b/gi, '$1"').replace(/\s+(?=,)/g, '').replace(/,(?=\S)/g, ', ').replace(/\s+/g, ' ').trim();
  if (NOBODY.test(s) || /\(\s*yield (from 1 l|fro?$)/i.test(raw)) return null;

  // Nothing but a weight.
  let m = /^(\d*\.?\d+) (oz|lb|grams)\b(?! (?:container|package))(.*)$/i.exec(s);
  if (m && !/^ ?1 (?!serving)/.test(m[3])) {
    const w = +m[1] * { oz: OZ, lb: LB, grams: 1 }[m[2].toLowerCase() as 'oz' | 'lb' | 'grams'],
      before = /\b(dry|raw|unpopped|in shell)\b.*\byield/i.exec(m[3]),
      count = /\((?:about )?([\d-]+) (?:whole )?(kernels|nuts|halves|pieces|chips|crackers|pretzels)\)/i.exec(m[3]);
    if (before) return (g) => [`from ${handy(w)} g ${before[1].replace('in shell', 'in the shell')}`, Math.round((g * handy(w)) / w)];
    if (count) return as(`${count[1].replace('-', '–')} ${count[2].toLowerCase().replace('kernels', 'nuts')}`);
    // Where the grams are not that weight ("2 oz" of dry pasta, cooked), it is a serving.
    return (g) => (Math.abs(g / w - 1) > 0.15 ? ['1 serving', g] : weight(w));
  }

  // Nothing but a volume.
  m = /^(\d*\.?\d+) fl oz\b(.*)$/i.exec(s);
  if (m) {
    const n = +m[1],
      ice = /with ice/i.test(m[2]);
    if (n === 1 && squeezed) return (g) => ['1 tablespoon', Math.round(g / 2)];
    if (n === 1 && glass) return hot ? null : (g) => [ice ? `1 glass with ice (${glass} ml)` : `1 glass (${glass} ml)`, Math.round((g / FL_OZ) * glass)];
    const ml = inMl(m[1]);
    return ice ? null : (g) => [`${ml} ml`, Math.round(((g * ml) / (n * FL_OZ)) * 10) / 10];
  }
  if (/^1 quart\b/i.test(s)) return as('950 ml');
  m = /^(\d+) millilit/i.exec(s);
  if (m) return as(`${m[1]} ml`);
  m = /^1 (\d[\d/-]*)" dia\b/.exec(s);
  if (m) return as(`1 piece (${cm(m[1])} cm wide)`);

  let t = metric(s);
  for (const [from, to] of SAY) t = t.replace(from, to);
  t = written(t);
  return !/[a-z]/i.test(t) || TABLE.test(t) ? weight : as(t);
}
const as = (l: string): Said => (g) => [l, g];

/** Counts, spoons and spaces the way they are written. */
const written = (t: string) =>
  t
    .replace(/\s+(?=[,)])/g, '')
    .replace(/^1 serving \(([^()]*[a-z][^()]*)\)$/i, (all, x: string) => (/^\d+ (ml|g)$/.test(x) ? all : x))
    .replace(/^1 serving,? (?=\d)/i, '')
    .replace(/^1 serving,? about /i, 'about ')
    .replace(/(^|[ (])((?:\d+ )?[\d./-]+) (tbsp|tsp|tablespoons?|teaspoons?)\b/gi, (_, pre: string, n: string, u: string) => `${pre}${n} ${/^t(b|a)/i.test(u) ? 'tablespoon' : 'teaspoon'}${num(n.replace(' ', '-')) > 1 ? 's' : ''}`)
    .replace(/\b(heaped|level|rounded) (tbsp|tsp)\b/gi, (_, w: string, u: string) => `${w} ${/^tb/i.test(u) ? 'tablespoons' : 'teaspoons'}`)
    .replace(/(^|[ (])(\d+)(\.\d+)(?= )/g, (_, pre: string, n: string, d: string) => pre + counted(n, d))
    .replace(/(^|[ (])(1\/2|1\/4|3\/4)(?= )/g, (_, pre: string, f: string) => pre + SIGN[f])
    .replace(/^((?:[2-9]|\d\d+) (?:strip|scoop|cookie|cracker|pack|prawn|slice|piece|cube|bar|serving|ice cube))(?=$| \()/i, '$1s')
    .replace(/^([2-9]|\d\d+) patty$/i, '$1 patties')
    .replace(/^(\d+(?:[½¼¾]| \d\/\d) cup)(?=$|,)/i, '$1s')
    .replace(/^(\d+)-(?=\d+ [a-z])/i, '$1–')
    .replace(/^(\d+)½ (?=pieces)/, '$1 ')
    .replace(/^1 (small|medium|large) Potato\b/, '1 $1 potato')
    .replace(/\s+/g, ' ')
    .replace(/\s+(?=[,)])/g, '')
    .replace(/\(\s+/g, '(')
    .replace(/, \(/g, ' (')
    .replace(/\s*\(\)/g, '')
    .replace(/[\s,(]+$/, '')
    .trim()
    // "5 oz package" is one of them.
    .replace(/^(?=[a-z])(?!from |about |enough |skin |juice |topping )/, '1 ');

/**
 * What one person has of an Indian dish the table gives no amount for, in the measures and sizes it uses for dishes of the
 * same kind (its bowls hold 100 to 400 g, a spoon of chutney 20 to 30 g, a biscuit 18 g). The first that fits counts.
 */
const INDIAN: [RegExp, string, number][] = [
  [/masala\)?$|powder/i, '1 teaspoon', 2],
  [/\bsquash\b/i, '2 tablespoons', 40],
  [/instant coffee/i, '1 cup (150 ml)', 150],
  [/lassi|punch|cooler|mintade|sharbat|sattu drink|smoothie|banana with milk/i, '1 glass (250 ml)', 250],
  [/\bstock$/i, '1 cup (240 ml)', 240],
  [/kofta/i, '1 bowl', 200],
  [/pancake/i, '1 pancake', 70],
  [/pizza/i, '1 slice', 110],
  [/souffle/i, '1 cup', 200],
  [/spaghetti|lasagne|macaroni|macroni|pasta hot pot|noodles|pulao|mexican rice/i, '1 plate', 250],
  [/cutlet/i, '1 cutlet', 110],
  [/burger/i, '1 burger', 150],
  [/omelette/i, '1 omelette', 145],
  [/deviled egg/i, '1 egg', 70],
  [/patties/i, '1 patty', 105],
  [/\b(pie|flan)\b|pavlova/i, '1 slice', 150],
  [/\b(biscuit|cookies)\b/i, '1 biscuit', 18],
  [/burfi/i, '1 burfi', 40],
  [/chum chum|dil bahar|rasbhari|rajbogh|rasgulla|rasmalai/i, '1 piece', 50],
  [/appam/i, '1 appam', 60],
  [/malpua/i, '1 malpua', 60],
  [/puffs|choux swans/i, '1 piece', 60],
  [/\bcake$/i, '1 slice', 65],
  [/tandoori chicken|handvo|^(?!.*tandoori fish).*\bfish\b(?! (cutlet|tikka))/i, '1 piece', 130],
  [/chaat|bhel puri/i, '1 plate', 150],
  // The table's own fifth of its pot: the bhaji with two buttered pav.
  [/^pav bhaji/i, '1 plate (with 2 pav)', 580],
  [/tikka|manchurian|gobi 65|tandoori fish/i, '1 plate', 200],
  [/chicken/i, '1 bowl', 200],
  [/icing|frosting|\b(jam|jelly|marmalade|preserves|murabba|pickle|pickled|achar|chutney|dressing|ketchup|mayonnaise|baghar|puree)\b|^(?!.* in ).*\bsauce\b/i, '1 tablespoon', 20],
  [/\bdip\b/i, '1 tablespoon', 30],
  [/candy/i, '1 piece', 10],
  [/halwa/i, '1 bowl', 150],
  [/ice cream/i, '1 cup', 150],
  // Dry mixes and raw dough: what a serving or a piece is made from.
  [/pastry|premix|roasted channa|infant food|sajina/i, '30 g', 30],
];
/** Dishes richer than this are dry or raw in the table, so a bowl of them is not what anybody eats. */
const DRY = 300;
function indian(f: Of): Portion[] {
  const x = INDIAN.find(([is]) => is.test(f.name));
  return x ? [[x[1], x[2]]] : (f.v[0] ?? 0) > DRY ? [] : [['1 bowl', 200]];
}

/** Food that is used by the spoon: over something, into something, or on bread. */
const BY_THE_SPOON = /^(cream(?! of)|peanut butter(?!.*sandwich)|coffee creamer|cream substitute|cheese spread|milk, (condensed|canned, condensed|dry)|dulce de leche|syrups?|mayonnaise|miso|almond paste|nuts, (almond paste|coconut milk)|candy, sprinkles|sugars?|sweeteners|chia|flax|sesame|mixed seeds|seeds, (chia|flax|sesame|hemp|poppy)|wheat germ|cornstarch|egg, .*dried|whey|coconut (cream|milk)|cranberry-orange relish|ham salad spread|barbecue sauce|sauce, homemade|seaweed, spirulina|(\w+ ){0,2}flours?|salad dressing|(?!cornmeal|rice|bread)([\w-]+ ){1,2}dressing)\b/i;
/** Rich food that is nibbled or weighed dry, never eaten by the cup: nuts, cheese, dried fruit, raw rice and dal. A cup of a cooked dish is a plate of it. */
const NIBBLED = /^(cheese|queso|imitation cheese|(mixed )?nuts|almonds|cashews|peanuts|pecans|pistachio|walnuts|hazelnuts|macadamia|brazil|trail mix|snacks?|seeds|soy nuts|corn nuts|soybeans|wasabi|banana chips|candies|cereals?|raisins|dates?|currants|dried|coconut|pepperoni|salami|thuringer|liverwurst|bologna|spam|pork jerky|pretzels|chicken nuggets|amaranth|barley|buckwheat|bulgur|corn grain|cornmeal(?! dressing)|couscous|millet|oats|quinoa|rye|semolina|sorghum|spelt|teff|triticale|wheat|wild rice|tapioca|vermicelli|biscuits, .*mix|cookie, batter)\b|\b(raw|uncooked|dry|dried|dehydrated)\b/i;
const MEAT = /^(beef|chicken|turkey|duck|goose|lamb|veal|game meat|pork|ground|mince|bear|raccoon|stewed)\b/i;
const ICE_CREAM = /^(light |fat free )?(ice cream|gelato|frozen yogurts?|sorbet|sherbet)(,|$)/i;
/** More than this at once is a whole bird, a joint or a family pack, not what one person has. */
const MUCH = 400;
const ONE_MEAL = 800;
/** Food as rich as this (nuts, cheese, raw rice, chocolate) is not eaten by the cup. */
const RICH = 250;

/** The one of these amounts whose size is nearest to `to`; -1 when none fits. */
function nearest(out: Portion[], to: number, size: (p: Portion) => number, fits: (p: Portion) => boolean) {
  let at = -1,
    best = Infinity;
  out.forEach((p, i) => {
    const off = fits(p) ? Math.abs(Math.log(size(p) / to)) : Infinity;
    if (off < best) [at, best] = [i, off];
  });
  return at;
}

/** A bar for a party bag, one Oreo thin: the first amount in the table, and nobody's helping. */
const MINI = /\b(mini|miniature|bite|fun size|snack size|thin)\b/i;
/** Less energy than this is one chip or one kernel, unless it is a thing people do use by the one. */
const CRUMB = 12;
const ONE_BY_ONE = /\b(teaspoons?|tablespoons?|cloves?|leaf|leaves|sprigs?|olives?|sachets?|packets?|sprays?|dash|cubes?|dates?|figs?)\b/;
/** The first amount is what a search row shows and what its + logs, so it has to be what one person has at one time. */
function usualFirst(f: Of, out: Portion[], drink: boolean) {
  const kcal = (p: Portion) => (p[1] * (f.v[0] ?? 0)) / 100,
    first = (at: number) => at > 0 && out.unshift(out.splice(at, 1)[0]),
    [l, g] = out[0],
    cup = /^1 cup\b/.test(l),
    rich = (f.v[0] ?? 0) > RICH;
  if (!drink && MINI.test(l) && /^(candies|chocolate|cookies?)\b/i.test(f.name) && out.length > 1) {
    const at = nearest(out, 200, kcal, (p) => !MINI.test(p[0]) && kcal(p) >= 40 && kcal(p) <= 300);
    if (at > 0) return first(at);
  }
  if (!drink && kcal(out[0]) < CRUMB && (f.v[0] ?? 0) >= 80 && !ONE_BY_ONE.test(l) && !/^[\d.]+ (g|ml)$/.test(l)) {
    const at = nearest(out, 150, kcal, (p) => kcal(p) >= 40 && kcal(p) <= 300);
    if (at < 0) out.unshift(['30 g', 30]);
    else first(at);
  } else if (drink) {
    if (g > MUCH || /child/.test(l) || (WINE.test(f.name) && /bottle/.test(l))) first(nearest(out, WINE.test(f.name) ? 150 : /\b(beer|cider)\b/i.test(f.name) ? 330 : 250, (p) => p[1], (p) => p[1] >= 140 && p[1] <= MUCH && !/with ice|child/.test(p[0])));
  } else if (BY_THE_SPOON.test(f.name) && (cup || /^1 pack\b/.test(l)) && kcal(out[0]) > 150) {
    const at = out.findIndex(([x]) => /^[12] tablespoons?\b/.test(x));
    // A US cup is 16 tablespoons.
    if (at >= 0) first(at);
    else if (cup) out.unshift(['1 tablespoon', Math.round(g / 1.6) / 10]);
  } else if (ICE_CREAM.test(f.name)) {
    // The American middle size is a quarter of a litre.
    first(nearest(out, 120, (p) => p[1], (p) => /^1 (small|scoop|cup)\b/.test(p[0])));
  } else if (cup && /^(pie|cake|pot pie)\b/i.test(f.name) && kcal(out[0]) > 450) {
    first(out.findIndex(([x]) => /^1 (slice|piece)\b/.test(x)));
  } else if (rich && NIBBLED.test(f.name) && (!MEAT.test(f.name) || /^(pork jerky|chicken nuggets)/i.test(f.name)) && (cup ? kcal(out[0]) > 300 : /^1 sausage\b/.test(l) && kcal(out[0]) > ONE_MEAL)) {
    const at = nearest(out, 120, kcal, (p) => kcal(p) >= 20 && kcal(p) <= 300 && !/^(from|1 (cup|tablespoon|stick|cracker|small cube))\b/.test(p[0]));
    if (at < 0) out.unshift(['30 g', 30]);
    else first(at);
  } else if (g > MUCH || kcal(out[0]) > ONE_MEAL) {
    const at = nearest(out, 300, kcal, (p) => p[1] <= MUCH && kcal(p) >= 40 && kcal(p) <= 600 && !/^from /.test(p[0]));
    if (at < 0 && /^(½|1) (goose|duck|turkey|breast|back|leg|roast|loaf|whole|fruit|melon|head|squash)\b/.test(l)) out.unshift(['100 g', 100]);
    else first(at);
  }
}

/**
 * Two amounts that read the same and weigh differently, a pot of yogurt with 113 g and one with 170 g: beside the first,
 * the lighter one is the small one and the heavier the large one. What has no size (a cup, half a breast) stays once.
 */
function apart(out: Portion[]) {
  const seen = new Map<string, number>();
  return out.filter((p) => {
    const first = seen.get(p[0]);
    if (first !== undefined) p[0] = p[0].replace(/^1 (?!mini|small|medium|large|extra|thin|thick|regular|cup|table|tea)(?=[a-z])/, `1 ${p[1] < first ? 'small' : 'large'} `);
    if (seen.has(p[0])) return false;
    seen.set(p[0], p[1]);
    return true;
  });
}

/** Half a cup and a third of a pack are said by their weight, which can be measured. */
const noParts = (out: Portion[]): Portion[] =>
  out.map((p): Portion => (asParts(p[0]) ? weight(p[1]) : p)).filter((p, i, all) => all.findIndex((o) => o[0] === p[0]) === i);

const NONE = /^$/;
const HERE: [is: RegExp, first: Portion[], keeps: RegExp][] = [
  [/^Rice, (white|brown), cooked, no added fat$/, [['1 bowl', 150], ['1 plate', 250]], /^1 cup/],
  [/^Biryani with (chicken|meat|vegetables)$/, [['1 plate', 250], ['1 bowl', 150]], /^1 cup/],
  [/^Potato chips, plain$/, [['1 small packet', 25], ['1 medium packet', 57], ['1 large packet', 85]], /^1 chip/],
  [/^Textured vegetable protein, dry$/, [['30 g', 30], ['1 cup', 68]], NONE],
  [/^Cookie, chocolate sandwich$/, [['2 biscuits', 28], ['1 biscuit', 14]], NONE],
  [/^Okra, (fresh|frozen|NS as to form), cooked/, [['1 bowl', 165]], /^1 pod/],
  // A plate of these in the recipes is what the whole kadhai makes, 700 calories; one of them weighs 35 g there.
  [/^(Potato|Onion|Cauliflower|Mixed vegetable|Spinach|Methi|Egg) pakora\/pakoda/, [['3 pakoras', 105], ['1 pakora', 35]], /^1 plate/],
  [/^(Bread|Paneer) pakora\/pakoda$/, [['1 small plate', 110]], /^1 plate/],
];

/** Whether the first amounts of a food are written down here, whatever its table says. */
export const oursIs = (name: string) => HERE.some(([is]) => is.test(name));
/** The amounts offered for a food, in everyday words. The person's own foods and most Indian ones already have theirs. */
export function plainPortions(f: Of): Portion[] {
  if (f.src === 'i' && !f.portions.length) return indian(f);
  if (f.name === 'Papad' && !f.portions.length) return [['1 papad', 10]];
  // As the packets in India have them: a glucose biscuit weighs 5 to 6 g, a small packet of corn puffs about 20 g.
  if (f.name === 'Cookie, animal') return [['4 biscuits', 22], ['1 biscuit', 5.5]];
  if (f.name === 'Snacks, corn-based, extruded, puffs or twists, cheese-flavor') return [['1 small packet', 20], ['1 bowl', 30]];
  // What + logs has to be one helping, as a plate and a bowl hold it here (27 December 2026). The American cup of rice, chips
  // and biryani, a pod of okra and 70 g of dry soya were none; the weights are those the app's Indian dishes have.
  const here = HERE.find(([is]) => is.test(f.name));
  if (here) return [...here[1], ...f.portions.filter(([l]) => here[2].test(l))];
  if ((f.src !== 'f' && f.src !== 's') || !f.portions.length) return f.portions;
  const glass = glassOf(f),
    hot = HOT.test(f.name),
    // Only what the table measures as a fluid is drunk.
    drink = (!!glass && f.portions.some(([l]) => /\bfl(uid)? oz\b|\bglass\b|\(\d+ ml\)/i.test(l))) || (hot && (f.v[0] ?? 0) <= 150),
    steak = /\bsteak\b/i.test(f.name),
    // Squeezed over food, not drunk.
    squeezed = /\b(lemon|lime) juice\b/i.test(f.name),
    // Tea, coffee and milk have a small Indian cup of their own, so the American one is a mug.
    tea = f.portions.some(([l]) => l === '1 cup (150 ml)');
  const out: Portion[] = [];
  for (const [raw, grams] of f.portions) {
    const x = said(raw, glass, hot && f.portions.length > 1, squeezed);
    if (!x) continue;
    const [plain, g] = x(grams);
    let l = plain;
    if (steak) l = l.replace(/^1 (thin|thick)$/, '1 $1 steak');
    if (!drink) l = l.replace(/^1 item$/, '1 piece');
    else if (/^1 cup( \(240 ml\))?$/.test(l)) l = tea ? '1 mug (240 ml)' : '1 cup (240 ml)';
    // What an American shop sells as a medium drink is half a litre, so its size stands with it.
    else l = l.replace(/^1 (?:item|(small|medium|large)(?: drink)?)$/, (_, size?: string) => `1 ${size ? size + ' ' : ''}drink (${near(g, 10)} ml)`);
    // Two that say the same and weigh nearly the same are one.
    if (!out.some(([o, og]) => o === l && Math.abs(og - g) <= og * 0.15)) out.push([l, g]);
  }
  const cup = out.findIndex(([l]) => /^1 (cup|mug) \(240 ml\)$/.test(l));
  // A glass of 250 ml and a cup of 240 ml are one amount, in the place of whichever came first.
  const same = out.findIndex(([l]) => l === '1 glass (250 ml)');
  if (cup >= 0 && same >= 0) {
    out[Math.min(cup, same)] = out[same];
    out.splice(Math.max(cup, same), 1);
  }
  // A drink is offered without ice first: how much of the glass is ice is a guess.
  const iced = out.findIndex(([l]) => /^1 glass with ice/.test(l)),
    pure = out.findIndex(([l]) => /^1 glass \(/.test(l));
  if (iced >= 0 && pure > iced) out.splice(iced, 0, ...out.splice(pure, 1));
  // Only spirits, which have a shot, are measured by 30 ml; cream and milk go by the spoon.
  const sip = out.findIndex(([l]) => l === '30 ml');
  if (sip >= 0 && /^(coffee creamer|cream|milk)\b/i.test(f.name)) out[sip][0] = '2 tablespoons';
  else if (sip >= 0 && out.length > 1 && !out.some(([l]) => /\bshot\b/.test(l))) out.splice(sip, 1);
  // A glass that says how much it holds is enough.
  const bare = out.findIndex(([l]) => l === '1 glass');
  if (bare >= 0 && out.some(([l]) => /^1 glass \(/.test(l))) out.splice(bare, 1);
  if (!out.length) out.push(f.portions[0][0] === '1 unit' ? ['1 piece', f.portions[0][1]] : weight(f.portions[0][1]));
  const all = apart(out);
  usualFirst(f, all, drink);
  return noParts(all);
}

/** Words that only say how big something is: two of them are "2 large". */
const SIZE = /^(extra|super|small|medium|large|mini|regular|whole|thick|thin|colossal|personal)$/;
/** What can stand behind the thing itself ("burrito cooked", "bar fun size"). */
const AFTER = /^(raw|cooked|frozen|peeled|removed|refrigerated|stable|size|cut|boneless|inner|outer|skin|jumbo|rump|shank|curly|up)$/;
const MANY: Record<string, string> = { leaf: 'leaves', loaf: 'loaves', half: 'halves', foot: 'feet', tomato: 'tomatoes', mango: 'mangoes', chili: 'chillies', gingerman: 'gingermen' };

/** Several of the thing: "cubes", "slices Texas Toast", "small or medium bags"; null when that cannot be told. */
function many(thing: string): string | null {
  // "cup spaghetti", "cup chopped or diced": what is counted comes first.
  const first = /^((?:small|medium|large|heaped) )?(cup|tablespoon|teaspoon|scoop|sachet|slice|piece)(?= (?!or ))/.exec(thing);
  if (first) return `${first[1] ?? ''}${first[2]}s${thing.slice(first[0].length)}`;
  const sides = thing.split(' or ').map((x) => {
    const words = x.split(' '),
      i = words.length - 1,
      w = words[i];
    if (words.every((o) => SIZE.test(o))) return x;
    // A name, another alphabet, something already several ("slices"), a word that says how and not what.
    if (!/^[a-zé-]*[a-z]$/.test(w) || (/s$/.test(w) && !/(s|u)s$/.test(w)) || SIZE.test(w) || AFTER.test(w)) return null;
    words[i] = MANY[w] ?? (/fish$/.test(w) ? w : /([sxz]|ch|sh|potato)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
    return words.join(' ');
  });
  return sides.includes(null) ? null : sides.join(' or ');
}

/**
 * `n` of an amount (its name without the 1 in front) as people say it: "8 cubes", "2 glasses (500 ml)". What cannot be
 * told is counted as it is: "2 × pack (2 cups)".
 */
export function severalOf(n: number, label: string): string {
  const plain = `${n} × ${label}`,
    m = /^(?:(\d+) )?([a-z][^(,]*?)((?:,| \(| of | in | with | without ).*)?$/.exec(label);
  if (!m || / of 1 /.test(label)) return plain;
  const [, num, thing, after = ''] = m,
    inside = /\(([^)]*)\)/.exec(after)?.[1] ?? '';
  if (asParts(inside) || (/\d/.test(inside) && !/^\d+ ml$| cm (wide|long)$/.test(inside)) || (num && / or /.test(label))) return plain;
  const all = n * +(num ?? 1),
    what = num || all <= 1 ? thing : many(thing);
  return what ? `${all} ${what}${after.replace(/\((\d+) ml\)/, (_, ml: string) => `(${fmt(+ml * n)} ml)`)}` : plain;
}

/**
 * One serving of a scanned product as its pack puts it, "2 biscuits (25 g)" as "2 biscuits", without the weight, which stands
 * beside it anyway. "1 portion (160 g)" says no more than "1 serving" (owner, 26 December 2026: "1 serving (1 portion (160 g)) 160 g").
 */
export function servingName(size: string): string {
  const said = size
    .replace(/\(?\s*(?:about|approx\.?|ca\.?|=|~)?\s*\d+(?:[.,]\d+)?\s*(?:g|gr|gms?|grams?|kg|ml|cl|l|litres?|oz|fl\.? ?oz)\b\.?\s*\)?/gi, ' ')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !asParts(said) && /^\d+ (?!(?:portions?|servings?|serves?|units?)$)\p{L}/iu.test(said) ? cut(said, 24) : '1 serving';
}
/** The same for a food that was scanned before that, whose amount is saved as "1 serving (1 portion (160 g))". */
export const mendServing = (label: string) => (/^1 serving \(/.test(label) ? servingName(label.slice(11)) : label);
