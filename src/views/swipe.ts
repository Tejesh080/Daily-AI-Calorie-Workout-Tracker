import { S, act, render, renderSheet, save, sheet, toast } from '../app';
import { againFrom, draftOf } from '../entryedit';
import { MOST_FAVS, favOf, removeFav, toggleFav } from '../favs';
import { refuse, undoable } from '../feedback';
import { nameDish } from '../dish';
import { entryName } from '../foods';
import { movedLabel } from '../foodlog';
import { dayNow, findLine, removeEntry } from '../logic';
import { reduced } from '../motion';
import { haptic } from '../native';
import type { Entry } from '../state';
import { esc, today } from '../util';
import { slotNow } from './today';

// A row of the food log is pulled to the left for what is done with it most: log it again, keep it as a favourite, delete it
// (owner, 26 December 2026, with a picture of another app). It is a short way to what the row's own sheet has as buttons, so
// nothing can be done only by swiping: a screen reader and a keyboard find all of it in Edit food and Edit meal.

const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const againSvg = I('<path d="M5 12a7 7 0 1 0 2.3-5.2"/><path d="M4.5 4.5v4h4"/>');
export const starSvg = I('<path d="m12 4 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z"/>');
const binSvg = I('<path d="M5 7h14M9.5 7V5h5v2M7 7l.8 12h8.4L17 7M10.3 10.5v5M13.7 10.5v5"/>');

const button = (a: string, k: string, icon: string, word: string, cls = '') => `<button class="swb${cls}" data-act="${a}" data-k="${esc(k)}" tabindex="-1">${icon}<span>${word}</span></button>`;
/** The buttons behind the right edge of a row. They are made when it is pulled: a food log has a hundred rows and more. */
export function swipeButtons(k: string): string {
  if (k.startsWith('fav:')) return button('favdrop', k.slice(4), binSvg, 'Remove', ' del');
  const es = findLine(k)?.line.es;
  return es ? button('swagain', k, againSvg, 'Log again') + button('swfav', k, starSvg, 'Favourite', favOf(es) ? ' on' : '') + button('swdel', k, binSvg, 'Delete', ' del') : '';
}
/** A row that can be pulled. `pic`: a photo stands before it. */
const swipe = (k: string, row: string, pic: boolean) => `<div class="swp${pic ? ' swpic' : ''}" data-sw="${esc(k)}"><div class="swi${pic ? ' prow' : ''}">${row}</div></div>`;
/** A line of a meal, to be pulled. Its foods are told by the id of the first. */
export const swipeLine = (es: readonly Entry[], row: string, pic = false) => swipe(es[0].id, row, pic);
/** A favourite in a list, to be pulled: it can be taken out. */
export const swipeFav = (id: string, row: string, pic = false) => swipe(`fav:${id}`, row, pic);

const lineName = (es: readonly Entry[], dish?: string) => dish ?? entryName(es[0]);
/** The same as a star in the corner of an edit sheet's card, filled while the food is a favourite. */
/** `star`: only the star is seen, where a picture takes the room; its word is still spoken. */
export const favButton = (es: readonly Entry[], a: string, star = false) => `<button type="button" class="favb" data-act="${a}" aria-pressed="${!!favOf(es)}">${starSvg}<span${star ? ' class="sr"' : ''}>Favourite</span></button>`;
/** Draws the screen and the open sheet again, each where it was scrolled. */
function redraw() {
  render(true);
  if (sheet) renderSheet();
}
/** Keeps the foods as a favourite, or no longer, and says so. */
export function favTap(es: readonly Entry[], name: string) {
  const old = favOf(es),
    is = toggleFav(es, name);
  if (is === null) return refuse(`That’s ${MOST_FAVS} favourites. Remove one first.`);
  haptic('tap');
  save();
  redraw();
  toast(is ? 'Added to favourites' : `Removed ${old!.name} from favourites`);
}

act({
  swagain(k) {
    const hit = findLine(k),
      date = dayNow();
    if (!hit) return redraw();
    const { es, dish } = hit.line,
      // Eaten now: at this time, in the meal of this hour.
      slot = slotNow();
    let n = 0;
    undoable(
      date,
      () => {
        const copies = es.flatMap((e) => againFrom({ ...draftOf(hit.date, e), slot }, date) ?? []);
        if (dish) nameDish(copies, dish.n);
        n = copies.length;
      },
      () => (n ? `Logged again to ${movedLabel(slot, date, hit.date, today())}` : ''),
    );
    haptic('success');
    save();
    redraw();
  },
  swfav(k) {
    const hit = findLine(k);
    if (hit) favTap(hit.line.es, lineName(hit.line.es, hit.line.dish?.n));
  },
  /** One tap, unlike the Delete of a sheet: the row had to be pulled first, and Undo brings it back. */
  swdel(k) {
    const hit = findLine(k);
    if (!hit) return redraw();
    const { es, dish } = hit.line;
    haptic('press');
    undoable(hit.date, () => es.forEach((e) => removeEntry(e.id)), `Deleted ${lineName(es, dish?.n)}`);
    save();
    redraw();
  },
  favdrop(k) {
    const name = S.favs?.find((f) => f.id === k)?.name;
    if (!name) return;
    const back = removeFav(k);
    haptic('tap');
    save();
    redraw();
    toast(`Removed ${name} from favourites`, {
      undo() {
        back();
        save();
        redraw();
      },
    });
  },
});

