// Home recipes: ingredients by weight, turned into a food of the user's own with values per 100 g and a
// serving size, so a family dal or sabzi can be logged in one tap.
import { mergeEst } from './estimate';
import { forGrams, type Food } from './foods';
import { shownName } from './names';
import { vegMark } from './vegmark';
import { NKEYS, add, zero, type NKey, type NVec } from './nutrients';
import type { Entry } from './state';
import { sig } from './util';

export interface RecipeItem { f: Food; g: number }
/** The most of one ingredient that is taken as meant. */
export const MOST_POT = 100_000;

export function recipeIssue(name: string, items: RecipeItem[], servings: number, cooked: number | null): string | null {
  if (!name.trim()) return 'Give the recipe a name';
  if (!items.length) return 'Add at least one ingredient';
  const bad = items.find((i) => !(i.g > 0));
  if (bad) return `Enter grams for ${shownName(bad.f)}`;
  const huge = items.find((i) => i.g > MOST_POT);
  if (huge) return `Check the grams for ${shownName(huge.f)}: that is more than 100 kg`;
  if (!(servings >= 1 && servings <= 50)) return 'Servings must be between 1 and 50';
  if (cooked != null && !(cooked > 0)) return 'Cooked weight must be more than 0 g';
  return null;
}

/** Strictest diet mark across the ingredients; none when any ingredient has no mark. */
function dietOf(items: RecipeItem[]): Pick<Food, 'diet' | 'jain'> {
  const ds = items.map((i) => vegMark(i.f));
  const jain = items.every((i) => i.f.jain === true);
  if (ds.includes('n')) return { diet: 'n', jain: false };
  if (ds.some((d) => d == null)) return { jain: false };
  return { diet: ds.includes('e') ? 'e' : 'v', jain };
}

/** What one serving weighs: whole grams, but a tenth of a gram for a small one, where 2.5 g read as 3 g is a fifth too much. */
const serving = (g: number) => (g < 100 ? Math.max(0.1, Math.round(g * 10) / 10) : Math.round(g));

/**
 * The recipe as a food. Values are per 100 g of the cooked dish when its weight is given, else of the raw total.
 * Every known value is kept; nutrients that some ingredients have no data for are listed in x (at least).
 */
export function buildRecipe(id: string, name: string, items: RecipeItem[], servings: number, cooked: number | null): Food {
  const total = items.reduce<NVec>((a, i) => add(a, forGrams(i.f, i.g)), zero().map(() => null));
  const raw = items.reduce((a, i) => a + i.g, 0);
  const weight = cooked && cooked > 0 ? cooked : raw;
  const v: NVec = total.map((x) => (x == null ? null : sig((x / weight) * 100)));
  // Partly known: an ingredient has no figure, or its own figure is already only "at least".
  const x = NKEYS.filter((key, k) => v[k] != null && items.some((i) => i.f.v[k] == null || i.f.x?.includes(key))) as NKey[];
  // Estimated in any ingredient (src/estimate.ts): estimated in the dish too.
  const est = mergeEst(items.map((i) => i.f));
  return {
    id,
    name: name.trim(),
    src: 'u',
    v,
    portions: [['1 serving', serving(weight / servings)]],
    ...dietOf(items),
    ...(x.length ? { x } : {}),
    ...(est ? { est } : {}),
    recipe: { items: items.map((i) => ({ f: snapshot(i.f), g: i.g })), servings, cooked: cooked && cooked > 0 ? cooked : null },
  };
}

/** Just enough of an ingredient to rebuild the recipe: no nested recipe, at most 4 portions. */
function snapshot(f: Food): Food {
  const s: Food = { id: f.id, name: f.name, src: f.src, v: f.v, portions: f.portions.slice(0, 4) };
  if (f.brand) s.brand = f.brand;
  if (f.diet) s.diet = f.diet;
  if (f.jain) s.jain = true;
  if (f.x?.length) s.x = f.x;
  if (f.est) s.est = f.est;
  return s;
}

/** Nutrients in one serving of a recipe. */
export const recipeServing = (r: Food) => forGrams(r, r.portions[0]?.[1] ?? 100);

/**
 * Foods that were logged together, saved as one meal of the person's own: a single food whose one serving is the
 * whole meal, built the same way as a recipe so it can be opened and changed later. A quick add with no weight
 * goes in as it is. Null when there is no name or nothing to save.
 */
export function mealFromEntries(id: string, name: string, entries: Pick<Entry, 'name' | 'fid' | 'g' | 'v' | 'x' | 'est'>[]): Food | null {
  if (!name.trim() || !entries.length) return null;
  const items: RecipeItem[] = entries.map((e, i) => {
    const g = e.g && e.g > 0 ? e.g : 100;
    const f: Food = { id: e.fid ?? `${id}-${i}`, name: e.name, src: 'u', v: e.v.map((x) => (x == null ? null : (x / g) * 100)), portions: [] };
    // A logged food can already be marked "at least" for a nutrient (part of it had no data): keep that mark.
    if (e.x?.length) f.x = e.x;
    if (e.est) f.est = e.est;
    return { f, g };
  });
  return buildRecipe(id, name, items, 1, null);
}
