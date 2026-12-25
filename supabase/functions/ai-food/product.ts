// Finds a packaged product by its name in Open Food Facts, for the ai-food function: the free half of looking a food up
// (the AI service's web search is the other one, lookupBody() in sanitize.ts). The app does not use this file.
// Its numbers are typed in by its users, so a product counts only when its name, its sums and its size all fit.
// The search is the newer one (https://search.openfoodfacts.org/docs): the old address answers only to people with an
// account since December 2026. Never while typing.
import { pageOf, type AiItem, type Page } from './sanitize.ts';

/** Words that say how a product is packed or that it is one, never which one it is. */
const NOISE = new Set('a an the of in with and or from my one pack packs packet packets pouch bag box bottle can tin jar tub carton block piece pieces slice slices serve serving large medium small big size frozen fresh flavour flavoured flavor flavored brand'.split(' '));
/** The words of a name, as any two people would write them: without accents, capitals and marks. */
const words = (x: unknown): string[] => (typeof x === 'string' ? x : '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/yoghurt/g, 'yogurt').match(/[\p{L}\p{N}]+/gu) ?? [];
/** A word without its plural ending. */
const stem = (w: string) => (w.length > 3 ? w.replace(/e?s$/, '') : w);
/**
 * Words the AI adds to say what a product is, "Rokeby Protein classic vanilla snack", which its name there may not have. They
 * are not looked for, and choose between products that fit without them.
 */
const SOFT = new Set('classic original regular plain traditional natural premium real snack snacks drink beverage food style range'.split(' '));
/** The words that tell which product a food is: its brand and its name. */
const telling = (it: AiItem) => {
  const all = [...new Set([...words(it.brand), ...words(it.name)])].filter((w) => !NOISE.has(w)),
    hard = all.filter((w) => !SOFT.has(w));
  return hard.length ? hard : all;
};

/**
 * The addresses to search for a food, one after the other until something fits: every telling word, then the brand alone,
 * because one word too many finds nothing. None when its name says nothing to go by.
 */
export function productUrls(it: AiItem): string[] {
  const want = telling(it),
    brand = words(it.brand).filter((w) => !NOISE.has(w) && !SOFT.has(w)),
    url = (ws: string[]) => `https://search.openfoodfacts.org/search?${new URLSearchParams({ q: ws.join(' '), page_size: '50', langs: 'en', fields: 'code,product_name,generic_name,brands,categories_tags,countries_tags,product_quantity,unique_scans_n,nutriments' })}`;
  return [...new Set([want, brand].filter((ws) => ws.length).map(url))];
}

/** The per 100 g column of a product, in the app's units: salt and sodium stand there in grams. */
function column(n: Record<string, unknown>) {
  const at = (k: string, mul = 1) => (n[`${k}_100g`] == null || n[`${k}_100g`] === '' ? null : Number(n[`${k}_100g`]) * mul);
  return { kcal: at('energy-kcal') ?? at('energy', 1 / 4.184), protein: at('proteins'), carbs: at('carbohydrates'), fat: at('fat'), satfat: at('saturated-fat'), sugar: at('sugars'), fibre: at('fiber'), sodium: at('sodium', 1000) ?? at('salt', 400) };
}
/** Whether two amounts can be the same thing: within half and double of each other (or `times`), or a hair apart. */
const near = (x: number, y: number, slack: number, times = 2) => Math.abs(x - y) <= slack || (x >= y / times && x <= y * times);

/** A name in capitals, in small letters: "LA NUMERO UNO" is "La Numero Uno". */
const calm = (x: string) => (x === x.toUpperCase() && /\p{Lu}{4}/u.test(x) ? x.toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : x);
/** What is left of a name without the words that were looked for, the brand and the size: "Margherita". */
function kindOf(name: string, known: Set<string>): string {
  const left = name
    .replace(/\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml|cl|l|oz)\b\.?/gi, ' ')
    .split(/\s+/)
    .filter((t) => !words(t).length || !words(t).every((w) => known.has(stem(w)) || NOISE.has(w)));
  const small = (t: string) => !/\d/.test(t) && words(t).join('').length < 3;
  while (left.length && small(left[0])) left.shift();
  while (left.length && small(left[left.length - 1])) left.pop();
  return left.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '');
}

/** The country's name the way Open Food Facts writes it, from two letters: "en:australia". */
function countryTag(code: string): string {
  try {
    return `en:${words(new Intl.DisplayNames(['en'], { type: 'region' }).of(code)).join('-')}`;
  } catch {
    return '';
  }
}

/**
 * The products in an answer that the food can be, the best known first, those sold in the person's country before others.
 * More than one when the name fits several and none is called exactly that: the person says which. `of` and `fit` are for
 * the log: how many came, and how many of them are believed.
 */
