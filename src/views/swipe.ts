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
// On the coloured buttons: a plus with the turn of "again" round it, a star with soft points, a bin with its lid off. `.f` is a filled part.
const more = I('<path d="M19.6 9.2A8.2 8.2 0 1 0 20.2 12"/><path d="M20.3 4.6v4.7h-4.7"/><path d="M12 8.6v6.8M8.6 12h6.8"/>'),
  star = I('<path d="M11.1 4.3a1 1 0 0 1 1.8 0l1.9 3.9 4.3.6a1 1 0 0 1 .6 1.7l-3.1 3 .7 4.3a1 1 0 0 1-1.5 1.1L12 16.9l-3.8 2a1 1 0 0 1-1.5-1.1l.7-4.3-3.1-3a1 1 0 0 1 .6-1.7l4.3-.6Z"/>'),
  bin = I('<path class="f" d="M6.2 9.4h11.6l-.8 9.2a2.2 2.2 0 0 1-2.2 2H9.2A2.2 2.2 0 0 1 7 18.6Z"/><path d="m4.8 7.2 14.2-2.5M10 6.2l-.25-1.45a1 1 0 0 1 .8-1.15l1.95-.35a1 1 0 0 1 1.15.8l.25 1.45"/>');

const button = (a: string, k: string, icon: string, word: string, cls = '') => `<button class="swb${cls}" data-act="${a}" data-k="${esc(k)}" tabindex="-1">${icon}<span>${word}</span></button>`;
/** The buttons behind the right edge of a row. They are made when it is pulled: a food log has a hundred rows and more. */
export function swipeButtons(k: string): string {
  if (k.startsWith('fav:')) return button('favdrop', k.slice(4), bin, 'Remove', ' del');
  const es = findLine(k)?.line.es;
  return es ? button('swagain', k, more, 'Log again', ' again') + button('swfav', k, star, 'Favourite', favOf(es) ? ' fav on' : ' fav') + button('swdel', k, bin, 'Delete', ' del') : '';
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

// ---------- the one line that says it ----------
/** On this phone, not of the person: "done", or the days the line was shown on. */
const TIP = 'cutto90.swipe',
  TIP_DAYS = 3;
/**
 * Under the food of the first open meal: that a row can be pulled, which nothing else shows (27 December 2026). It goes for good
 * once a row was pulled open, and after three days in any case. Not read out: every one of the three is a button in the row's sheet.
 */
export function swipeTip(): string {
  try {
    const was = localStorage.getItem(TIP) ?? '',
      days = was.split(' ').filter(Boolean),
      t = today();
    if (was === 'done' || (!days.includes(t) && days.length >= TIP_DAYS)) return '';
    if (!days.includes(t)) localStorage.setItem(TIP, [...days, t].join(' '));
    return '<p class="swtip" aria-hidden="true">Swipe a food to the left to log it again, make it a favourite or delete it.</p>';
  } catch {
    return '';
  }
}
/** A row was pulled open. The line stays until the screen is drawn again, so nothing jumps under the finger. */
export function swiped() {
  try {
    localStorage.setItem(TIP, 'done');
  } catch {
    /* then it is said again */
  }
}

// ---------- the finger ----------
// The food stays where it is, so it is always seen what the buttons are for. They grow out of the right edge with the finger, each a
// part of the room it gives them, and a finger can take them back from anywhere, the buttons too.
/** The row that is pulled open. */
let open: HTMLElement | null = null;
const at = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--dx')) || 0;
/** How wide the buttons of a row are when it is open, with the space before them. */
const wide = new WeakMap<HTMLElement, number>();
function set(el: HTMLElement, x: number) {
  el.style.setProperty('--dx', `${x.toFixed(1)}px`);
  // How far open, 0 to 1: the icons and the words come up with it.
  el.style.setProperty('--p', Math.min(1, -x / (wide.get(el) || 1)).toFixed(3));
}
/** How wide one button is with the space beside it: wider with larger text and on a wider phone, where the words are larger too. */
const buttonWide = () => Math.max(70, Math.min(82, 74 + (innerWidth - 360) * 0.12)) * Math.min(1.2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1));
/** The space between the food and its buttons (.swa in src/styles.css). */
const GAP = 10;
/** How long a row takes to come to rest. */
const REST_MS = 290;
/**
 * Where a spring is `s` seconds after it was let go at `from` with `v` px a second, on its way to `to`. Opening it goes a hair too
 * far and comes back; closing it never does, or the buttons would show once more.
 */
