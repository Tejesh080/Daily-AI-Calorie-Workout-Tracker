import { tw, twAttr } from '../motion';
import type { Slot } from '../state';
import { clamp, plusSvg } from '../util';

// The step counter and the weighing scale (owner, 27 December 2026, with a picture: "Make the step counter look like this so it looks a bit more
// interesting and instead of just a shoe it looks like step counter ... And change the weighing machine too. It doesn't look like weighing machine").
// The shoe, the scale and the plate are pictures of our own models (scripts/objects_3d.py); the ring and the number on the display are drawn here, from
// what was walked and weighed. All of it is silent for a screen reader: the words beside it say the same.

const PICS: Record<string, string> = import.meta.glob('../objects/{shoe,scale,plate,breakfast,lunch,snacks,dinner,glass-dark-half}.webp', { eager: true, query: '?url', import: 'default' });

// ---------- the four meals ----------
const MEAL_PIC: Record<Slot, string> = { b: 'breakfast', l: 'lunch', s: 'snacks', d: 'dinner' };
/**
 * What stands beside a meal that has no food yet, or none with a picture: a cup of chai, a thali, two samosas, a handi (owner, 27 December 2026: "custom
 * developed 3D icons for breakfast, lunch, snacks and dinner because they look plain"). The name says what it is, so it is not read out.
 */
export const mealMark = (s: Slot) => `<span class="mmk"><img src="${PICS[`../objects/${MEAL_PIC[s]}.webp`]}" alt="" draggable="false"></span>`;

/** An empty steel plate, by itself. */
export const platePic = `<img class="th-plate" src="${PICS['../objects/plate.webp']}" alt="" draggable="false">`;
/** An empty steel plate with a + on it: a meal that has no food yet. */
export const emptyPlate = `<img class="mempty" src="${PICS['../objects/plate.webp']}" alt="" draggable="false">${plusSvg}`;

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

// ---------- the liquid of a round meter ----------
/**
 * What fills a round meter: the colour, a shade along its inner side and two lines of light along its outer one, which move together. `off` is how much
 * of the circle `c` is still empty; without an `id` it stands where it is.
 * `at.k` is how wide the channel is against that of a dial.
 */
export function liquid(id: string, off: string, c: number, at: { x: number; r: number; k?: number }, cls = '') {
  const one = (part: string, r: number) => {
    const key = id + part;
    // Each line has a radius of its own, so all go by the part of the circle and not by its length.
    return `<circle class="lq ${part}${cls && part === 'lqb' ? ` ${cls}` : ''}" cx="${at.x}" cy="${at.x}" r="${+(at.r * (1 + (r - 1) * (at.k ?? 1))).toFixed(2)}" pathLength="${c}" stroke-dasharray="${c} ${c}" ${id && twAttr(key)} style="${id ? tw(key, 'stroke-dashoffset', off, String(c)) : `stroke-dashoffset:${off}`}"/>`;
  };
  return Number(off) >= c ? '' : one('lqb', 1) + one('lqs', 0.915) + one('lqg', 1.045) + one('lql', 1.085);
}
/** A small round meter in the finish of the step counter: a dark channel that fills with `c`, and a number in its middle. `of`: in as many parts as there are things to do. */
export function dial(id: string, part: number, c: string, inside: string, of = 0) {
  const cuts = of > 1 ? `<g class="rcut">${Array.from({ length: of }, (_, i) => `<path transform="rotate(${((i * 360) / of).toFixed(1)} 100 100)" d="M100 ${100 - R - WIDE / 2 - 2}v${WIDE + 4}"/>`).join('')}</g>` : '';
  return `<span class="dial${cuts && ' cut'}" style="--c:${c}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="well" cx="100" cy="100" r="${R}"/>${liquid(id, (100 - clamp(part, 0, 1) * 100).toFixed(2), 100, { x: 100, r: R })}<circle class="redge" cx="100" cy="100" r="${R + WIDE / 2}"/><circle class="redge" cx="100" cy="100" r="${R - WIDE / 2}"/>${cuts}</svg>${inside}</span>`;
}