// ---------- the finger ----------
/** The row that is pulled open. */
let open: HTMLElement | null = null;
const at = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--dx')) || 0;
const set = (el: HTMLElement, x: number) => el.style.setProperty('--dx', `${Math.round(x)}px`);
/** The space between a row and its buttons (.swa in src/styles.css). */
const GAP = 10;
/** How long a row takes to come to rest. */
const REST_MS = 200;
/** Lets a row come to rest at `to`, unless a finger takes it again meanwhile. */
function glide(el: HTMLElement, to: number, then?: () => void) {
  const from = at(el),
    t0 = performance.now(),
    ms = reduced() ? 0 : REST_MS;
  const step = () => {
    if (el.classList.contains('drag')) return;
    const p = ms ? Math.min(1, (performance.now() - t0) / ms) : 1;
    set(el, from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
    else then?.();
  };
  step();
}
function close(el = open) {
  if (el === open) open = null;
  if (!el) return;
  // The buttons go out with the row, and are taken away behind it.
  glide(el, 0, () => {
    if (el === open) return;
    el.classList.remove('on');
    el.querySelector('.swa')?.remove();
  });
}
/** Where a pulled row comes to rest: open once it was pulled past a third of its buttons, or flicked. */
export const rests = (dx: number, width: number, speed: number) => (dx < -width / 3 || (dx < -16 && speed < -0.4) ? -width : 0);
/** How far a row goes with the finger. Past its buttons, and to the right, it gives only a little. */
export const pulls = (to: number, width: number) => (to > 0 ? to / 6 : to < -width ? -width + (to + width) / 6 : to);
/**
 * Where a row comes to rest when the finger leaves it at `x`: it began at `x0`, `ms` ago, with the row at `from`. It goes by where
 * the finger left, not by the last move that was seen: a phone that is still drawing the first of the pull has had the rest of
 * it come with the lift, and the row fell shut under a finger that had gone 247 px (26 December 2026, 10 of 48 on Android).
 */
export const leftAt = (x: number, x0: number, from: number, width: number, ms: number) => rests(pulls(from + x - x0, width), width, (x - x0) / Math.max(1, ms));

if (typeof document !== 'undefined') {
  let drag: { el: HTMLElement; x: number; y: number; t: number; from: number; w: number; going: boolean } | null = null,
    /** A pull ends in a click on the row under the finger: that one is not a tap. */
    pulled = false;
  document.addEventListener('pointerdown', (e) => {
    pulled = false;
    const t = e.target as HTMLElement,
      el = t.closest?.<HTMLElement>('.swp');
    if (open && el !== open) close();
    if (!el || t.closest('.swa') || (e.pointerType === 'mouse' && e.button)) return;
    drag = { el, x: e.clientX, y: e.clientY, t: Date.now(), from: el === open ? at(el) : 0, w: 0, going: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { el } = drag,
      dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.going) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null);
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      if (!el.querySelector('.swa')) {
        const all = swipeButtons(el.dataset.sw ?? '');
        if (!all) return void (drag = null);
        el.insertAdjacentHTML('beforeend', `<div class="swa" aria-hidden="true">${all}</div>`);
      }
      drag.going = true;
      el.classList.add('on', 'drag');
      drag.w = el.querySelector<HTMLElement>('.swa')!.scrollWidth + GAP;
      el.setPointerCapture?.(e.pointerId);
    }
    set(el, pulls(drag.from + dx, drag.w));
  });
  const end = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d?.going) return;
    pulled = true;
    setTimeout(() => (pulled = false), 60);
    d.el.classList.remove('drag');
    const x = e.type === 'pointercancel' ? d.from : leftAt(e.clientX, d.x, d.from, d.w, Date.now() - d.t);
    if (!x) return close(d.el);
    open = d.el;
    glide(d.el, x);
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as HTMLElement;
      if (t.closest?.('.swa')) return void (pulled = false);
      // A tap on the row that is open closes it, and does nothing else.
      const on = !!open && open.contains(t);
      if (!pulled && !on) return;
      if (!pulled) close();
      pulled = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
}
