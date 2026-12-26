import { foodPic } from '../foodpic';
import { entryName } from '../foods';
import { type MenuDish, dishOf, splitName } from '../menu';
import { photoBtn } from '../photos';
import type { Entry, Fav } from '../state';
import { esc } from '../util';
import { dishRing } from './emblems';

// The picture of a dish. The owner makes them; the app only shows them. A file in src/dishes/ named after the main dish
// ("paneer-tikka.webp" for every Paneer tikka, whatever comes with it) shows wherever that dish stands, with nothing else
// to change. A dish without a file has no picture and no gap. The names and sizes are in docs/DISH_IMAGES.md.
// Rows take the small copy of it in src/foodpics/, where the everyday foods are too (src/foodpic.ts): a list of 48 dishes
// with the large ones is too much for a cheap phone. scripts/food_pics.py makes both from one full-size picture.

const FILES: Record<string, string> = import.meta.glob('../dishes/*.{webp,jpg,jpeg,png}', { eager: true, query: '?url', import: 'default' });
const SMALL: Record<string, string> = import.meta.glob('../foodpics/*.webp', { eager: true, query: '?url', import: 'default' });
const smallOf = new Map(Object.entries(SMALL).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, ''), url]));
/** What stands in a tall glass fills the picture from top to bottom, so it is cut less than a bowl may be. */
const TALL = /\b(shake|smoothie|lassi)\b/i;
/** The file name a dish's picture has: "Moong dal chilla" is "moong-dal-chilla". */
export const picName = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const nameOf = (path: string) => path.split('/').pop()!.replace(/\.\w+$/, '');
/** The address of a dish's picture, if there is one. */
export const picUrl = (title: string, files = FILES): string | undefined => files[Object.keys(files).find((f) => nameOf(f) === picName(title)) ?? ''];
/** A dish's picture, or nothing. For the eye only: the name beside it says what it is. */
export function picOf(d: Pick<MenuDish, 'title'>, cls: string, files?: Record<string, string>): string {
  const url = (cls === 'psm' || cls === 'pxs') && !files ? smallOf.get(picName(d.title)) : picUrl(d.title, files);
  return url ? `<img class="dpic ${cls}${TALL.test(d.title) ? ' tall' : ''}" src="${esc(url)}" alt="" loading="lazy" decoding="async">` : '';
}
/** The picture of a dish, or until there is one the ring of what it is made of, in the same place. */
export const faceOf = (d: Pick<MenuDish, 'title' | 'meal'>, cls: string): string => picOf(d, cls) || dishRing(d);

/** The small picture that goes with a name, of a food or of a meal (`meal`: named after its foods), or nothing. */
const smallFor = (name: string, meal = false) => smallOf.get(foodPic(name, (x) => smallOf.has(x), meal) ?? '');
/** The same as a picture in a list of dishes, for the person's own meals. */
export const mealPic = (name: string): string => {
  const url = smallFor(name, true);
  return url ? `<img class="dpic psm" src="${esc(url)}" alt="" loading="lazy" decoding="async">` : '';
};
/**
 * What stands at the start of a line of the log: the person's own photo, or else the app's picture of such a food, which is
 * no photo of theirs and opens nothing large: a tap on it is a tap on the row it stands before (actOn() in src/app.ts). It has
 * no action of its own, or whatever looks for a row by its action would find the picture. The row says it all, so it is for the eye only.
 * `dish`: the name of the meal it is a line of. `photo`: what opens the person's photo, where that is not the food itself.
 */
export function linePic(es: readonly (Entry | Fav['es'][number])[], dish?: string, photo?: string): string {
  const one = es[0] as Entry,
    app = dish ? undefined : dishOf(one),
    name = dish ?? entryName(one);
  const url = app ? smallFor(splitName(app)[0]) : smallFor(name, es.length > 1);
  const pic = url ? `<span class="mpic ofrow" aria-hidden="true"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></span>` : '';
  return photoBtn(es, name, photo ?? one.id, pic) || pic;
}
/** The class of rows that have pictures, some or all of them: the names of the others are lined up with theirs. */
export const lined = (rows: string) => (rows.includes('class="mpic') ? ' pics' : '');
