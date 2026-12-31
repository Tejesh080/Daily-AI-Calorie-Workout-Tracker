import { foodPic } from '../foodpic';
import { type Food, entryName } from '../foods';
import { type MenuDish, dishOf, splitName } from '../menu';
import { photoBtn, photoImg } from '../photos';
import type { Entry, Fav } from '../state';
import { shownName } from '../names';
import { esc } from '../util';

// The picture of a dish. The owner makes them; the app only shows them. A file in src/dishes/ named after the main dish
// ("paneer-tikka.webp" for every Paneer tikka, whatever comes with it) shows wherever that dish stands, with nothing else
// to change. A dish without a file has no picture and no gap. The names and sizes are in docs/DISH_IMAGES.md.
// Rows take the small copy of it in src/foodpics/, where the everyday foods are too (src/foodpic.ts): a list of 48 dishes
// with the large ones is too much for a cheap phone. All of them are cut out: the food with its shadow and no ground, so it stands
// on any wall (owner, 31 December 2026). scripts/food_pics.py makes both sizes from one cut-out picture.

const FILES: Record<string, string> = import.meta.glob('../dishes/*.{webp,jpg,jpeg,png}', { eager: true, query: '?url', import: 'default' });
const SMALL: Record<string, string> = import.meta.glob('../foodpics/*.webp', { eager: true, query: '?url', import: 'default' });
const smallOf = new Map(Object.entries(SMALL).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, ''), url]));
/** A covered steel bowl, for a dish or a food there is no picture of. A wrong picture is worse than none. */
export const BOWL = Object.values(import.meta.glob<string>('../objects/katori.webp', { eager: true, query: '?url', import: 'default' }))[0];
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
  const url = (cls === 'psm' || cls === 'pxs' || cls === 'xtile') && !files ? smallOf.get(picName(d.title)) : picUrl(d.title, files);
  return url ? img(url, cls) : '';
}
const img = (url: string, cls: string) => `<img class="dpic ${cls}" src="${esc(url)}" alt="" loading="lazy" decoding="async">`;
/** The picture of a dish, or the covered bowl in its place. */
export const faceOf = (d: Pick<MenuDish, 'title'>, cls: string): string => picOf(d, cls) || img(BOWL, cls);

/** The small picture that goes with a name, of a food or of a meal (`meal`: named after its foods), or nothing. */
const smallFor = (name: string, meal = false) => smallOf.get(foodPic(name, (x) => smallOf.has(x), meal) ?? '');
/** The same for the person's own meals, in a list. */
export const mealPic = (name: string): string => {
  return img(smallFor(name, true) ?? BOWL, 'psm');
};
/** The app's picture of something logged: its address, or nothing. */
export function lineUrl(e: Entry, meal = false): string | undefined {
  const app = dishOf(e);
  return app ? smallFor(splitName(app)[0]) : smallFor(entryName(e), meal);
}
/**
 * What stands at the start of a line of the log: the person's own photo, or else the app's picture of such a food, which is
 * no photo of theirs and opens nothing large: a tap on it is a tap on the row it stands before (actOn() in src/app.ts). It has
 * no action of its own, or whatever looks for a row by its action would find the picture. The row says it all, so it is for the eye only.
 * `dish`: the name of the meal it is a line of. `photo`: what opens the person's photo, where that is not the food itself.
 */
export function linePic(es: readonly (Entry | Fav['es'][number])[], dish?: string, photo?: string): string {
  const one = es[0] as Entry,
    name = dish ?? entryName(one);
  const url = dish ? smallFor(name, es.length > 1) : lineUrl(one, es.length > 1);
  const pic = rowPic(url);
  return photoBtn(es, name, photo ?? one.id, pic) || pic;
}
/** The covered bowl in the place of a picture, in a row of foods. */
export const noPic = `<span class="mpic ofrow" aria-hidden="true"><img src="${esc(BOWL)}" alt="" loading="lazy" decoding="async"></span>`;
/** The dal, roti and chai of the welcome's title. */
export const welcomePics = () => `<div class="wpics" aria-hidden="true">${['khatti-dal', 'roti', 'chai'].map((n) => `<img src="${esc(smallOf.get(n) ?? '')}" alt="" decoding="async">`).join('')}</div>`;
/**
 * What a meal looked like, over its name on Today: the two foods that gave it the most and have a picture, or the one. Nothing where none has one.
 * They are at the top of the first screen, so they are not loaded late: a plate stood empty for a moment each time the screen was drawn.
 */
export function mealFaces(es: readonly Entry[]): string {
  const urls = [...new Set([...es].sort((a, b) => (b.v[0] ?? 0) - (a.v[0] ?? 0)).map((e) => lineUrl(e)))].filter((u): u is string => !!u).slice(0, 2);
  return urls.map((u) => `<img class="mface${urls.length > 1 ? ' two' : ''}" src="${esc(u)}" alt="" draggable="false">`).join('');
}
/** The app's picture of a food that is not logged yet, in the search and in its own sheet: the address, or nothing. */
export function foodUrl(f: Food, own?: { dish?: string; items: readonly unknown[] }): string | undefined {
  return own?.dish ? smallFor(splitName(own.dish)[0]) : smallFor(shownName(f), (own?.items.length ?? 0) > 1);
}
/** The same picture in full size, where there is one: for a food that lies on the thali. */
export const largeOf = (url = ''): string => bigOf.get(smallName.get(url) ?? '') ?? url;
const bigOf = new Map(Object.entries(FILES).map(([path, url]) => [nameOf(path), url])),
  smallName = new Map([...smallOf].map(([name, url]) => [url, name]));
/** What a food or a favourite looks like on its tile and on the thali: the person's own photo, else the app's picture, else nothing. */
export function faceImg(x: Food | Fav, cls: string, own?: { dish?: string; items: readonly unknown[] }): string {
  const fav = 'es' in x ? x : null,
    url = fav ? (fav.es.length > 1 ? smallFor(fav.name, true) : lineUrl(fav.es[0] as Entry)) : foodUrl(x as Food, own);
  const photo = fav && photoImg(fav.es, cls, url);
  return photo || (url ? `<img class="${cls}" src="${esc(url)}" alt="" decoding="async" draggable="false">` : '');
}
/** Before a row of the search. A tap on it is a tap on the row (actOn() in src/app.ts). */
export const rowPic = (url?: string) => (url ? `<span class="mpic ofrow" aria-hidden="true"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></span>` : '');
/** Rows without their pictures. */
export const noPics = (rows: string) => rows.replace(/<span class="mpic ofrow"[^]*?<\/span>/g, '');
/** The top of a sheet about one food: the food, large, and beside it in `id` what its amount comes to, which is drawn again as the amount changes. `own`: the picture is a photo of theirs. */
export const heroHtml = (url: string | undefined, own: boolean, id: string, said: string) =>
  `<div class="fhero">${url ? `<img class="fhp${own ? ' own' : ''}" src="${esc(own ? url : largeOf(url))}" alt="" decoding="async">` : ''}<div id="${id}">${said}</div></div>`;
/**
 * The class of rows that have pictures, some or all of them: the names of the others are lined up with theirs. Not where
 * fewer than half of `all` have one (a search for "aloo"), or an empty column stands before a page of names.
 */
export const lined = (rows: string, all = 0) => (rows.split('class="mpic').length - 1 > all / 2 ? ' pics' : '');
