import { describe, expect, it } from 'vitest';
import { findProducts, productUrls } from '../supabase/functions/ai-food/product';
import { sanitizeReply, type AiItem } from '../supabase/functions/ai-food/sanitize';

// The owner's pizza of 23 December 2026. The AI guessed 350 g and 800 calories; the pack holds 410 g. These are the
// numbers of the packs as they stand in Open Food Facts, with the mistakes its users make.
const off = (code: string, product_name: string, scans: number, g: number, [kcal, protein, carbs, fat]: number[], more: object = {}) => ({
  code,
  product_name,
  brands: ['xx:Italpizza'],
  categories_tags: ['en:meals', 'en:pizzas'],
  countries_tags: ['en:italy'],
  product_quantity: g,
  unique_scans_n: scans,
  nutriments: { 'energy-kcal_100g': kcal, proteins_100g: protein, carbohydrates_100g: carbs, fat_100g: fat, 'saturated-fat_100g': 3.7, sugars_100g: 1.6, fiber_100g: 1.6, sodium_100g: 0.368 },
  ...more,
});
const MARGHERITA = off('8015673028352', 'La Numero Uno Margherita', 40, 410, [207, 10, 24, 7.5]),
  SALAMINO = off('8015673029885', 'LA NUMERO UNO SALAMINO', 25, 410, [245, 11, 29, 9.2]),
  CHEESE = off('8015673029946', 'La Numero Uno 5 Formaggi', 12, 410, [251, 12, 28, 10]),
  HAM = off('8015673029922', 'Numero Uno Prosciutto & Funghi', 9, 440, [196, 9.9, 24, 6.6]),
  TUNA = off('8015673029960', 'Numero uno tonno e cipolla', 3, 435, [203, 10, 25, 7]),
  NAMELESS = off('8015673029779', 'La Numero Uno', 60, 435, [213, 11, 25, 7.7]),
  WHOLE = off('00012713', 'Numero Uno Margherita', 90, 410, [873, 41, 107, 30]); // the whole pizza in the column for 100 g
const ALL = [WHOLE, NAMELESS, MARGHERITA, SALAMINO, CHEESE, HAM, TUNA];

