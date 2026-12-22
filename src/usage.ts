import { defaultGrams, type Food } from './foods';
import type { DayLog, Slot } from './state';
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
  const fresh = mine.find((f) => f.recipe && !used[String(f.id)]);
  const tm = (f: Food) => (f === fresh ? Infinity : t(f));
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
