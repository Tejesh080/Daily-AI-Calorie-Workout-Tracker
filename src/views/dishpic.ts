import type { MenuDish } from '../menu';
import { esc } from '../util';
import { dishRing } from './emblems';

// The picture of a dish. The owner makes them; the app only shows them. A file in src/dishes/ named after the main dish
// ("paneer-tikka.webp" for every Paneer tikka, whatever comes with it) shows wherever that dish stands, with nothing else
// to change. A dish without a file has no picture and no gap. The names and sizes are in docs/DISH_IMAGES.md.

const FILES: Record<string, string> = import.meta.glob('../dishes/*.{webp,jpg,jpeg,png}', { eager: true, query: '?url', import: 'default' });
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
export function picOf(d: Pick<MenuDish, 'title'>, cls: string, files = FILES): string {
  const url = picUrl(d.title, files);
  return url ? `<img class="dpic ${cls}" src="${esc(url)}" alt="" loading="lazy" decoding="async">` : '';
}
/** The picture of a dish, or until there is one the ring of what it is made of, in the same place. */
export const faceOf = (d: Pick<MenuDish, 'title' | 'meal'>, cls: string): string => picOf(d, cls) || dishRing(d);
