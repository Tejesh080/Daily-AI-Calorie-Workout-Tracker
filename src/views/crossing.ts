import { sheet, sheetClosers } from '../app';
import { CROSS_MS, reduced } from '../motion';

// The moment the day goes over its calorie target. Today's calorie card counts down to nothing left, then everything on
// it turns red: the number runs up again and the red pours out of the ring over the whole band of colour behind it
// (`.hero.cross` and `.band b` in src/styles.css). It plays once, before the person's eyes: not behind a sheet, not while the card is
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

/** Whether the band of this day keeps its colour a moment longer: the change to red is still to be shown (crossing() above). */
export const waitsToCross = (d: string) => before?.d === d && from === null && !reduced();
/** The red pours when the old number has gone. */
const POUR_MS = 320;

/** Plays the change as soon as the card can be seen. Called whenever Today was drawn and a sheet closed. */
export function playCrossing() {
  const card = document.querySelector<HTMLElement>('.hero.cross');
  watch?.disconnect();
  if (!card || from !== null || sheet) return;
  const go = () => {
    if (from !== null || sheet || !card.isConnected) return;
    const at = (from = performance.now());
    card.classList.add('go');
    setTimeout(() => from === at && (document.body.dataset.day = 'over'), POUR_MS);
    setTimeout(() => from === at && done(), CROSS_MS + 50);
  };
  const seen = () => {
    const wait = closedAt + SHEET_MS - performance.now();
    if (wait > 0) setTimeout(go, wait);
    else go();
  };
  if (typeof IntersectionObserver !== 'function') return seen();
  watch = new IntersectionObserver((all) => {
    if (!all.some((x) => x.isIntersecting)) return;
    watch?.disconnect();
    seen();
  }, { threshold: 0.5 }); // prettier-ignore
  watch.observe(card);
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