const item = (o: object = {}): AiItem =>
  sanitizeReply({ items: [{ name: 'Numero Uno Pizza', search: 'numero uno pizza', portion: '1 pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, packaged: true, brand: 'Numero Uno', packs: 1, ...o }], note: '' })!.items[0];
const asks = (o: object) => productUrls(item(o)).map((u) => new URL(u).searchParams.get('q'));
const find = (products: unknown, it: AiItem = item(), country = '') => findProducts({ hits: products }, it, country).kinds;

describe('the search for a product by its name', () => {
  it('asks for the words that tell which one it is, and only for what is needed', () => {
    const u = new URL(productUrls(item({ name: 'A frozen Numero Uno Pizza, large pack' }))[0]);
    // The old address, world.openfoodfacts.org/cgi/search.pl, answers only to people with an account since December 2026.
    expect(u.origin + u.pathname).toBe('https://search.openfoodfacts.org/search');
    expect(u.searchParams.get('q')).toBe('numero uno pizza');
    expect(u.searchParams.get('fields')).toContain('nutriments');
  });
  it('adds the brand when the name leaves it out', () => {
    expect(asks({ name: 'Taaza milk', brand: 'Amul' })).toEqual(['amul taaza milk', 'amul']);
  });
  it('is not made with nothing to go by', () => {
    expect(asks({ name: 'A pack', brand: '' })).toEqual([]);
  });
  // The owner's snack of 26 December 2026. With every word the search finds nothing, because the pack's own name has two fewer.
  it('leaves out what only says that it is a snack, and asks for the brand alone after that', () => {
    expect(asks({ name: 'ROKeby Protein Classic Vanilla Snack', brand: 'Rokeby' })).toEqual(['rokeby protein vanilla', 'rokeby']);
  });
});

describe('the products it finds', () => {
  it('give the numbers of the pack, and its weight for "1 pizza"', () => {
    const [p] = find([MARGHERITA]);
    expect(p).toMatchObject({ name: 'Italpizza La Numero Uno Margherita', url: 'https://world.openfoodfacts.org/product/8015673028352', grams: 410, per100: { kcal: 207, protein: 10, carbs: 24, fat: 7.5, satfat: 3.7, sugar: 1.6, fibre: 1.6, sodium: 368 } });
  });
  it('are offered by what tells them apart when the name fits several, the best known first', () => {
    expect(find(ALL).map((p) => p.kind)).toEqual(['Margherita', 'Salamino', '5 Formaggi', 'Prosciutto & Funghi']);
    expect(find(ALL).map((p) => p.grams)).toEqual([410, 410, 410, 440]);
  });
  it('are only the one that was named, when its name says which', () => {
    const got = find(ALL, item({ name: 'Numero Uno Salamino pizza' }));
    expect(got.map((p) => p.name)).toEqual(['Italpizza La Numero Uno Salamino']); // not in capitals
  });
  it('are not asked about when the best known one is called exactly that', () => {
    const cola = (code: string, name: string, scans: number, kcal: number) => off(code, name, scans, 330, [kcal, 0, kcal / 4, 0], { brands: 'Coca-Cola', categories_tags: ['en:colas'] });
    const it = item({ name: 'Coca-Cola', brand: 'Coca-Cola', portion: '1 can', grams: 330, kcal: 139, protein: 0, carbs: 35, fat: 0 });
    expect(find([cola('5449000133328', 'Coca-Cola Cherry', 50, 45), cola('5449000000996', 'Coca-Cola', 900, 42)], it).map((p) => [p.name, p.per100.kcal])).toEqual([['Coca-Cola', 42]]);
  });
  it('leave out one whose numbers its sisters do not have, however well known: someone typed those wrong', () => {
    const maggi = (code: string, scans: number, kcal: number) => off(code, 'Numero Uno', scans, 0, [kcal, 9, kcal / 7.2, kcal / 25]);
    expect(find([maggi('8901058023800', 90, 175), maggi('8901058000191', 50, 229), maggi('8901058000290', 20, 232), maggi('8901058000221', 5, 226)])[0].per100.kcal).toBe(229);
  });
  it('sold in the country of the person come first', () => {
    const here = { ...SALAMINO, countries_tags: ['en:italy', 'en:australia'] };
    expect(find([MARGHERITA, here], item(), 'AU').map((p) => p.kind)).toEqual(['Salamino', 'Margherita']);
    expect(find([MARGHERITA, here], item(), '??').map((p) => p.kind)).toEqual(['Margherita', 'Salamino']);
  });
  it('are written the same twice: the better known one counts', () => {
    const twin = { ...MARGHERITA, code: '8015673000019', unique_scans_n: 2, product_name: 'Pizza Numero Uno Margherita 410g' };
    expect(find([twin, MARGHERITA, SALAMINO]).map((p) => p.url.split('/').pop())).toEqual(['8015673028352', '8015673029885']);
    expect(find([twin])[0].kind).toBe('Margherita'); // the kind of food and the weight are left out of it
  });
});

describe('a product that is not believed', () => {
  const only = (o: object) => find([{ ...MARGHERITA, ...o }]);
  const n = MARGHERITA.nutriments;
  it.each([
    ['another product', { product_name: 'La Numero Uno Margherita', brands: 'Nobody', categories_tags: ['en:ice-creams'] }],
    ['the whole pizza in the column for 100 g', { nutriments: WHOLE.nutriments }],
    ['calories that do not fit the rest', { nutriments: { ...n, 'energy-kcal_100g': 60 } }],
    ['no protein, carbs or fat', { nutriments: { 'energy-kcal_100g': 207 } }],
    ['no code to link to', { code: 'x' }],
  ])('%s', (_what, o) => expect(only(o)).toEqual([]));
  it('one far from what the AI saw: a sweet that is called after a drink', () => {
    const cola = item({ name: 'Coca-Cola', brand: 'Coca-Cola', portion: '1 can', grams: 330, kcal: 139, protein: 0, carbs: 35, fat: 0 });
    expect(find([off('4000000000011', 'Coca-Cola gums', 9, 175, [340, 5, 78, 0], { brands: 'Coca-Cola' })], cola)).toEqual([]);
  });
  it.each([null, {}, { products: 7 }, { products: [null, 7, {}] }])('an answer that is not one: %j', (x) => expect(findProducts(x, item()).kinds).toEqual([]));
});

describe('how much of it was eaten', () => {
  const grams = (o: object, p: object = MARGHERITA) => find([p], item(o))[0]?.grams;
  it('is the share of the pack', () => {
    expect(grams({ packs: 0.5, portion: 'half a pizza', grams: 175, kcal: 400 })).toBe(205);
    expect(grams({ packs: 2, portion: '2 pizzas', grams: 700, kcal: 1600 })).toBe(820);
  });
  it('stays as the AI has it when it is not said in packs, or the pack holds several', () => {
    expect(grams({ packs: null, portion: '200 g', grams: 200, kcal: 457 })).toBeNull();
    expect(grams({}, { ...MARGHERITA, product_quantity: 2460 })).toBeNull();
    expect(grams({}, { ...MARGHERITA, product_quantity: undefined })).toBeNull();
  });
  it('is never a pack of two for one: Maggi for one is 70 g, the double pack 140', () => {
    const maggi = (g: number) => off('8901058000290', 'Numero Uno', 90, g, [230, 9, 32, 7.3]);
    expect(find([maggi(620)])[0].grams).toBeNull();
    expect(find([maggi(410)])[0].grams).toBe(410);
  });
  it('is never the weight of another size of the same drink: a can of cola became a litre, a bottle a can', () => {
    const cola = (code: string, g: number, kcal: number) => off(code, 'Cola', 90, g, [kcal, 0, kcal / 4, 0], { brands: ['Cola'], categories_tags: ['en:beverages', 'en:colas'] }),
      had = (grams: number, kcal: number) => item({ name: 'Cola', brand: 'Cola', portion: '1 bottle', grams, kcal, protein: 0, carbs: kcal / 4, fat: 0 });
    expect(find([cola('5449000000996', 355, 42)], had(500, 210))[0]).toMatchObject({ grams: null, per100: { kcal: 42 } });
    expect(find([cola('5449000000996', 1000, 0.3)], had(330, 1))[0].grams).toBeNull();
    expect(find([cola('5449000000996', 330, 42)], had(350, 147))[0].grams).toBe(330);
  });
  it('is the dry weight of what is cooked in water, whose pack counts it dry', () => {
    const maggi = off('8901058851298', 'Maggi 2-Minute Masala Noodles', 80, 70, [427, 8.2, 63.5, 15.7], { brands: 'Maggi', categories_tags: ['en:instant-noodles'] });
    const eaten = item({ name: 'Maggi masala noodles', brand: 'Maggi', portion: '1 pack', grams: 280, kcal: 310, protein: 7, carbs: 45, fat: 12 });
    expect(find([maggi], eaten)[0].grams).toBe(70);
    // the pack of twelve is left out: neither its weight nor its numbers fit what was eaten
    expect(find([{ ...maggi, product_quantity: 840 }], eaten)).toEqual([]);
  });
});

describe('what the log says of a search', () => {
  it('is how many products came, and how many of them fit', () => {
    expect(findProducts({ hits: ALL }, item())).toMatchObject({ of: 7, fit: 6 });
  });
});

describe('a product whose brand sells several things', () => {
  const rokeby = (code: string, name: string, [kcal, protein, carbs, fat]: number[]) => off(code, name, 1, 160, [kcal, protein, carbs, fat], { brands: ['xx:Rokeby'], categories_tags: [] });
  const VANILLA = rokeby('9336243004361', 'Rokeby Protein Vanilla', [91.9, 9.4, 9.4, 1.9]),
    CHOC = rokeby('9336243004378', 'Rokeby Dutch Chocolate', [91.9, 9.4, 9.6, 1.7]),
    SHAKE = rokeby('9736043005061', 'Rokeby Protein Smoothie', [59.5, 7.1, 4.3, 1.5]),
    snack = item({ name: 'ROKeby Protein Classic Vanilla Snack', brand: 'Rokeby', grams: 160, kcal: 150, packs: null });
  it('is found among them, though the AI gave it two words more', () => {
    expect(find([CHOC, SHAKE, VANILLA], snack).map((p) => p.name)).toEqual(['Rokeby Protein Vanilla']);
  });
  it('is not another flavour when its own is not there', () => {
    expect(find([CHOC, SHAKE], snack)).toEqual([]);
  });
});
