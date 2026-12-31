import { totals } from '../logic';
import { val } from '../nutrients';
import type { Entry, Fav } from '../state';
import { esc, fmt } from '../util';
import { linePic, noPic } from './dishpic';
import { swipeFav } from './swipe';

/** What a food or a meal of the person gives, in one line under its name. */
export const facts = (kcal: number, protein: number) => `<b>${fmt(kcal)}&nbsp;kcal</b>, ${Math.round(protein)}&nbsp;g&nbsp;protein`;
/** A favourite in a list: its photo or picture, its name, what it gives, and at the end what `end` draws. The row does `act`, which `label` says. */
export function favRow(f: Fav, act: string, label: string, end: () => string): string {
  const v = totals(f.es as Entry[]);
  return swipeFav(
    f.id,
    `${linePic(f.es, f.name, `fav:${f.id}`) || noPic}<button class="xrow" data-act="${act}" data-k="${esc(f.id)}"><span class="xrt"><span class="xrn"><b><span class="sr">${label}: </span>${esc(f.name)}</b><small class="num">${f.es.length > 1 ? `${f.es.length}&nbsp;foods, ` : ''}${facts(val(v, 'kcal'), val(v, 'protein'))}</small></span></span></button>${end()}`,
    true,
  );
}
