import { S } from './app';
import { dayLog, logTime } from './logic';
import { letGo } from './photos';
import { DISH_NAME, type Entry, type Fav, type Slot } from './state';
import { mealKey, noteUse } from './usage';
import { cut, uid } from './util';

// Favourites: foods and meals the person keeps to log again with one tap (owner, 26 December 2026: "add their favorite item
// into favorites and go to favorites and log from there"). A favourite is a copy of what was logged, with its amounts, so
// it stays as it is when the log it came from is changed or gone.

/** No list to look through any more after this many. */
export const MOST_FAVS = 100;

const copyFood = ({ id: _id, slot: _slot, t: _t, dish: _dish, ...e }: Entry): Fav['es'][number] => ({
  ...e,
  v: [...e.v],
  ...(e.x && { x: [...e.x] }),
  ...(e.est && { est: { from: e.est.from, k: [...e.est.k] } }),
  ...(e.items && { items: e.items.map(([id, g]): [number | string, number] => [id, g]) }),
});

export const favs = (): Fav[] => S.favs ?? [];
/** The favourite these foods are: the same foods, whatever their amounts. */
export const favOf = (es: readonly Entry[]) => favs().find((f) => mealKey(f.es) === mealKey(es));

/** Makes the foods of one line of a meal a favourite, or none any more. True when they are one now, null when there is no room. */
export function toggleFav(es: readonly Entry[], name: string): boolean | null {
  const old = favOf(es);
  if (old) return removeFav(old.id), false;
  if (favs().length >= MOST_FAVS) return null;
  S.favs = [{ id: uid(), name: cut(name.trim(), DISH_NAME) || 'Meal', t: Date.now(), es: es.map(copyFood) }, ...favs()];
  return true;
}
/** Takes a favourite out. Gives back how to put it where it was. */
export function removeFav(id: string): () => void {
  const at = favs().findIndex((f) => f.id === id),
    gone = favs()[at];
  if (!gone) return () => {};
  // An empty list, not none: another window that adds one meanwhile keeps it (src/merge.ts).
  S.favs = favs().filter((f) => f.id !== id);
  for (const pic of new Set(gone.es.map((e) => e.pic))) if (pic) letGo(pic);
  return () => {
    if (!favs().some((f) => f.id === id)) S.favs = [...favs().slice(0, at), gone, ...favs().slice(at)];
  };
}
/** Logs a favourite, several foods as one meal under its name. Given whole, it is logged even when it was taken out of the favourites meanwhile. */
export function logFav(what: string | Fav, date: string, slot: Slot): Entry[] {
  const f = favs().find((x) => x.id === (typeof what === 'string' ? what : what.id)) ?? (typeof what === 'string' ? undefined : what);
  if (!f) return [];
  const t = logTime(date, slot),
    dish = f.es.length > 1 ? { id: uid(), n: f.name } : undefined;
  const es = f.es.map((e, i): Entry => ({ ...copyFood(e as Entry), id: uid(), slot, t: t + i, ...(dish && { dish: { ...dish } }) }));
  const day = dayLog(date).e;
  day.push(...es);
  day.sort((a, b) => a.t - b.t);
  for (const e of es) if (e.fid != null && e.g) noteUse(S.used, e.fid, e.g);
  f.t = Date.now();
  return es;
}
/** The favourites, the one logged last first. */
export const favList = () => [...favs()].sort((a, b) => b.t - a.t);
