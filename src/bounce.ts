// A finger that bounces, or taps twice out of habit, sends two clicks. When the first one draws the screen again or
// closes the sheet, the second lands on whatever has come under the finger, which nobody aimed at: it logged a second
// food, or opened Settings from behind the sheet. That second click is dropped.

/** Two clicks closer together than this, on the same spot, are one tap that bounced. */
const BOUNCE_MS = 400;
/** How far apart, in pixels, two clicks of the same finger can land. */
const NEAR_PX = 24;

interface Tap {
  el: HTMLElement;
  what: string;
  at: number;
  x: number;
  y: number;
}
let last: Tap | null = null;

/** What a control does, whichever element draws it: the same + is a new element after every redraw. */
const whatIs = (el: HTMLElement) => (el.dataset.act ? `${el.dataset.act}|${el.dataset.f ?? el.dataset.k ?? ''}` : `${el.tagName}|${el.getAttribute('href') ?? el.id}`);

/** Something else now lies over the spot of the last tap, as the Add button does when it comes up over the foods with the first one taken. */
function covered({ el, x, y }: Tap) {
  const top = typeof document === 'undefined' ? null : document.elementFromPoint?.(x, y);
  return !!top && !el.contains(top);
}

/**
 * True for a click nobody aimed: right after another on the same spot, on a different control, with the first one gone
 * (drawn again, on a sheet that is closing, or under something that came over it). The same control tapped fast, such as + Glass, always counts, so a
 * button drawn again under the finger must keep its data-k, or name its food in data-f.
 */
export function bounced(e: MouseEvent): boolean {
  const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-act],a,button,label,input,select,textarea,summary');
  // A key press, a screen reader or a script has no finger that could bounce: its click counts no taps.
  if (!el || !e.detail) return false;
  const now: Tap = { el, what: whatIs(el), at: e.timeStamp, x: e.clientX, y: e.clientY };
  const gone = !!last && (!last.el.isConnected || !!last.el.closest('.out') || covered(last));
  if (last && gone && last.what !== now.what && now.at - last.at < BOUNCE_MS && Math.hypot(now.x - last.x, now.y - last.y) < NEAR_PX) return true;
  last = now;
  return false;
}
