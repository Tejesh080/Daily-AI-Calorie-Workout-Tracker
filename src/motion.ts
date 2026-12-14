// Screens are re-rendered from template strings, so an element is new on every render and a CSS transition
// would never run. tw() renders a value at the one it showed last time; settle() then moves it to the new value
// on the next frame, so rings fill and digits roll between values instead of jumping.

const last = new Map<string, string>();
const pending = new Map<string, { prop: string; to: string }>();

/**
 * Inline style for a tweened property. `id` names the value across renders, `from` is the starting value the
 * first time it is shown (for example an empty ring).
 */
export function tw(id: string, prop: string, to: string, from = to): string {
  const start = last.get(id) ?? from;
  if (start !== to) pending.set(id, { prop, to });
  else last.set(id, to);
  return `${prop}:${start}`;
}
/** The attribute that lets settle() find the element again. */
export const twAttr = (id: string) => `data-tw="${id}"`;

/** Moves every tweened element to its new value. Call after the HTML is in the page. */
export function settle(root: ParentNode = document) {
  if (!pending.size) return;
  const jobs = [...pending];
  pending.clear();
  const run = () => {
    for (const [id, j] of jobs) {
      const el = root.querySelector<HTMLElement | SVGElement>(`[data-tw="${id}"]`);
      el?.style.setProperty(j.prop, j.to);
      last.set(id, j.to);
    }
  };
  // Two frames: the first lets the browser paint the start value, the second starts the transition.
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(run));
  else run();
}

/** Forget remembered values (tests, or after the user changes their targets). */
export const resetTweens = () => {
  last.clear();
  pending.clear();
};

/** The rolling digit columns for a formatted number such as "1,385". */
export function rollDigits(id: string, text: string) {
  const chars = [...text];
  return chars
    .map((ch, i) => {
      if (ch < '0' || ch > '9') return `<span class="dsep">${ch}</span>`;
      // Key each column by its place from the right so 999 to 1,000 rolls each place, not a shifted one.
      const key = `${id}-${chars.length - i}`;
      return `<span class="dcol" data-d="${ch}"><span class="dstack" ${twAttr(key)} style="${tw(key, 'transform', `translateY(${-Number(ch) * 10}%)`, 'translateY(0%)')}">${'0123456789'
        .split('')
        .map((d) => `<span>${d}</span>`)
        .join('')}</span></span>`;
    })
    .join('');
}

/** The longest any transition or animation may run, delays included. Motion must never make a tap wait. */
export const MAX_MS = 300;

/** True when the phone asks for less motion (Android: Remove animations). */
export const reduced = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** For scrollIntoView: jump instead of gliding when motion is reduced. */
export const scrollBehavior = (): ScrollBehavior => (reduced() ? 'auto' : 'smooth');

/**
 * A one-off highlight on an element that was just changed (a ticked set, a food just added). The screen is
 * re-rendered from strings, so the class goes on after render and comes off when the animation ends, ready to
 * play again next time. CSS does the rest, and reduced motion turns it off there.
 */
export function flash(el: Element | null | undefined) {
  if (!el) return;
  el.classList.remove('just');
  void (el as HTMLElement).offsetWidth; // restart the animation if it is already playing
  el.classList.add('just');
  el.addEventListener('animationend', () => el.classList.remove('just'), { once: true });
}

/** flash() whatever matches, once the render that is about to happen has put it in the page. */
export function flashLater(find: () => (Element | null | undefined)[]) {
  if (typeof document === 'undefined' || reduced()) return;
  const run = () => find().forEach(flash);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else run();
}

/**
 * A repeating job that exists only while it has something to do: it runs one interval while `has()` is true, the app
 * is in front and motion is not reduced, and clears it otherwise. Call sync() after anything that may have changed that.
 */
export function makeLoop(
  ms: number,
  o: { has: () => boolean; tick: () => void; hidden?: () => boolean; reduced?: () => boolean },
) {
  let id: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    if (id !== undefined) clearInterval(id);
    id = undefined;
  };
  const want = () => !(o.reduced ?? reduced)() && !(o.hidden?.() ?? false) && o.has();
  const sync = () => {
    if (!want()) return stop();
    id ??= setInterval(() => {
      if (!want()) return stop();
      o.tick();
    }, ms);
  };
  return { sync, stop };
}

/**
 * The class that plays a screen's entry animation. It belongs to the one render that follows a tab change: a later
 * render inside the animation window takes it off first, so the rise never replays. It also comes off by itself
 * within MAX_MS.
 */
export function makeEntry(el: { classList: { add(c: string): void; remove(c: string): void } }, cls = 'enter') {
  let fresh = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    start() {
      el.classList.add(cls);
      fresh = true;
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove(cls), MAX_MS);
    },
    /** Call just before a screen is drawn. */
    rendered() {
      if (fresh) fresh = false;
      else el.classList.remove(cls);
    },
  };
}
