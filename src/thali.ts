import { logFav } from './favs';
import { amountShort, byPiece, forGrams, stepAmount, type Food } from './foods';
import { logFood, totals } from './logic';
import { scale, val, type NVec } from './nutrients';
import type { Entry, Fav, Slot } from './state';
import { grams } from './util';

// What was taken in the log sheet and is not logged yet. It lies on a thali, foods and favourites alike, and goes into the log
// together, with one button (owner, 31 December 2026, on the look that works this way: "Yes this looks good").

/**
 * One thing on the thali: a food with its amount, or a favourite and how many times it is had. `one` is the helping: what the first tap laid
 * down, or what was set on the food's amount screen.
 */
export type Laid = { k: string; f: Food; g: number; one: number; fav?: undefined } | { k: string; fav: Fav; n: number; f?: undefined };

export const keyOf = (x: Pick<Food, 'id'> | Pick<Fav, 'id' | 'es'>) => `${'es' in x ? 'v' : 'f'}:${x.id}`;
export const laidAs = (on: readonly Laid[], x: Pick<Food, 'id'> | Pick<Fav, 'id' | 'es'>) => on.find((l) => l.k === keyOf(x));

const hundredth = (g: number) => Math.round(g * 100) / 100;

/** Takes a food (`g` of it the first time) or a favourite. What lies there already gets one piece more, or one more helping where it has no pieces. */
export function take(on: Laid[], x: Food | Fav, g = 0): Laid {
  const was = laidAs(on, x);
  if (!was) on.push('es' in x ? { k: keyOf(x), fav: x, n: 1 } : { k: keyOf(x), f: x, g, one: g });
  else if (was.fav) was.n++;
  else was.g = byPiece(was.f, was.one) ? stepAmount(was.f, was.g, 1) : hundredth(was.g + was.one);
  return was ?? on[on.length - 1];
}
/** One piece or helping less. The last one takes it off the thali, and then this is true. */
export function less(on: Laid[], k: string): boolean {
  const l = on.find((x) => x.k === k);
  if (!l) return false;
  if (l.fav) {
    if (l.n > 1) return l.n--, false;
  } else if (byPiece(l.f, l.one)) {
    const to = stepAmount(l.f, l.g, -1);
    if (to < l.g) return (l.g = to), false;
  } else if (l.g >= l.one * 1.5) return (l.g = hundredth(l.g - l.one)), false;
  return off(on, k);
}
export function off(on: Laid[], k: string): boolean {
  const i = on.findIndex((x) => x.k === k);
  if (i >= 0) on.splice(i, 1);
  return i >= 0;
}
/** Sets how much of a food lies there, as its amount screen does. */
export function lay(on: Laid[], f: Food, g: number) {
  const was = laidAs(on, f);
  if (was?.f) Object.assign(was, { f, g, one: g });
  else on.push({ k: keyOf(f), f, g, one: g });
}

export const vecOf = (l: Laid): NVec => (l.fav ? scale(totals(l.fav.es as Entry[]), l.n) : forGrams(l.f, l.g));
/** Whole calories of each, so that what the button says is what the rows under it add up to. */
export const kcalOf = (on: readonly Laid[]) => on.reduce((a, l) => a + Math.round(val(vecOf(l), 'kcal')), 0);

/**
 * How much of it that is, in words: "2 chapatis", "80 g". Nothing for a favourite that is had once. A food taken by helpings that are
 * no pieces stays in grams also where the total happens to be pieces: "200 g", then "2" for its two plates, then "400 g" looked like less.
 */
export const amountOn = (l: Laid) => (l.fav ? (l.n > 1 ? `${l.n} times` : '') : byPiece(l.f, l.one) ? amountShort(l.f, l.g) : grams(l.g));
/** The number on a food that was taken: its pieces, or its grams where it is not counted in pieces. */
export function numberOn(l: Laid): string {
  const said = l.fav ? String(l.n) : amountOn(l);
  return !l.fav && said === grams(l.g) ? said : (/^[\d.,½¼¾]+/.exec(said)?.[0] ?? '1');
}

/** Puts all of it into the log, in the order it was taken. */
export function logAll(on: readonly Laid[], date: string, slot: Slot): Entry[] {
  return on.flatMap((l) => (l.fav ? Array.from({ length: l.n }, () => logFav(l.fav, date, slot)).flat() : [logFood(date, slot, l.f, l.g)]));
}
