import { reduced, tw, twAttr } from '../motion';
import { picName } from './dishpic';
import SCALE from '../welcome/scale.webp?url';
import { clamp } from '../util';

// What only the welcome is drawn with (src/views/welcome.ts). It has the look of 31 December 2026, and every other screen the one before (owner,
// 2 January 2027: "only the welcome screen and onboarding page looks good"), so nothing in here is for another screen, and nothing of theirs is changed for it.

// ---------- the food: cut out, so that it stands on any wall ----------
const FOOD = import.meta.glob<string>('../welcome/food/*.webp', { eager: true, query: '?url', import: 'default' });
/** The small picture with this file name. */
export const smallUrl = (name: string): string => FOOD[`../welcome/food/${name}.webp`] ?? '';
/** The picture of a dish by its name, if there is one. `large`: for the four ways to eat. */
export const platePic = (title: string, large = false): string => smallUrl(picName(title) + (large ? '-large' : ''));

// ---------- numbers ----------
/** How wide each sign of a number is in the typeface of the big figures (src/fonts/text.woff2 at width 112), in ems. */
const WIDE: Record<string, number> = { '0': 0.693, '1': 0.415, '2': 0.603, '3': 0.633, '4': 0.678, '5': 0.642, '6': 0.667, '7': 0.599, '8': 0.644, '9': 0.667, ',': 0.225, '.': 0.218 };
/** How much closer than drawn the signs of a big number stand, in ems (letter-spacing). */
const TIGHT = 0.04;
/**
 * How wide a number is in the big figures of the app, in ems, letter-spacing included. The calorie card and the welcome make
 * their number as large as this lets it be beside what stands next to it.
 */
export const numEms = (n: string) => +([...n].reduce((w, c) => w + (WIDE[c] ?? 0.7) - TIGHT, 0) + 0.04).toFixed(2);

// ---------- what moves ----------
/**
 * What is being waited for (the AI reading a meal, a photo opening, Google signing someone in): the words, and a glass tube whose liquid runs from one end
 * to the other and back until it is there. Nothing round it moves or lights up (owner, 31 December 2026, on a spectrum of colours: “is cringe”).
 */
