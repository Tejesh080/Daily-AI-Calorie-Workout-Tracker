import { entryName } from './foods';
import { joinNames, listNames, shortName } from './names';
import { val } from './nutrients';
import { DISH_NAME, type Dish, type Entry, type Slot } from './state';
import { cut, uid } from './util';

// A meal of several foods that was read together (a photo or a description, src/views/ai.ts) is one line in the lists
// with one name, "Mixed kebab with rice", and opens to its foods. Every food stays an entry of its own, so totals,
// editing, vitamins, sync and Undo know nothing of it: the foods only share `Entry.dish`.

/** One line of a meal: a food by itself, or the foods of a dish. */
export interface MealLine {
  es: Entry[];
  dish: Dish | null;
}

/** Until then the app logged the foods of a meal without a name for the whole (the update of 23 December 2026). */
const UNNAMED_UNTIL = Date.UTC(2027, 0, 1);
/** Foods read together were logged within milliseconds of each other; by hand it takes a tap for each. */
const TOGETHER_MS = 1000;
/** Foods read together before meals had names: at least three in one go, one of them the AI's own. */
const wereRead = (es: Entry[]) => es.length > 2 && es.some((e) => String(e.fid).startsWith('ai-'));

/** A title for a meal without one, from what is in it: all of two or three foods, or the two biggest of more. */
export function titleFrom(foods: readonly { name: string; kcal: number }[]): string {
  const names = [...foods].sort((a, b) => b.kcal - a.kcal).map((f) => f.name);
  return listNames(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names);
}
export const madeName = (es: readonly Entry[]) => titleFrom(es.map((e) => ({ name: entryName(e), kcal: val(e.v, 'kcal') })));

/** A day's foods put together by meal, in the order the meals were eaten. `t` is when the meal began. */
export function byMeal(es: readonly Entry[]): { slot: Slot; t: number; es: Entry[] }[] {
  const out: { slot: Slot; t: number; es: Entry[] }[] = [];
  for (const e of [...es].sort((a, b) => a.t - b.t)) {
    const m = out.find((x) => x.slot === e.slot);
    if (m) m.es.push(e);
    else out.push({ slot: e.slot, t: e.t, es: [e] });
  }
  return out;
}

/** The foods of one meal of one day as the lines to show, each where its first food stands. */
export function mealLines(es: readonly Entry[]): MealLine[] {
  const out: MealLine[] = [],
    dishes = new Map<string, MealLine>();
  for (const e of es) {
    const mine = e.dish && dishes.get(e.dish.id);
    if (mine) {
      mine.es.push(e);
      continue;
    }
    const line: MealLine = { es: [e], dish: e.dish ?? null };
    if (e.dish) dishes.set(e.dish.id, line);
    out.push(line);
  }
  // The last food left of a meal is just that food.
  for (const l of out) if (l.es.length < 2) l.dish = null;
  // Meals from before the foods said that they belong together.
  for (let i = 0; i < out.length; i++) {
    const from = out[i].es[0];
    const loose = (l: MealLine) => l.es.length === 1 && !l.es[0].dish && !l.es[0].plan && l.es[0].fid != null && l.es[0].t < UNNAMED_UNTIL && Math.abs(l.es[0].t - from.t) < TOGETHER_MS;
    let n = 0;
    while (i + n < out.length && loose(out[i + n])) n++;
    const run = out.slice(i, i + n).map((l) => l.es[0]);
    if (wereRead(run)) out.splice(i, n, { es: run, dish: { id: `old-${from.id}`, n: madeName(run) } });
  }
  return out;
}

/** Whether a dish has only the title made for it here. */
export const isMade = (d: Dish) => d.id.startsWith('old-');

/** What a whole meal is called in one line: the name of a dish and what was eaten with it, or its foods. */
export function mealName(es: readonly Entry[]): string {
  const lines = mealLines(es);
  return lines.some((l) => l.dish && isMade(l.dish)) ? madeName(es) : joinNames(lines.map((l) => l.dish?.n ?? shortName(entryName(l.es[0]))));
}

/** Gives the foods of one line a name: a new one to a dish that has one, a dish of its own to a meal from before. */
export function nameDish(es: readonly Entry[], name: string): boolean {
  const n = cut(name.trim(), DISH_NAME);
  if (!n) return false;
  const id = es.find((e) => e.dish)?.dish?.id ?? uid();
  for (const e of es) e.dish = { id, n };
  return true;
}

/** For copying foods: gives each dish a new id, the same one for all of its foods, so a copy is a meal of its own. */
export function freshDishes() {
  const ids = new Map<string, string>();
  return (d: Dish | undefined): Dish | undefined => {
    if (!d) return undefined;
    if (!ids.has(d.id)) ids.set(d.id, uid());
    return { id: ids.get(d.id)!, n: d.n };
  };
}
