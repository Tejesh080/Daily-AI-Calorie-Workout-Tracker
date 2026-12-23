import { sheet, sheetClosers } from '../app';
import { CROSS_MS, MAX_MS, reduced } from '../motion';

// The moment the day goes over its calorie target. Today's calorie card counts down to nothing left, then everything on
// it turns red: the number runs up again, the ring's ticks turn one after the other, and a light comes up behind it
// (`.hero.cross` in src/styles.css). It plays once, before the person's eyes: not behind a sheet, not while the card is
// scrolled away, and never for a day that was over already when the app was opened.

/** What the card shows: the number that is left, what was eaten, and where the ring's two arcs end. */
interface Shown { left: string; eaten: string; eatenArc: string; leftArc: string }

/** Today's card as it was while the day was within its target, until the change has been seen. */
let before: (Shown & { d: string }) | null = null;
/** When the change began to play, or null while it waits to be seen. */
let from: number | null = null;
let closedAt = -Infinity;
let watch: IntersectionObserver | undefined;
/** A closing sheet has slid off the card after this. */
const SHEET_MS = 200;

/** For today's card as it is drawn: how it was before it went over, while that change is still to be shown. */
export function crossing(d: string, over: boolean, now: Shown): (Shown & { cls: string; style: string }) | null {
  if (!over) {
    before = { ...now, d };
    from = null;
    return null;
  }
  const at = from === null ? 0 : performance.now() - from;
  if (before?.d !== d || at >= CROSS_MS || reduced()) before = null;
  if (!before) return null;
  return { ...before, cls: from === null ? ' cross' : ' cross go', style: `--t:${-Math.round(at)}ms;--e0:${before.eatenArc};--l0:${before.leftArc}` };
}

/** The day whose protein was still short of its target when its card was drawn, until the light has gone over the card. */
let short: string | null = null;

/**
 * The class for today's card once its protein has reached the target: the edge of the card catches the light, once, when
 * it can be seen. Not for a day that had it when it was first looked at, and not while the day is over its calories:
 * going over has a moment of its own.
 */
export function reached(d: string, hit: boolean, over: boolean): string {
  if (!hit) short = d;
  else if (short !== d || over || reduced()) short = null;
  return hit && short ? ' glint' : '';
}

/** Runs `play` as soon as the card can be seen: no sheet still sliding off it, and half of it in view. */
function whenSeen(card: HTMLElement, play: () => void) {
  const seen = () => {
    const wait = closedAt + SHEET_MS - performance.now();
    if (wait > 0) setTimeout(play, wait);
    else play();
  };
  if (typeof IntersectionObserver !== 'function') return seen();
  watch = new IntersectionObserver((all) => {
    if (!all.some((x) => x.isIntersecting)) return;
    watch?.disconnect();
    seen();
  }, { threshold: 0.5 }); // prettier-ignore
  watch.observe(card);
}

/** Plays what waits to be seen on today's card. Called whenever Today was drawn and a sheet closed. */
export function playCrossing() {
  watch?.disconnect();
  if (sheet) return;
  const card = document.querySelector<HTMLElement>('.hero.cross');
  if (card) {
    if (from !== null) return;
    return whenSeen(card, () => {
      if (from !== null || sheet || !card.isConnected) return;
      const at = (from = performance.now());
      card.classList.add('go');
      setTimeout(() => from === at && done(), CROSS_MS + 50);
    });
  }
  const lit = document.querySelector<HTMLElement>('.hero.glint');
  if (!lit) return;
  whenSeen(lit, () => {
    if (!short || sheet || !lit.isConnected) return;
    short = null; // seen: a card drawn from now on has no light
    lit.classList.add('go');
    setTimeout(() => lit.classList.remove('glint', 'go'), MAX_MS + 50);
  });
}

/** Leaves the red card as any later drawing of it would be. */
function done() {
  before = null;
  from = null;
  const card = document.querySelector<HTMLElement>('.hero.cross');
  card?.querySelectorAll('.hwas,.s').forEach((x) => x.remove());
  card?.classList.remove('cross', 'go');
}

sheetClosers.push(() => {
  closedAt = performance.now();
  playCrossing();
});