export const waiting = (words: string, small = false) => `<div class="wait${small ? ' sm' : ''}"><span class="tube" aria-hidden="true"><i class="eat"></i></span><p>${words}</p></div>`;
/** The dish of the meal that was chosen is put down: it comes from a little above. */
export const putDown = (el: Element | null | undefined) =>
  void (el && !reduced() && typeof el.animate === 'function' && el.animate([{ opacity: 0, transform: 'translateY(-54px) scale(1.05)' }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' }));

// ---------- a meter ----------
/**
 * A glass tube with a liquid in it, which stands for a part of something (owner, 31 December 2026, on the look with these tubes: "this looks good").
 * `kind` is the liquid: eat, protein, carbs, fat, water. Past the whole all of it is red (`over`), and `mark` is the part of it where the target was.
 * `was`: the part that was in it before what this is about, which is darker. `more`: what else is in it for a moment. The words beside it say the same, so it is silent for a screen reader.
 */
export function tube(id: string, part: number, kind: string, { thick = false, over = false, mark = 0, was = 0, more = '' } = {}): string {
  const p = clamp(part || 0, 0, 1);
  return `<span class="tube${thick ? ' thick' : ''}" aria-hidden="true">${more}<i class="${over ? 'over' : kind}${p ? '' : ' none'}" ${twAttr(id)} style="${tw(id, 'width', `${(p * 100).toFixed(1)}%`, '0%')}"></i>${was > 0 ? `<b style="width:calc((100% - 2 * var(--in)) * ${was.toFixed(3)})"></b>` : ''}${mark > 0 && mark < 1 ? `<u style="left:${(mark * 100).toFixed(1)}%"></u>` : ''}</span>`;
}

// ---------- the scale ----------
/** Which of the seven bars of a digit are lit: top, the two on the right, bottom, the two on the left, middle. */
const BARS: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const LINE: Record<string, string> = { a: 'M.1 0H.8', b: 'M.9.1V.7', c: 'M.9.9V1.5', d: 'M.1 1.6H.8', e: 'M0 .9V1.5', f: 'M0 .1V.7', g: 'M.1.8H.8' };
/** How wide a number is on the display, in the same units as LINE. */
const wideOf = (text: string) => [...text].reduce((x, c) => x + (c === '.' ? 0.22 : BARS[c] ? 1.32 : 0), -0.42);
/** A number as the display of a scale shows it, with the bars that are not lit as a shade behind it (`.off`). */
function digits(text: string): string {
  let x = 0,
    out = '';
  for (const c of text) {
    if (c === '.') {
      out += `<path class="dot" d="M${(x - 0.14).toFixed(2)} 1.6h.02"/>`;
      x += 0.22;
    } else if (BARS[c]) {
      const at = `transform="translate(${x.toFixed(2)} 0)"`,
        off = Object.keys(LINE).filter((b) => !BARS[c].includes(b));
      if (off.length) out += `<path class="off" ${at} d="${off.map((b) => LINE[b]).join('')}"/>`;
      out += `<path ${at} d="${[...BARS[c]].map((b) => LINE[b]).join('')}"/>`;
      x += 1.32;
    }
  }
  return out;
}
/** “kg”, drawn: letters would grow with the phone’s text size and run out of the display. */
const KG =
  'M1.1 59V46.6H3.6V53.7L4.4 52.8L7.2 49.9H10.3L6.6 53.5L10.4 59H7.4L5.4 56L4.9 55.1L3.6 56.4V59ZM15.4 62Q14.2 62 13.3 61.7Q12.4 61.3 11.9 60.7Q11.4 60.1 11.3 59.2H13.7Q13.8 59.5 14 59.8Q14.3 60 14.6 60.1Q15 60.3 15.5 60.3Q16.3 60.3 16.7 60.1Q17.2 59.8 17.4 59.4Q17.6 59 17.6 58.4V57H17.5Q17.2 57.7 16.5 58.1Q15.7 58.6 14.8 58.6Q13.9 58.6 13.2 58.3Q12.6 58 12.1 57.4Q11.6 56.8 11.4 56Q11.1 55.2 11.1 54.2Q11.1 52.8 11.6 51.8Q12 50.8 12.8 50.3Q13.7 49.7 14.8 49.7Q15.7 49.7 16.5 50.1Q17.2 50.6 17.5 51.3H17.7L17.7 49.9H20.1V57.9Q20.1 59.4 19.6 60.3Q19 61.2 17.9 61.6Q16.9 62 15.4 62ZM15.7 56.6Q16.3 56.6 16.7 56.3Q17.2 56 17.4 55.6Q17.6 55.1 17.6 54.5V53.8Q17.6 53.1 17.4 52.7Q17.2 52.2 16.7 52Q16.3 51.7 15.7 51.7Q15 51.7 14.6 52Q14.1 52.3 13.9 52.9Q13.6 53.4 13.6 54.2Q13.6 54.9 13.8 55.4Q14.1 56 14.5 56.3Q15 56.6 15.7 56.6Z';
/** What the display of the scale shows: the weight and its unit. A sheet draws it again while the number is typed or turned. */
export function lcdOf(kg: number): string {
  const text = kg.toFixed(1),
    half = (wideOf(text) * 27) / 2;
  return `<g transform="translate(${(100 - half).toFixed(1)} 14) skewX(-4) scale(27 28.5)">${digits(text)}</g><path class="kg" transform="translate(${(106 + half).toFixed(1)} 0)" d="${KG}"/>`;
}
/** A digital scale, seen from above, with the person's weight on its display. The display is 228 by 75 of the svg; the stylesheet lays it on the picture. */
export function scaleOf(kg: number): string {
  return `<span class="th-scale" aria-hidden="true"><img src="${SCALE}" width="396" height="330" alt="" draggable="false"><svg class="lcd" viewBox="0 0 228 75">${lcdOf(kg)}</svg></span>`;
}
