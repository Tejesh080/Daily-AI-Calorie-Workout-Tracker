import { totals } from '../logic';
import { val } from '../nutrients';
import { photoBtn } from '../photos';
import type { Entry, Fav } from '../state';
import { esc, fmt, grams, sum } from '../util';
import { swipeFav } from './swipe';

/** A favourite in a list: its photo, its name, what it gives, and at the end what `end` draws. `n`: how often it was logged from here. */
export function favRow(f: Fav, act: string, end: (n: number) => string, n = 0): string {
  const v = totals(f.es as Entry[]),
    g = sum(f.es, (e) => e.g ?? 0),
    k = esc(f.id);
  const about = [f.es.length > 1 ? `${f.es.length}&nbsp;foods` : g ? grams(g) : '', `${Math.round(val(v, 'protein'))}&nbsp;g protein`].filter(Boolean).join(', ');
  const pic = photoBtn(f.es, f.name, `fav:${f.id}`);
  const row = `<button class="ri" data-act="${act}" data-k="${k}"><b><span class="sr">${n ? 'Added, log again' : 'Log'}: </span>${esc(f.name)}</b><small>${about}</small><span class="num">${fmt(val(v, 'kcal'))}<small>&nbsp;kcal</small></span></button>${end(n)}`;
  return swipeFav(f.id, `${pic}${row}`, !!pic);
}