export function findProducts(answer: unknown, it: AiItem, country = ''): { kinds: Page[]; of: number; fit: number } {
  const list = (answer as { hits?: unknown } | null)?.hits,
    products = (Array.isArray(list) ? list : []).filter((p): p is Record<string, unknown> => !!p && typeof p === 'object'),
    want = telling(it).map(stem),
    tag = country ? countryTag(country) : '',
    soft = [...new Set(words(it.name))].filter((w) => SOFT.has(w)).map(stem),
    fits: (Page & { exact: boolean; here: boolean; scans: number; soft: number })[] = [];
  for (const p of products) {
    const own = typeof p.product_name === 'string' ? p.product_name : '',
      names = calm(own.trim()),
      tags = (x: unknown) => (Array.isArray(x) ? x.join(' ') : ''),
      // "xx:Rokeby": a brand carries the language it was written in.
      brands = (Array.isArray(p.brands) ? p.brands : String(p.brands ?? '').split(',')).map((b) => String(b).replace(/^[a-z]{2}:/, '').trim()),
      brand = brands[0] ?? '',
      said = words(own).join(''),
      all = words(`${own} ${p.generic_name ?? ''} ${tags(brands)} ${tags(p.categories_tags)}`).join('');
    if (!names || !/^\d{6,}$/.test(String(p.code)) || !want.length || !want.every((w) => all.includes(w))) continue;
    const per100 = column((p.nutriments ?? {}) as Record<string, unknown>);
    // The sums have to come out: 4 calories for a gram of protein or carbs, 9 for fat. Fibre and alcohol explain a little.
    if ([per100.kcal, per100.protein, per100.carbs, per100.fat].some((x) => x == null || !Number.isFinite(x))) continue;
    if (Math.abs(4 * per100.protein! + 4 * per100.carbs! + 9 * per100.fat! - per100.kcal!) > per100.kcal! * 0.25 + 20) continue;
    // It has to be about what the AI saw: so many packs of it, or food as rich as that. Noodles are only the first:
    // eaten with their water, and counted dry on the pack.
    const pack = Number(p.product_quantity),
      eaten = it.packs && pack > 0 ? it.packs * pack : null,
      // A drink comes in a can, a bottle and a litre under one name, and the AI saw which: a can of cola was logged as a litre.
      sizes = tags(p.categories_tags).includes('beverages') || (per100.kcal! * (eaten ?? 0)) / 100 < 40,
      packs = eaten != null && (sizes ? Math.abs(eaten - it.grams) <= it.grams * 0.15 : near((per100.kcal! * eaten) / 100, it.kcal, 20, 1.6)); // never a double pack
    if (!packs && !near(per100.kcal!, (it.kcal / it.grams) * 100, 15)) continue;
    const known = new Set([...want, ...words(brand).map(stem)]),
      kind = kindOf(names, known),
      page = pageOf({ name: words(brand).some((w) => words(names).includes(w)) || !brand ? names : `${calm(brand)} ${names}`, kind, per100, url: `https://world.openfoodfacts.org/product/${p.code}`, grams: packs ? eaten : null });
    if (page) fits.push({ ...page, exact: !kind && want.every((w) => said.includes(w)), here: !!tag && tags(p.countries_tags).split(' ').includes(tag), scans: Number(p.unique_scans_n) || 0, soft: soft.filter((w) => all.includes(w)).length });
  }
  fits.sort((a, b) => b.soft - a.soft || Number(b.here) - Number(a.here) || b.scans - a.scans);
  // Of three or more of the same name, one whose calories are not those of the others was typed in wrong: the best known
  // Maggi there has 310 where the pack prints 384.
  const twins = fits.filter((x) => x.soft === fits[0].soft && x.exact === fits[0].exact),
    mid = twins.map((x) => x.per100.kcal).sort((a, b) => a - b)[twins.length >> 1];
  if (twins.length > 2) fits.splice(0, 0, ...fits.splice(fits.indexOf(twins.find((x) => Math.abs(x.per100.kcal - mid) <= mid * 0.1)!), 1));
  // One that only says the brand and the line cannot be told from its sisters, unless it is the best known one and is
  // called just what the person said.
  const named = fits.filter((x) => x.kind),
    one = !!fits.length && (fits[0].exact || !named.length),
    seen = new Set<string>();
  const kinds = (one ? fits.slice(0, 1) : named).filter((x) => {
    const key = words(x.kind).map(stem).sort().join(' ');
    return !seen.has(key) && !!seen.add(key);
  });
  return { kinds: kinds.slice(0, 4).map(({ name, kind, per100, url, grams }) => ({ name, kind, per100, url, grams })), of: products.length, fit: fits.length };
}
