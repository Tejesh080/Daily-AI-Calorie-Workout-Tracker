import { reduced, rollDigits, tw, twAttr } from '../motion';
import { clamp, esc, fmt } from '../util';
import { numEms } from './todaybits';

// The glass of the day, on the check screen of a meal: what was eaten fills it, up to a line that is the day's target.
// While the AI reads, it stands as high as the day did before; with the answer it is poured up to where the meal takes it.

/** How far over the line the liquid goes at most, as a part of the way up to it: the number above stays clear of it. */
export const BRIM = 0.16;
/** How full the glass is: 1 is the line of the target. A day that is over stands clearly above it, at its highest from a quarter over. */
export function level(eaten: number, target: number): number {
  if (!(target > 0) || !(eaten > 0)) return 0;
  const r = eaten / target;
  return r <= 1 ? r : 1 + BRIM * clamp((r - 1) * 4, 0.4, 1);
}
/** The place of the liquid for a level. Its layer is as high as the line, so moved down by all of itself the glass is empty. */
export const standsAt = (x: number) => `translateY(${(100 - x * 100).toFixed(1)}%)`;

/** `over` past the target, when the liquid is red, and `high` once it is so near the line that the word on the line needs a ground of its own. */
export const marks = (eaten: number, target: number) => (eaten > target ? ' over high' : level(eaten, target) > 0.86 ? ' high' : '');

/** A number whose digits roll to their next value, said once to a screen reader. */
const rolled = (id: string, n: string) => `<span aria-hidden="true">${rollDigits(id, n)}</span><span class="sr">${n}</span>`;

/** What stands in the glass: the calories of the meal, and what is left of the day once it is in. */
export function pourTop(kcal: number, left: number, when: string): string {
  const n = fmt(kcal);
  return `<p class="hnum"><span class="big" style="--w:${numEms(n)}">${rolled('aik', n)}</span><small> kcal</small></p><p class="pleft"><b>${rolled('ail', fmt(Math.abs(left)))}</b><small>${left < 0 ? 'over' : 'left'} ${when}</small></p>`;
}

/** The glass. `from` is how much had been eaten before, where the liquid starts from the first time it is drawn; with `wait` its surface drifts. */
export function pourHtml(o: { eaten: number; target: number; from?: number; image?: string; label: string; top: string; wait?: boolean }): string {
  return `<section class="pour${marks(o.eaten, o.target)}${o.image ? ' pic' : ''}${o.wait ? ' wait' : ''}" id="aisum" aria-label="${esc(o.label)}">${o.image ? `<img class="ppic" src="${o.image}" alt="Your meal photo">` : ''}
  <span class="plv" aria-hidden="true" ${twAttr('pour')} style="${tw('pour', 'transform', standsAt(level(o.eaten, o.target)), standsAt(level(o.from ?? o.eaten, o.target)))}"><i class="pup"></i><i class="pwb"></i><i class="pbd"></i><i class="pwf"></i><i class="pln"></i></span>
  <div class="ptop" id="aitop">${o.top}</div><p class="pmk"><span>Target ${fmt(o.target)}</span></p></section>`;
}

/** Sets the liquid swaying, once, as it does when something is poured in. */
export function slosh() {
  const el = typeof document === 'undefined' || reduced() ? null : document.getElementById('aisum');
  if (!el) return;
  el.classList.remove('go');
  void el.offsetWidth; // starts again when it is still swaying
  el.classList.add('go');
}
