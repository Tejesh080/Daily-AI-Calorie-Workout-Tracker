import { haptic } from '../native';
import { rollDigits, settle } from '../motion';
import { plusSvg, esc, fmt } from '../util';

// The first screen shows what the app does before it asks for anything (31 December 2026): dal, roti and chai on the page, what they come to,
// and a tap on one has one more of it. The numbers are those of the food list (tests/welcometable.test.ts reads them from there).

export type Food3 = 'dal' | 'roti' | 'chai';
/** kcal of one, by public/foods.json: a curry bowl of khatti dal (363 g), a chapati (36 g), a cup of chai with milk and sugar (150 ml). */
export const TABLE: { k: Food3; kcal: number; one: string; more: string }[] = [
  { k: 'dal', kcal: 126, one: 'bowl of dal', more: 'bowls of dal' },
  { k: 'roti', kcal: 73, one: 'roti', more: 'rotis' },
  { k: 'chai', kcal: 55, one: 'cup of chai', more: 'cups of chai' },
];
/** As many of one food as anybody taps for. The next tap goes back to one. */
export const MOST = 4;
const eats: Record<Food3, number> = { dal: 1, roti: 1, chai: 1 };
export const tableStart = () => void Object.assign(eats, { dal: 1, roti: 1, chai: 1 });
export const tableSum = () => TABLE.reduce((a, f) => a + f.kcal * eats[f.k], 0);

const PICS: Record<string, string> = import.meta.glob('../welcome/*.webp', { eager: true, query: '?url', import: 'default' });
const pic = (k: Food3) => PICS[`../welcome/${k}.webp`] ?? '';

const again = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5V8h3.6"/></svg>';
const inside = (f: (typeof TABLE)[number]) => {
  const n = eats[f.k];
  return `<span><b>${n} ${n > 1 ? f.more : f.one}</b><small>${fmt(n * f.kcal)}&nbsp;kcal</small></span>${n < MOST ? `${plusSvg}<span class="sr">Have one more</span>` : `${again}<span class="sr">Back to one</span>`}`;
};
/** The sum as rolling figures. */
export const sumDigits = (kcal: number) => rollDigits('wsum', fmt(kcal));

/** The food for the eye, then the sum, then one button for each food. The pictures take a tap too, and are not read out. */
export const tableHtml = () => `<div class="wtable"><div class="wstage" aria-hidden="true">${(['roti', 'chai', 'dal'] as const).map((k) => `<img class="wd ${k}" src="${esc(pic(k))}" alt="" draggable="false" decoding="async" data-act="onemore" data-k="${k}">`).join('')}</div>
  <div class="wtot"><p class="hnum num" aria-hidden="true"><span class="big" id="wsum">${sumDigits(tableSum())}</span><small>kcal in this meal</small></p><p class="sr" id="wsumsr" role="status">${fmt(tableSum())} calories in this meal</p></div>
  <div class="wadds" role="group" aria-label="The food in this meal">${TABLE.map((f) => `<button type="button" class="wadd" data-act="onemore" data-k="${f.k}">${inside(f)}</button>`).join('')}</div></div>`;

/** Puts a sum on show, rolling from the one before. */
export function showSum(kcal: number) {
  const el = document.getElementById('wsum');
  if (!el) return;
  el.innerHTML = sumDigits(kcal);
  settle(el);
}
/** One more of a food. The words change at once; `fly` brings the calories to the sum, and the figures run when they are there. */
export function oneMore(k: string, fly?: (k: Food3, kcal: number, there: () => void) => void) {
  const f = TABLE.find((x) => x.k === k);
  if (!f) return;
  haptic('tap');
  const was = eats[f.k];
  eats[f.k] = was < MOST ? was + 1 : 1;
  const b = document.querySelector(`.wadd[data-k="${f.k}"]`);
  if (b) b.innerHTML = inside(f);
  const said = document.getElementById('wsumsr');
  if (said) said.textContent = `${fmt(tableSum())} calories in this meal`;
  const show = () => showSum(tableSum());
  if (fly && was < MOST) fly(f.k, f.kcal, show);
  else show();
}