export function spring(from: number, to: number, v: number, s: number): number {
  const w = 31,
    d = from - to;
  if (!to) return Math.min(0, (d + (v + w * d) * s) * Math.exp(-w * s));
  const z = 0.8,
    f = w * Math.sqrt(1 - z * z);
  return to + Math.exp(-z * w * s) * (d * Math.cos(f * s) + ((v + z * w * d) / f) * Math.sin(f * s));
}
/** Lets a row come to rest at `to`, unless a finger takes it again meanwhile. `v`: how fast the finger left it, in px a millisecond. */
function glide(el: HTMLElement, to: number, v = 0, then?: () => void) {
  const from = at(el),
    t0 = performance.now(),
    ms = reduced() ? 0 : REST_MS;
  const step = () => {
    if (el.classList.contains('drag')) return;
    const t = performance.now() - t0;
    set(el, t < ms ? spring(from, to, v * 1000, t / 1000) : to);
    if (t < ms) requestAnimationFrame(step);
    else then?.();
  };
  step();
}
function close(el = open, v = 0) {
  if (el === open) open = null;
  if (!el) return;
  // The buttons go back into the edge, and are taken away behind it.
  glide(el, 0, v, () => {
    if (el === open) return;
    el.classList.remove('on');
    el.querySelector('.swa')?.remove();
  });
}
/**
 * Where a row comes to rest when it is let go at `dx`. A closed one opens once it was pulled a quarter of the way, or flicked. An open
 * one goes back as easily: until 27 December 2026 it had to be pushed two thirds of the way, and a flick to the right did nothing.
 */
export const rests = (dx: number, width: number, speed: number, wasOpen = false) => {
  if (wasOpen) return dx > -width * 0.86 || (dx > -width + 6 && speed > 0.15) ? 0 : -width;
  return dx < -width / 4 || (dx < -12 && speed < -0.15) ? -width : 0;
};
/** How far a row goes with the finger. Past its buttons, and to the right, it gives only a little. */
export const pulls = (to: number, width: number) => (to > 0 ? 0 : to < -width ? -width + (to + width) / 5 : to);
/**
 * Where a row comes to rest when the finger leaves it at `x`: it began at `x0`, `ms` ago, with the row at `from`. It goes by where
 * the finger left, not by the last move that was seen: a phone that is still drawing the first of the pull has had the rest of
 * it come with the lift, and the row fell shut under a finger that had gone 247 px (26 December 2026, 10 of 48 on Android).
 * `v`: how fast it went at the end, which tells a short flick better than its whole way does.
 */
export function leftAt(x: number, x0: number, from: number, width: number, ms: number, v = 0) {
  const all = (x - x0) / Math.max(1, ms);
  return rests(pulls(from + x - x0, width), width, Math.abs(v) > Math.abs(all) ? v : all, from < 0);
}

if (typeof document !== 'undefined') {
  let drag: { el: HTMLElement; x: number; y: number; t: number; from: number; w: number; going: boolean; seen: [t: number, x: number][] } | null = null,
    /** A pull ends in a click on what is under the finger: that one is not a tap. */
    pulled = false;
  document.addEventListener('pointerdown', (e) => {
    pulled = false;
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('.swp');
    if (open && el !== open) close();
    if (!el || (e.pointerType === 'mouse' && e.button)) return;
    drag = { el, x: e.clientX, y: e.clientY, t: Date.now(), from: el === open ? at(el) : 0, w: 0, going: false, seen: [[e.timeStamp, e.clientX]] };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { el } = drag,
      dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.going) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null);
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      // To the right there is nothing on a row that is closed.
      if (dx > 0 && !drag.from) return void (drag = null);
      if (!el.querySelector('.swa')) {
        const all = swipeButtons(el.dataset.sw ?? '');
        if (!all) return void (drag = null);
        el.insertAdjacentHTML('beforeend', `<div class="swa" aria-hidden="true">${all}</div>`);
      }
      drag.going = true;
      // Without the 8 px that told a pull from a tap, or the row would jump by them. Only by them: of a quick flick the first move that is
      // seen can be most of the way.
      drag.x += Math.sign(dx) * 8;
      drag.w = el.querySelectorAll('.swb').length * buttonWide() + GAP;
      wide.set(el, drag.w);
      el.classList.add('on', 'drag');
      el.setPointerCapture?.(e.pointerId);
    }
    drag.seen = [...drag.seen.slice(-4), [e.timeStamp, e.clientX]];
    set(el, pulls(drag.from + e.clientX - drag.x, drag.w));
  });
  const end = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d?.going) return;
    pulled = true;
    setTimeout(() => (pulled = false), 60);
    d.el.classList.remove('drag');
    // How fast it was going at the end: from the last moves, and nothing when the finger stood still.
    const [t0, x0] = d.seen[0] ?? [0, 0],
      last = d.seen[d.seen.length - 1]?.[0] ?? 0,
      v = e.timeStamp - t0 > 8 && e.timeStamp - last < 60 ? (e.clientX - x0) / (e.timeStamp - t0) : 0,
      x = e.type === 'pointercancel' ? d.from : leftAt(e.clientX, d.x, d.from, d.w, Date.now() - d.t, v);
    if (!x) return close(d.el, v);
    open = d.el;
    swiped();
    glide(d.el, x, Math.max(-2, Math.min(2, v)));
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as HTMLElement;
      if (!pulled && t.closest?.('.swa')) return;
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
