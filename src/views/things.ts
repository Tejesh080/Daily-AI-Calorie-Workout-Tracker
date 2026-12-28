import { tw, twAttr } from '../motion';
import type { Group } from '../muscles';
import type { Slot } from '../state';
import { clamp } from '../util';

// The step counter and the weighing scale (owner, 27 December 2026, with a picture: "Make the step counter look like this so it looks a bit more
// interesting and instead of just a shoe it looks like step counter ... And change the weighing machine too. It doesn't look like weighing machine").
// The shoe and the scale are pictures of our own models (scripts/objects_3d.py); the ring and the number on the display are drawn here, from what
// was walked and weighed. All of it is silent for a screen reader: the words beside it say the same.

const PICS: Record<string, string> = import.meta.glob('../objects/{shoe,scale,breakfast,lunch,snacks,dinner}.webp', { eager: true, query: '?url', import: 'default' });

// ---------- the muscles of the week ----------
const MUSCLES: Record<string, string> = import.meta.glob('../objects/muscle-*.webp', { eager: true, query: '?url', import: 'default' });
/** How many pictures lie side by side in the strip of a muscle (FRAMES in scripts/muscles_3d/groups.py). The last one is what stays. */
export const MUSCLE_FRAMES = 16;
/**
 * A muscle on its part of the body (owner, 28 December 2026: "Just create a 3d component for each of the muscle trained clearly with subtle animation").
 * In a studio of its own, dark in both modes. It stands still on its last picture; tenseMuscles() in src/effects.ts plays the strip once. The name beside it says the same.
 */
export const muscleThing = (g: Group) => `<i class="mthing" aria-hidden="true"><img src="${MUSCLES[`../objects/muscle-${g.toLowerCase()}.webp`]}" alt="" draggable="false"></i>`;

// ---------- the four meals ----------
const MEAL_PIC: Record<Slot, string> = { b: 'breakfast', l: 'lunch', s: 'snacks', d: 'dinner' };
/**
 * What stands beside a meal that has no food yet, or none with a picture: a cup of chai, a thali, two samosas, a handi (owner, 27 December 2026: "custom
 * developed 3D icons for breakfast, lunch, snacks and dinner because they look plain"). The name says what it is, so it is not read out.
 */
export const mealMark = (s: Slot) => `<span class="mmk"><img src="${PICS[`../objects/${MEAL_PIC[s]}.webp`]}" alt="" draggable="false"></span>`;

// ---------- the liquid of a meter ----------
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
/** A small round meter in the finish of the step counter: a dark channel that fills with `c`, and a number in its middle. */
export const dial = (id: string, part: number, c: string, inside: string) =>
  `<span class="dial" style="--c:${c}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="well" cx="100" cy="100" r="${R}"/>${liquid(id, (100 - clamp(part, 0, 1) * 100).toFixed(2), 100, { x: 100, r: R })}<circle class="redge" cx="100" cy="100" r="${R + WIDE / 2}"/><circle class="redge" cx="100" cy="100" r="${R - WIDE / 2}"/></svg>${inside}</span>`;

/** The ring round a muscle: the same channel and the same liquid, narrower, so that the picture in it has room. tenseMuscles() lets it run in. */
export const thinRing = (part: number) =>
  `<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="well" cx="100" cy="100" r="92"/>${liquid('', (100 - clamp(part, 0, 1) * 100).toFixed(2), 100, { x: 100, r: 92, k: 0.45 })}<circle class="redge" cx="100" cy="100" r="99"/><circle class="redge" cx="100" cy="100" r="85"/></svg>`;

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
/** A number as the display of a scale shows it, in the middle of its place. The size is that of the model: the display is 5.3 wide and 2.15 high. */
export function digits(text: string): string {
  let x = 0,
    out = '';
  for (const c of text) {
    if (c === '.') {
      out += `<path d="M${(x - 0.13).toFixed(2)} 1.6h.02"/>`;
      x += 0.24;
    } else if (BARS[c]) {
      out += `<path transform="translate(${x.toFixed(2)} 0)" d="${[...BARS[c]].map((b) => LINE[b]).join('')}"/>`;
      x += 1.3;
    }
  }
  return `<g transform="translate(${(-(x - 0.4) / 2).toFixed(2)} -.8)">${out}</g>`;
}
/** Where the display lies in the picture, and the size of the picture. scripts/objects_3d.py --pack prints both. */
const DISPLAY = 'matrix(27.65, -5.16, 6.72, 21.07, 135.73, 49.24)';
const SIZE = '320 260';
/** A digital scale with the person's weight on its display. */
export const scaleOf = (kg: number) =>
  `<span class="th-scale" aria-hidden="true"><img src="${PICS['../objects/scale.webp']}" alt="" draggable="false"><svg viewBox="0 0 ${SIZE}"><g class="lcd" transform="${DISPLAY}">${digits(kg.toFixed(1))}</g></svg></span>`;
