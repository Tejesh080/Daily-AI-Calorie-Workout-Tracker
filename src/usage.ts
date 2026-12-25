import { defaultGrams, entryName, type Food } from './foods';
import { val } from './nutrients';
import type { DayLog, Entry, Slot } from './state';
import { addDays } from './util';

// How each food has been used: how often, how much last time and when. This is what lets the log sheet open
// on the foods a person actually eats, at the amount they actually eat.

/** [times logged, grams last time, when last logged] by food id. */
export type Used = Record<string, [number, number, number]>;

const MOST = 6;
const MEALS = 4;
const KEEP = 400;
const SPAN = 60;

/** How often each food was logged in one meal over the last `span` days ending on `end`, from the log itself. */
export function slotCounts(days: Record<string, DayLog>, slot: Slot, end: string, span = SPAN): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < span; i++) {
    const es = days[addDays(end, -i)]?.e;
    if (!es) continue;
    for (const e of es) if (e.slot === slot && e.fid != null) out.set(String(e.fid), (out.get(String(e.fid)) ?? 0) + 1);
  }
  return out;
}

/** The foods of a meal as one key, whatever order they were added in. */
export const mealKey = (es: readonly Pick<Entry, 'name' | 'fid'>[]) => es.map((e) => entryName(e).toLowerCase()).sort().join('|');
/**
 * The meals eaten in this slot with the same foods on two days or more in the four weeks before `date`, the most often
 * first and between equals the latest. Each comes as its foods on the last of those days, so a tap copies those amounts,
 * and with how many days it was.
 */
export function usualMeals(days: Record<string, DayLog>, date: string, slot: Slot, max = 2): { date: string; es: Entry[]; n: number }[] {
  const found = new Map<string, { date: string; es: Entry[]; n: number }>();
  for (let i = 1; i <= 28; i++) {
    const d = addDays(date, -i),
      es = (days[d]?.e ?? []).filter((e) => e.slot === slot);
    if (!es.length) continue;
    const key = mealKey(es),
      m = found.get(key);
    if (m) m.n++;
    else found.set(key, { date: d, es, n: 1 });
  }
  return [...found.values()].filter((m) => m.n > 1).sort((a, b) => b.n - a.n).slice(0, max);
}

/**
 * Of these foods, those that are not in their meal among `there` yet. One roti there stands for one roti here. Under a
 * name of the app's own (Calories only, an imported meal) there is no amount either, so the calories tell one from another.
 */
export function missingFrom(es: readonly Entry[], there: readonly Entry[]): Entry[] {
  const unnamed = (n: string) => n === 'Calories only' || n.endsWith(' from MyFitnessPal');
  const key = (e: Entry) => `${e.slot} ${entryName(e).toLowerCase()} ${unnamed(e.name) ? Math.round(val(e.v, 'kcal')) : ''}`;
  const has = new Map<string, number>();
  for (const e of there) has.set(key(e), (has.get(key(e)) ?? 0) + 1);
  return es.filter((e) => {
    const n = has.get(key(e)) ?? 0;
    if (n) has.set(key(e), n - 1);
    return !n;
  });
}

/** Records one more use of a food. Old, rarely used foods are dropped once the list grows long. */
export function noteUse(used: Used, id: Food['id'], grams: number, now = Date.now()) {
  const k = String(id);
  used[k] = [(used[k]?.[0] ?? 0) + 1, grams, now];
  const keys = Object.keys(used);
  if (keys.length > KEEP) {
    keys.sort((a, b) => used[a][2] - used[b][2]);
    for (const old of keys.slice(0, keys.length - KEEP)) delete used[old];
  }
}

/** The amount to offer for a food: what was eaten last time, or its usual portion if it was never logged. */
export function lastGrams(used: Used, f: Food): number {
  return used[String(f.id)]?.[1] ?? defaultGrams(f);
}

/** Whether a food has been logged before, so the row can say the amount is the one from last time. */
export const usedBefore = (used: Used, f: Food) => !!used[String(f.id)];

/**
 * What the log sheet opens on, before anything is typed: the foods logged at least twice, most used first,
 * then everything else from recent foods and the person's own foods in the order given. Saved meals and home
 * recipes (up to four, the most recently used first) are lifted out into `meals` so they sit at the top. A food of the
 * person's own is shown as it is now, not as the copy in recent foods, which does not know it is a recipe.
 */
export interface Quick { meals: Food[]; most: Food[]; rest: Food[] }
export function quickList(recent: Food[], mine: Food[], used: Used, inSlot?: Map<string, number>): Quick {
  const seen = new Set<string>(),
    own = new Map(mine.map((f) => [String(f.id), f]));
  const all = [...recent.map((f) => own.get(String(f.id)) ?? f), ...mine].filter((f) => {
    const k = String(f.id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const sc = (f: Food) => inSlot?.get(String(f.id)) ?? 0;
  const t = (f: Food) => used[String(f.id)]?.[2] ?? 0;
  // The newest saved meal or recipe (own foods are kept newest first) leads until it has been logged, so a meal
  // just saved is at the top as the save sheet promises.
  // A dish kept from Explore is no meal they have eaten: until it was logged once, it stands after those.
  const fresh = mine.find((f) => f.recipe && !f.recipe.dish && !used[String(f.id)]);
  const tm = (f: Food) => (f === fresh ? Infinity : f.recipe?.dish && !used[String(f.id)] ? -1 : t(f));
  const meals = all
    .filter((f) => f.recipe)
    .map((f, i) => [f, i] as const)
    .sort((a, b) => (a[0] === fresh ? -1 : b[0] === fresh ? 1 : 0) || sc(b[0]) - sc(a[0]) || tm(b[0]) - tm(a[0]) || a[1] - b[1])
    .slice(0, MEALS)
    .map(([f]) => f);
  const isMeal = new Set(meals.map((f) => String(f.id)));
  const n = (f: Food) => used[String(f.id)]?.[0] ?? 0;
  const most = all
    .filter((f) => !isMeal.has(String(f.id)) && n(f) >= 2)
    .sort((a, b) => sc(b) - sc(a) || n(b) - n(a) || t(b) - t(a))
    .slice(0, MOST);
  const top = new Set(most.map((f) => String(f.id)));
  return { meals, most, rest: all.filter((f) => !top.has(String(f.id)) && !isMeal.has(String(f.id))) };
}

/**
 * The quick list, worked out once and then kept. Logging a food changes how often it was used, which would
 * re-sort "Most used" and move rows under the finger; the log sheet takes the list when it opens and keeps
 * that order until it is opened again.
 */
export function frozenQuickList() {
  let kept: Quick | null = null;
  return {
    get: (recent: Food[], mine: Food[], used: Used, inSlot?: Map<string, number>) => (kept ??= quickList(recent, mine, used, inSlot)),
    reset: () => {
      kept = null;
    },
  };
}