/** One sole print for this many steps, so that a day's goal is at most twelve of them. */
export const printEvery = (goal: number) => [500, 1000, 2000, 2500, 5000, 10000].find((n) => goal / n <= 12) ?? Math.ceil(goal / 12);

const R = 80, WIDE = 27; // prettier-ignore
/** A sole on its way along the ring, left and right in turn. */
function print(turn: number, i: number) {
  const side = i % 2 ? 1 : -1;
  return `<g transform="rotate(${turn.toFixed(1)} 100 100) translate(100 ${100 - R + side * 4.5}) rotate(90) scale(${side * 1.5} 1.5)"><path d="M-3.2-1.2C-4-6-2.6-9.6.2-9.6S4-6.4 3.1-1.6Z"/><path d="M-2.4 1.6H2.4C3 5.4 1.9 7.6 0 7.6S-3 5.4-2.4 1.6Z"/></g>`;
}

/**
 * The step counter: a ring that closes at the goal, with a runner's shoe in it. `id` names it for the movement from where it was. The big one, in the
 * steps sheet, has the prints of the steps walked in it.
 */
export function stepRing(id: string, part: number, big?: { count: number; goal: number }): string {
  const p = clamp(part, 0, 1);
  let prints = '';
  if (big) {
    const each = printEvery(big.goal),
      n = Math.floor(Math.min(big.count, big.goal) / each);
    for (let i = 0; i < n; i++) prints += print(((i + 0.5) * each * 360) / big.goal, i);
  }
  const marks = Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 100 100)" d="M100 ${100 - R - WIDE / 2}v${WIDE}"/>`).join('');
  return `<span class="ring${big ? ' big' : ''}${p >= 1 ? ' done' : ''}" aria-hidden="true"><svg viewBox="0 0 200 200"><circle class="well" cx="100" cy="100" r="${R}"/><g class="rmark">${marks}</g>${liquid(id, (100 - p * 100).toFixed(2), 100, { x: 100, r: R })}<circle class="redge" cx="100" cy="100" r="${R + WIDE / 2}"/><circle class="redge" cx="100" cy="100" r="${R - WIDE / 2}"/><g class="rprint">${prints}</g></svg><img class="th-shoe" src="${PICS['../objects/shoe.webp']}" alt="" draggable="false"></span>`;
}

// ---------- the scale ----------
/** Which of the seven bars of a digit are lit: top, the two on the right, bottom, the two on the left, middle. */
const BARS: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const LINE: Record<string, string> = { a: 'M.1 0H.8', b: 'M.9.1V.7', c: 'M.9.9V1.5', d: 'M.1 1.6H.8', e: 'M0 .9V1.5', f: 'M0 .1V.7', g: 'M.1.8H.8' };
/** How wide a number is on the display, in the same units as LINE. */
const wideOf = (text: string) => [...text].reduce((x, c) => x + (c === '.' ? 0.22 : BARS[c] ? 1.32 : 0), -0.42);
/** A number as the display of a scale shows it, with the bars that are not lit as a shade behind it (`.off`). */
export function digits(text: string): string {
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
  return `<span class="th-scale" aria-hidden="true"><img src="${PICS['../objects/scale.webp']}" alt="" draggable="false"><svg class="lcd" viewBox="0 0 228 75">${lcdOf(kg)}</svg></span>`;
}
/** A glass of water as a picture, where nothing is poured into it (the one on Today is drawn by src/tumbler.ts). */
export const waterPic = `<img class="th-glass" src="${PICS['../objects/glass-dark-half.webp']}" alt="" draggable="false">`;
/** The shoe that stands for the steps of a day. */
export const shoe = `<img class="th-shoe" src="${PICS['../objects/shoe.webp']}" alt="" draggable="false">`;
