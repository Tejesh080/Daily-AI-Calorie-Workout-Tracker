import { S } from './app';
import { PLAN_FOODS, mealNutrients, planFor, scalePlanDay, shareGrams, type PlanMeal } from './data/plan';
import { norm, stem, tokens, type Food } from './foods';
import { dayLog, logTime, peekDay, planIndexFor } from './logic';
import { NKEYS, dietOf, val, type Diet } from './nutrients';
import { OUT } from './leaveout';
import { buildRecipe } from './recipe';
import { SLOTS, type Entry, type Slot } from './state';
import { noteUse } from './usage';
import { hash, sum, uid } from './util';

export { OUT };

// The app's own dishes: the meals of the four ways of eating (src/data/plan.json) this person can eat, each sized for
// their calories the way its plan sizes it. Explore, the meal plan, the groceries and the log all take a dish from here,
// so its amounts and its numbers are the same everywhere. A dish is known by its name: no two share one, and one name
// always means the same foods (tests/menu.test.ts).

/**
 * What a dish was called in an earlier version of the app, and what it is called now. A plan, a logged food and a saved
 * copy know a dish by its name, so a name that changes in src/data/plan.json goes here (tests/dishnames.json has every
 * name there has been).
 */
export const OLD_DISH: Record<string, string> = {};
const nameNow = (name: string) => (Object.prototype.hasOwnProperty.call(OLD_DISH, name) ? OLD_DISH[name] : name);

export interface MenuDish {
  name: string;
  /** The name in two lines: "Moong dal chilla" and "with low-fat hung curd and papaya" ('' for a name of one part). */
  title: string;
  rest: string;
  /** The meals it is made for. */
  slots: Slot[];
  /** Its foods in grams, and what they give. */
  meal: PlanMeal;
  /** In whole numbers, as the screens show them: lists are ordered and totals added up by these. */
  kcal: number;
  protein: number;
  /** How much of it this is, against the amount it is made for, when it is not that (`serve()`). */
  n?: number;
}

/** Whose dishes someone eats: their own way of eating first, then those that leave out the same foods or more. */
export const EATS: Record<Diet, Diet[]> = { veg: ['veg', 'jain'], egg: ['egg', 'veg', 'jain'], nonveg: ['nonveg', 'egg', 'veg', 'jain'], jain: ['jain'] };

/** A dish's name as two lines. Not a word is changed: the part after "with", or after the first comma, goes under the rest. */
export function splitName(name: string): [title: string, rest: string] {
  let i = name.indexOf(' with ');
  if (i > 0) return [name.slice(0, i), name.slice(i + 1)];
  i = name.indexOf(', ');
  return i > 0 ? [name.slice(0, i), `with ${name.slice(i + 2)}`] : [name, ''];
}

