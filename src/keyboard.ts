// A focused box stays in view above the on-screen keyboard, and the tab bar steps aside while it is up.
// Android may shrink the layout viewport (adjustResize) or only the visual one, so both are handled:
// `--kb` is the part of the screen the keyboard covers that the layout did not already give up, and the
// fixed bars (rest bar, sheets) lift by it. The helpers below are pure so tests can drive them.
import { scrollBehavior } from './motion';

const OPEN_MIN = 150; // px; a smaller shrink is a browser bar, not a keyboard
const MARGIN = 12;

type Span = { top: number; bottom: number };

/** Is the keyboard up? Only while a text box has focus: a split screen, a shorter window or a pinch zoom shrinks the height too. */
export const keyboardOpen = (baseH: number, visibleH: number, fieldFocused: boolean): boolean => fieldFocused && baseH - visibleH >= OPEN_MIN;

/** How far up the keyboard covers fixed elements: zero when the layout viewport already shrank. */
export const keyboardGap = (v: { layoutH: number; vvH: number; vvTop: number }): number => Math.max(0, Math.round(v.layoutH - v.vvH - v.vvTop));

/** How far to scroll (positive is down the page) so `box` sits inside `view`, clear of `reserved` px of bar at the bottom. */
export const scrollNeeded = (box: Span, view: Span, reserved: number): number => {
  const low = view.bottom - reserved - MARGIN;
  const high = view.top + MARGIN;
  if (box.bottom > low) return Math.min(box.bottom - low, box.top - high);
  if (box.top < high) return box.top - high;
  return 0;
};

/**
 * Puts a search box at the top of its sheet, or of the page, once something is typed in it. With the keyboard up a small phone has about
 * half its height left, and what stands above the box (the day, the meal) took all of it: not one whole result showed.
 */
export function boxToTop(box: HTMLElement | null) {
  const b = box?.closest<HTMLElement>('.sheet-b');
  if (box && b) b.scrollTop += box.getBoundingClientRect().top - b.getBoundingClientRect().top - MARGIN;
  // On the page itself (Explore), under the header: the page knows how much room that takes (scroll-padding).
  else box?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
}

const isField = (el: Element | null): el is HTMLElement => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !['checkbox', 'radio', 'button', 'range', 'file'].includes((el as HTMLInputElement).type);

const scroller = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
};

export function initKeyboard(): void {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let baseH = Math.max(innerHeight, vv.height);
  let baseW = innerWidth;
  let open = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let userMoved = 0;

  const reveal = () => {
    const el = document.activeElement;
    if (!open || !isField(el)) return;
    const r = el.getBoundingClientRect();
    const rest = document.querySelector<HTMLElement>('.rest');
    const reserved = rest ? Math.max(0, vv.offsetTop + vv.height - rest.getBoundingClientRect().top) : 0;
    // The button that logs a set is stuck above the keyboard: a box that stands before it in the page is kept clear of it.
    const go = document.querySelector<HTMLElement>('.sgo');
    const stuck = go && el.compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING && getComputedStyle(go).position === 'sticky' ? go.offsetHeight + MARGIN : 0;
    const d = scrollNeeded(r, { top: vv.offsetTop, bottom: vv.offsetTop + vv.height }, Math.max(reserved, stuck));
    if (!d) return;
    const sc = scroller(el);
    const before = sc ? sc.scrollTop : 0;
    if (sc) sc.scrollBy({ top: d, behavior: 'instant' });
    // What the sheet or list could not scroll is left to the page (it may be at its end already).
    const left = sc ? d - (sc.scrollTop - before) : d;
    if (Math.abs(left) >= 1) window.scrollBy({ top: left, behavior: sc ? 'instant' : scrollBehavior() });
  };

  const update = () => {
    if (innerWidth !== baseW) {
      baseW = innerWidth; // rotated: measure afresh
      baseH = Math.max(innerHeight, vv.height);
    }
    baseH = Math.max(baseH, innerHeight, vv.height);
    const now = keyboardOpen(baseH, vv.height, isField(document.activeElement));
    const gap = now ? keyboardGap({ layoutH: innerHeight, vvH: vv.height, vvTop: vv.offsetTop }) : 0;
    root.style.setProperty('--kb', `${gap}px`);
    const was = open;
    open = now;
    document.body.classList.toggle('kbd', now);
    if (now && !was) reveal();
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(update, 60);
  };
  vv.addEventListener('resize', later);
  vv.addEventListener('scroll', later);
  window.addEventListener('resize', later);
  // The person's own scrolling wins: no reveal for a moment after a touch or wheel.
  const moved = () => (userMoved = Date.now());
  addEventListener('touchmove', moved, { passive: true });
  addEventListener('wheel', moved, { passive: true });
  document.addEventListener('focusout', later);
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target as Element)) return;
    // The keyboard takes a moment to come up; check again once it has moved the viewport.
    for (const ms of [80, 320, 700]) setTimeout(() => {
      if (Date.now() - userMoved < 400) return;
      update();
      reveal();
    }, ms);
  });
}
