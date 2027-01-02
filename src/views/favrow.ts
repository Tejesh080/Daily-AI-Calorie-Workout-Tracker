import { totals } from '../logic';
import { val } from '../nutrients';
import type { Entry, Fav } from '../state';
import { esc, fmt, grams, sum } from '../util';
import { linePic } from './dishpic';
import { swipeFav } from './swipe';

/**
 * A favourite in a list: its photo or picture, its name, what it gives, and at the end what `end` draws. `n`: how often it was
 * logged from here. `under`: the calories stand under the name, as in the other lists of Saved, where two buttons follow.
 */
export function favRow(f: Fav, act: string, end: (n: number) => string, n = 0, under = false): string {
  const v = totals(f.es as Entry[]),
    g = sum(f.es, (e) => e.g ?? 0),
    k = esc(f.id),
    kcal = fmt(val(v, 'kcal')),
    protein = `${Math.round(val(v, 'protein'))}&nbsp;g${under ? '&nbsp;' : ' '}protein`;
  const about = [f.es.length > 1 ? `${f.es.length}&nbsp;foods` : g ? grams(g) : '', protein].filter(Boolean).join(', ');
  const pic = linePic(f.es, f.name, `fav:${f.id}`);
  const facts = under ? `<small><b>${kcal}&nbsp;kcal</b>, ${protein}</small>` : `<small>${about}</small><span class="num">${kcal}<small>&nbsp;kcal</small></span>`;
  const row = `<button class="ri" data-act="${act}" data-k="${k}"><b><span class="sr">${n ? 'Added, log again' : 'Log'}: </span>${esc(f.name)}</b>${facts}</button>${end(n)}`;
  return swipeFav(f.id, `${pic}${row}`, !!pic);
}