/** The numbers a dish is shown with. They are whole from the start, so what is planned, logged and eaten is one number. */
const WHOLE = new Set<number>((['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => NKEYS.indexOf(k)));
function toDish(m: PlanMeal, slot: Slot): MenuDish {
  const [title, rest] = splitName(m.name),
    meal = { ...m, v: m.v.map((x, i) => (x != null && WHOLE.has(i) ? Math.round(x) : x)) };
  return { name: meal.name, title, rest, slots: [slot], meal, kcal: val(meal.v, 'kcal'), protein: val(meal.v, 'protein') };
}

/** The name of a dish and its foods, for whether something in it is left out. */
const namesIn = (d: Pick<MenuDish, 'name' | 'meal'>) => [d.name, ...d.meal.items.map(([id]) => PLAN_FOODS[String(id)]?.l ?? '')].join(', ');
/**
 * Worked out when first asked for, and again when the person's way of eating, their calories or what they leave out
 * change. `whole`: the dishes for how they eat, also those with a food they leave out.
 */
let made: { key: string; all: MenuDish[]; by: Map<string, MenuDish>; whole: MenuDish[] } | null = null;
function dishes() {
  const diet = dietOf(S.profile ?? {}),
    { kcal } = S.targets,
    { currency, out } = S.prefs,
    key = `${diet} ${kcal} ${currency} ${out ?? ''}`;
  if (made?.key === key) return made;
  const by = new Map<string, MenuDish>();
  for (const d of EATS[diet])
    for (const day of planFor(d, currency))
      scalePlanDay(day, kcal, currency).forEach((m, i) => {
        const known = by.get(m.name);
        // One dish is a lunch in one plan and a dinner in another. Its amounts are those of the plan that comes first.
        if (!known) by.set(m.name, toDish(m, SLOTS[i]));
        else if (!known.slots.includes(SLOTS[i])) known.slots.push(SLOTS[i]);
      });
  const whole = [...by.values()],
    not = OUT.filter((o) => out?.includes(o.k)),
    all = not.length ? whole.filter((d) => !not.some((o) => o.has.test(namesIn(d)))) : whole;
  return (made = { key, all, by: not.length ? new Map(all.map((d) => [d.name, d])) : by, whole });
}
/** Every dish this person can eat, and does not leave out. */
export const menu = (): MenuDish[] => dishes().all;
/** The dish of that name, if this person can eat it and the app still has it. */
export const menuDish = (name: string): MenuDish | undefined => dishes().by.get(nameNow(name));
/**
 * The app's own dish for a meal of a date: its 28 days go round and round. In place of one with a food they leave out
 * stands another of that meal with about the same calories, the same one all day long. Null when they leave out so much
 * that the meal has no dish.
 */
export const plannedByDate = (date: string, slot: Slot): MenuDish | null => {
  const plan = planFor(dietOf(S.profile ?? {}), S.prefs.currency),
    { name } = plan[planIndexFor(date, plan.length)][SLOTS.indexOf(slot)],
    d = menuDish(name);
  if (d) return d;
  const kcal = dishes().whole.find((x) => x.name === name)?.kcal ?? 0,
    near = menu()
      .filter((x) => x.slots.includes(slot))
      .sort((a, b) => Math.abs(a.kcal - kcal) - Math.abs(b.kcal - kcal) || a.name.localeCompare(b.name))
      .slice(0, 8);
  return near.length ? near[hash(`${date} ${slot}`).split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % near.length] : null;
};
/** The foods this person can leave out: those that some dish for their way of eating has. */
export const canLeaveOut = () => OUT.filter((o) => S.prefs.out?.includes(o.k) || dishes().whole.some((d) => o.has.test(namesIn(d))));

// ---------- how much of it ----------
/** What a dish weighs, all its foods together. */
export const dishGrams = (d: Pick<MenuDish, 'meal'>) => sum(d.meal.items, (i) => i[1]);
/** Another amount of a dish, `n` times the one it is made for: its foods, its numbers and what is logged change together. */
export function serve(d: MenuDish, n: number): MenuDish {
  if (n === 1) return d;
  const items = Number.isInteger(n) ? d.meal.items.map(([id, g]): [number | string, number] => [id, Math.round(g * n * 10) / 10]) : shareGrams(d.meal.items, dishGrams(d) * n),
    // From the foods as they are now, or the numbers jumped when one of them was changed later.
    v = mealNutrients(items).map((x, i) => (x != null && WHOLE.has(i) ? Math.round(x) : x)),
    meal: PlanMeal = { ...d.meal, items, v };
  return { ...d, meal, kcal: val(v, 'kcal'), protein: val(v, 'protein'), n };
}
/** How much of a dish a logged food is, against the amount it is made for. */
export const servedAs = (d: MenuDish, e: Entry) => (e.g ? e.g / dishGrams(d) : 1);

// ---------- kinds ----------
const kind = (k: string, label: string, words: string) => ({ k, label, has: new RegExp(`\\b(?:${words})`, 'i') });
/** Kinds of dish to look through, by the name of the main dish. */
export const KINDS = [
  kind('paneer', 'Paneer', 'paneer(?! stew)'),
  kind('dal', 'Dal', 'dal(?! chilla| suji| pulao)|rajma'),
  kind('beans', 'Beans and chana', 'boiled (?!egg)|rajma|channa|roasted chana|sprouted dry peas'),
  kind('tofu', 'Tofu', 'tofu'),
  kind('soya', 'Soya', 'soya|boiled soybeans'),
  kind('chilla', 'Chilla and thepla', '\\w* ?chilla|thepla|khakhra'),
  kind('dosa', 'Dosa and idli', 'dosa|idli|uttapam|handvo'),
  kind('dhokla', 'Dhokla', 'dhokla|khaman'),
  kind('daliya', 'Daliya and porridge', 'dali[ya]+|\\w+ porridge|khichdi'),
  kind('poha', 'Poha and upma', 'poha|upma'),
  kind('sprouts', 'Sprouts', 'sprout|stir-fried moong'),
  kind('shakes', 'Shakes and lassi', 'protein (?:shake|smoothie|lassi)'),
  kind('egg', 'Egg', 'eggs?\\b|omelette|anda\\b'),
  kind('chicken', 'Chicken', 'chicken'),
  kind('fish', 'Fish', 'fish|tuna'),
  kind('mutton', 'Mutton', 'mutton|keema matar'),
] as const;
export const ofKind = (k: string): MenuDish[] => {
  const has = KINDS.find((x) => x.k === k)?.has;
  return has ? menu().filter((d) => has.test(d.title)) : [];
};

// ---------- lists ----------
export type DishSort = 'protein' | 'kcal';
/** In order of the numbers on screen: the most protein first, or the fewest calories. Equals go by the other number, then by name. */
export const sortDishes = (list: readonly MenuDish[], by: DishSort): MenuDish[] =>
  [...list].sort((a, b) => (by === 'protein' ? b.protein - a.protein || a.kcal - b.kcal : a.kcal - b.kcal || b.protein - a.protein) || a.name.localeCompare(b.name));
/**
 * "High protein" and "Lighter": of each meal's dishes the quarter with the most protein, or with the fewest calories, in
 * that order. By the meal, because no snack has the protein of a dinner: one line drawn through all of them left some
 * people without a single high protein dinner, and gave others nearly every dish. Those equal to the last one are in.
 */
export function quarter(by: DishSort, slots: readonly Slot[] = SLOTS): MenuDish[] {
  const out = new Set<MenuDish>();
  for (const s of slots) {
    const list = sortDishes(menu().filter((d) => d.slots.includes(s)), by),
      last = list[Math.ceil(list.length / 4) - 1];
    for (const d of list) if (by === 'protein' ? d.protein >= last.protein : d.kcal <= last.kcal) out.add(d);
  }
  return sortDishes([...out], by);
}
/** The food that gives a dish most of its protein: tofu in seven of the ten dinners with the most of it. */
const mains = new Map<string, string>();
export function mainFood(d: MenuDish): string {
  let m = mains.get(d.name);
  if (m === undefined) {
    const protein = ([id, g]: PlanMeal['items'][number]) => val(PLAN_FOODS[String(id)]?.v ?? [], 'protein') * g;
    mains.set(d.name, (m = String([...d.meal.items].sort((a, b) => protein(b) - protein(a))[0]?.[0] ?? '')));
  }
  return m;
}
/**
 * `n` dishes of a list to look at, in its order: one for each main food, then others while there is room, and no name
 * twice. Tofu tikka, tofu masala and five more tofu dishes in a row are no choice.
 */
export function varied(list: readonly MenuDish[], n: number): MenuDish[] {
  const take = new Set<MenuDish>(),
    foods = new Set<string>(),
    names = new Set<string>();
  for (const other of [true, false])
    for (const d of list) {
      if (take.size >= n || names.has(d.title) || (other && foods.has(mainFood(d)))) continue;
      take.add(d);
      names.add(d.title);
      foods.add(mainFood(d));
    }
  return list.filter((d) => take.has(d));
}
/**
 * The `n` dishes of a meal to show first for the most protein or the fewest calories: one for each main food as far as they go,
 * in the order of the numbers. The quarter with the most protein is nearly all tofu for a veg dinner and all shakes for a snack,
 * so it is taken from every dish that has at least half the protein of the best one.
 */
export function bestOf(by: DishSort, slot: Slot, n = 5): MenuDish[] {
  const all = sortDishes(menu().filter((d) => d.slots.includes(slot)), by);
  return varied(by === 'protein' ? all.filter((d) => d.protein * 2 >= all[0].protein) : quarter(by, [slot]), n);
}
/** A few dishes to look at, others every day and the same all day long. */
export const ofTheDay = (list: readonly MenuDish[], date: string, n: number): MenuDish[] => {
  const by = new Map(list.map((d) => [d, hash(`${date} ${d.name}`)]));
  return varied([...list].sort((a, b) => (by.get(a)! < by.get(b)! ? -1 : 1)), n);
};

// ---------- search ----------
/** What else the words of the dishes and their foods are called. The search's own list (SYN in src/foods.ts) goes one way only. */
const ALSO: Record<string, string> = {
  aloo: 'potato', anda: 'egg', baingan: 'eggplant brinjal aubergine', besan: 'gram flour', bhindi: 'okra lady finger ladyfinger', buttermilk: 'chaas chhachh', chaulai: 'amaranth', chickpeas: 'chole chana kabuli',
  chilla: 'cheela pancake', curd: 'yogurt dahi', dal: 'lentils', dalia: 'broken wheat porridge daliya', daliya: 'broken wheat porridge dalia', dosa: 'dosai', gajar: 'carrot', gobhi: 'cauliflower gobi', jowar: 'sorghum millet',
  kakdi: 'lotus stem', karela: 'bitter gourd', keema: 'mince', khichdi: 'khichri', lauki: 'bottle gourd', lobia: 'black eyed beans', makki: 'maize corn', matar: 'peas', matki: 'moth beans', methi: 'fenugreek', milk: 'doodh',
  moong: 'mung', murmura: 'puffed rice', omelette: 'omelet', palak: 'spinach', paneer: 'cottage cheese', petha: 'pumpkin', poha: 'flattened rice', rajma: 'kidney beans', rice: 'chawal', roti: 'chapati phulka', sarson: 'mustard',
  seviyan: 'vermicelli', soyabean: 'soya', soybeans: 'soya', tinde: 'apple gourd', tori: 'ridge gourd', urad: 'black gram', uttapam: 'uttapa', whey: 'protein powder',
};
/** The words of a text as they are matched, with what else each of them is called. */
function wordsIn(text: string): string[] {
  const said = norm(text).split(' ');
  return [...new Set([...said, ...said.flatMap((x) => (Object.prototype.hasOwnProperty.call(ALSO, x) ? ALSO[x].split(' ') : []))].map(stem))];
}
/** The words of a dish: of its name and of its foods. */
type Named = Pick<MenuDish, 'name' | 'meal'>;
const wordsOf = new Map<string, string[]>();
function haystack(d: Named): string[] {
  let w = wordsOf.get(d.name);
  if (!w) wordsOf.set(d.name, (w = wordsIn([d.name, ...d.meal.items.map(([id]) => PLAN_FOODS[String(id)]?.l ?? '')].join(' '))));
  return w;
}
/** Whether words have every word of `q`, whole. `typing`: the last one may still be being typed, so its beginning is enough. */
function matcher(q: string, typing = false): (words: string[]) => boolean {
  const asked = tokens(q);
  return (words) => !!asked.length && asked.every((alts, i) => alts.some((a) => a.split(' ').every((part) => words.some((w) => w === part || (typing && i === asked.length - 1 && w.startsWith(part))))));
}
/**
 * The dishes with every word typed in their name or among their foods: first those that are called that ("Paneer tikka"),
 * then those that only have it beside them, each the most protein first. A word counts whole ("peas" are not peanuts);
 * only when nothing has it whole is it taken as the beginning of one that is being typed.
 */
export function searchDishes(q: string): { named: MenuDish[]; more: MenuDish[] } {
  let has = matcher(q),
    found = menu().filter((d) => has(haystack(d)));
  if (!found.length) {
    has = matcher(q, true);
    found = menu().filter((d) => has(haystack(d)));
  }
  const list = sortDishes(found, 'protein'),
    named = new Set(list.filter((d) => has(wordsIn(d.title))));
  return { named: [...named], more: list.filter((d) => !named.has(d)) };
}
export const findDishes = (q: string): MenuDish[] => Object.values(searchDishes(q)).flat();
/** The food for which a dish was found, when its name does not have the words: "whey protein" in a shake. */
export function foodWith(d: MenuDish, q: string): string | undefined {
  const has = matcher(q, true);
  if (has(wordsIn(d.name))) return undefined;
  return d.meal.items.map(([id]) => PLAN_FOODS[String(id)]?.l ?? '').find((l) => has(wordsIn(l)));
}
/** Whether a search finds nothing because of the foods they leave out. */
export function theyLeftOut(q: string): boolean {
  const has = matcher(q);
  return !!S.prefs.out && !menu().some((d) => has(haystack(d))) && dishes().whole.some((d) => has(haystack(d)));
}
/** Whether how they eat is why a search finds nothing: other people's dishes have these words whole, theirs do not ("egg"). */
export function leftOut(q: string): boolean {
  const has = matcher(q),
    diet = dietOf(S.profile ?? {});
  if (diet === 'nonveg' || dishes().whole.some((d) => has(haystack(d)))) return false;
  return EATS.nonveg.some((d) => planFor(d).flat().some((meal) => has(haystack({ name: meal.name, meal }))));
}

// ---------- in the log ----------
/** Logs a dish as one food. It keeps its own foods, to be changed one by one, and the dish's name even when it gets another one. */
export function logDish(date: string, slot: Slot, d: MenuDish): Entry {
  const { items, v, x } = d.meal;
  const e: Entry = { id: uid(), slot, name: d.name, fid: null, g: sum(items, (i) => i[1]), v: [...v], plan: d.name, items: items.map(([id, g]): [number | string, number] => [id, g]), t: logTime(date, slot) };
  if (x?.length) e.x = [...x];
  dayLog(date).e.push(e);
  const own = savedDish(d.name);
  if (own) noteUse(S.used, own.id, own.portions[0][1] * (d.n ?? 1)); // eaten, so it stands higher among their meals
  return e;
}
/** The mark of a plan meal logged before 25 December 2026: its place in the 28 days, "9-0". */
export const OLD_MARK = /^\d+-\d$/;
/**
 * Which dish of the app a logged food is, by its name of now. An old mark means another dish for another way of eating,
 * so there the food's own name has to say it.
 */
export function dishOf(e: Entry): string | undefined {
  if (!e.plan) return undefined;
  return OLD_MARK.test(e.plan) ? (EVERY.has(nameNow(e.name)) ? nameNow(e.name) : undefined) : nameNow(e.plan);
}
/** The names of all the app's dishes, for every way of eating. */
const EVERY = new Set(EATS.nonveg.flatMap((d) => planFor(d).flat().map((m) => m.name)));
/** The foods in a day's log that are this dish, or the copy of it the person saved, the last one first. */
export function loggedDishes(date: string, name: string): Entry[] {
  const own = savedDish(name)?.id;
  return (peekDay(date)?.e ?? []).filter((e) => dishOf(e) === name || (own != null && e.fid === own)).reverse();
}
export const loggedDish = (date: string, name: string): Entry | undefined => loggedDishes(date, name)[0];

// ---------- saved ----------
/** The id of the person's own copy of a dish: worked out from its name, so the dish knows whether it was saved. */
export const savedId = (name: string) => `d-${hash(name)}`;
export function savedDish(name: string): Food | undefined {
  const ids = new Set<Food['id']>([name, ...Object.keys(OLD_DISH).filter((old) => OLD_DISH[old] === name)].map(savedId));
  return S.myFoods.find((f) => ids.has(f.id));
}
/** A food of a dish as an ingredient, under the plain name the plan has for it. */
function ingredient(id: number | string): Food {
  const { l, v, u } = PLAN_FOODS[String(id)];
  return { id, name: l.charAt(0).toUpperCase() + l.slice(1), src: String(id).startsWith('i-') ? 'i' : String(id).startsWith('n-') ? 'n' : 's', v, portions: u ? [[`1 ${u[1]}`, u[0]]] : [] };
}
/**
 * Keeps a copy of a dish among the person's own meals, as a recipe whose one serving is the dish. From then on it is
 * theirs: it stands in the log sheet, can be changed, and stays as it is when their calories change.
 */
export function saveDish(d: MenuDish): Food {
  const was = savedDish(d.name);
  if (was) return was;
  const f = buildRecipe(savedId(d.name), d.name, d.meal.items.map(([id, g]) => ({ f: ingredient(id), g })), 1, null),
    g = sum(d.meal.items, (i) => i[1]);
  // One serving has the very numbers of the dish. Added up again from its foods, up to one copy in twenty was a calorie
  // off. A hair over, so that what stands exactly between two whole numbers is rounded the same way.
  f.v = d.meal.v.map((x) => (x == null ? null : Number(((x / g) * 100 * 1.000001).toPrecision(8))));
  f.recipe!.dish = d.name;
  S.myFoods.unshift(f);
  return f;
}
