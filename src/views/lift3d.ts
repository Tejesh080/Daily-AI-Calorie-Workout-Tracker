import { drawn, S } from '../app';
import type { Barbell } from '../barbell3d';
import { reduced } from '../motion';
import { plates } from '../plates';

// The loaded barbell on the Train tab and in a workout (src/barbell3d.ts): the plates to put on for a weight, to look at
// from any side. There is one canvas in the app, and it goes into the box (`data-bar`) of whatever screen has one. The
// weight and the plates stand beside it in words, so a phone that cannot draw it lacks nothing.

/** Whether this phone draws it: not with 2 GB of memory or less, where the picture would push something else out. */
export const can3d = (nav: { deviceMemory?: number } = typeof navigator === 'undefined' ? {} : (navigator as { deviceMemory?: number }), gl = typeof WebGLRenderingContext === 'function') => gl && (nav.deviceMemory ?? 4) > 2 && !failed;
let failed = false;

const sideOf = (kg: number) => (plates(kg)?.side ?? []).join(',');
/** The box the barbell stands in, for a weight; nothing where it cannot be drawn. `k` names what it is for. */
export const barBox = (k: string, kg: number) => (can3d() ? `<div class="bar3" data-bar="${sideOf(kg)}" data-for="${encodeURIComponent(k)}" aria-hidden="true"></div>` : '');

/** The part that draws it, loaded when a screen first has a barbell. */
export const loadBarbell = { from: () => import('../barbell3d') };
let bar: Barbell | null = null;
let shown = '';
/** The colour it stands on, as the light that comes back from below: the box says it (`outline-color` in src/styles.css). */
function tint(): [number, number, number] {
  const box = bar?.el.parentElement,
    c = box ? getComputedStyle(box).outlineColor.match(/[\d.]+/g) : null;
  return (c ? c.slice(0, 3) : [120, 120, 120]).map((x) => Math.pow(+x / 255, 2.2)) as [number, number, number];
}

export async function placeBarbell() {
  if (typeof document === 'undefined' || !document.querySelector?.('#view [data-bar]')) return void (shown = '');
  if (!bar) {
    try {
      bar = (await loadBarbell.from()).makeBarbell(reduced, tint);
    } catch {
      return; // no network for this part of the website: the words are there, and the next screen tries again
    }
    if (!bar) {
      failed = true;
      document.querySelectorAll('[data-bar]').forEach((x) => x.remove());
      return;
    }
  }
  const box = document.querySelector<HTMLElement>('#view [data-bar]');
  if (!box) return;
  const side = box.dataset.bar ?? '',
    now = `${S.active ?? ''}|${box.dataset.for}|${side}`;
  if (bar.el.parentElement !== box) box.append(bar.el);
  // The plates slide on when a barbell comes into sight and when its weight changes, not whenever the screen is drawn.
  bar.load(side ? side.split(',').map(Number) : [], shown !== now);
  shown = now;
  bar.redraw();
}
/** The weight was typed over: the plates that change slide off and on. */
export function loadFor(k: string, kg: number) {
  const box = document.querySelector<HTMLElement>('#view [data-bar]');
  if (!box || box.dataset.for !== encodeURIComponent(k) || box.dataset.bar === sideOf(kg)) return;
  box.dataset.bar = sideOf(kg);
  void placeBarbell();
}
drawn.push(() => void placeBarbell());
if (typeof window !== 'undefined') window.addEventListener?.('resize', () => bar?.redraw());
