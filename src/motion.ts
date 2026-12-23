// Screens are re-rendered from template strings, so an element is new on every render and a CSS transition
// would never run. tw() renders a value at the one it showed last time; settle() then moves it to the new value
// on the next frame, so rings fill and digits roll between values instead of jumping.

const last = new Map<string, string>();
/** The value each id was last drawn for. A move that is not to it any more is dropped, or it would put an old number back. */
const want = new Map<string, string>();
const pending = new Map<string, { prop: string; to: string }>();

/**
 * Inline style for a tweened property. `id` names the value across renders, `from` is the starting value the
 * first time it is shown (for example an empty ring).
 */
export function tw(id: string, prop: string, to: string, from = to): string {
  const start = last.get(id) ?? from;
  want.set(id, to);
  if (start !== to) pending.set(id, { prop, to });
  else last.set(id, to);
  return `${prop}:${start}`;
}
/** Says where a tweened value stands when something else than settle() has moved it, so the next draw starts from there. */
export function keepAt(id: string, to: string) {
  last.set(id, to);
  want.set(id, to);
}
/** Forgets where some tweened values stood, so the next time they start from their beginning: a new meal counts up from 0. */
export function forget(...ids: string[]) {
  for (const m of [last, want, pending]) for (const id of [...m.keys()]) if (ids.some((x) => id === x || id.startsWith(`${x}-`))) m.delete(id);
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
      if (want.get(id) !== j.to) continue; // drawn again since, for another value
      const el = root.querySelector<HTMLElement | SVGElement>(`[data-tw="${id}"]`);
      if (!el) continue; // never shown: the next render starts from the value last on screen
      el.style.setProperty(j.prop, j.to);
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
  want.clear();
  pending.clear();
};

const DIGITS = [...'0123456789'].map((d) => `<span>${d}</span>`).join('');
/** One digit as a window on a column of 0 to 9. `at` is what moves the column to its digit. */
const digit = (ch: string, at: string) => (ch < '0' || ch > '9' ? `<span class="dsep">${ch}</span>` : `<span class="dcol" data-d="${ch}"><span class="dstack" ${at}>${DIGITS}</span></span>`);
const rowOf = (ch: string) => `translateY(${-Number(ch) * 10}%)`;

/** The rolling digit columns for a formatted number such as "1,385". */
export function rollDigits(id: string, text: string) {
  const chars = [...text];
  // Key each column by its place from the right so 999 to 1,000 rolls each place, not a shifted one.
  const key = (i: number) => `${id}-${chars.length - i}`;
  return chars.map((ch, i) => digit(ch, ch < '0' || ch > '9' ? '' : `${twAttr(key(i))} style="${tw(key(i), 'transform', rowOf(ch), 'translateY(0%)')}"`)).join('');
}
/** The same columns standing still, for a number that is about to go. */
export const stillDigits = (text: string) => [...text].map((ch) => digit(ch, `style="transform:${rowOf(ch)}"`)).join('');

/** The longest any transition or animation may run, delays included. Motion must never make a tap wait. */
export const MAX_MS = 300;
/**
 * The one longer moment, asked for by the owner on 23 December 2026: the day goes over its calorie target and the
 * calorie card turns red (`.hero.cross`, src/views/crossing.ts). It plays once and nothing waits for it.
 */
export const CROSS_MS = 900;
/**
 * And how long the glass on the check screen of a meal may take to come to rest once something is poured in (`.pour`,
 * src/views/pour.ts): the owner asked on 24 December 2026 for an app that feels liquid. Nothing waits for it either.
 */
export const POUR_MS = 1200;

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

/**
 * Switches and segmented buttons are drawn again in their new state, so their CSS transition would never run. Call
 * before the tap's action: it notes which of the group were on, and returns a function to call after the action. That
 * gives the new elements their old look for one frame (classes wason and wasoff, with no transition), then takes it
 * off, so the knob slides and the pill fades as the stylesheet says. Null for anything else, or with reduced motion.
 */
export function glideFrom(el: HTMLElement): (() => void) | null {
  if (typeof document === 'undefined' || reduced() || !el.dataset.act) return null;
  const seg = el.closest('.seg');
  if (!seg && !el.classList.contains('switch')) return null;
  const act = el.dataset.act;
  const group = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(`[data-act="${CSS.escape(act)}"]`)].filter((b) => (seg ? b.closest('.seg') : b.classList.contains('switch')));
  const pressed = (b: HTMLElement) => b.getAttribute('aria-pressed') === 'true';
  const keyOf = (b: HTMLElement) => b.dataset.k ?? '';
  const was = new Map(group(seg ?? document).map((b) => [keyOf(b), pressed(b)]));
  return () => {
    const now = group(document).filter((b) => was.has(keyOf(b)) && was.get(keyOf(b)) !== pressed(b));
    if (!now.length) return;
    for (const b of now) b.classList.add(was.get(keyOf(b)) ? 'wason' : 'wasoff');
    void now[0].offsetWidth; // paint the old look before it goes
    const off = () => now.forEach((b) => b.classList.remove('wason', 'wasoff'));
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(off));
    else off();
  };
}

/** The groups whose chosen one has a ground of its own: switches, the choices drawn as one row, and the days of the week. */
export const SLIDES = '.seg,.wk,.chips.fday,.chips.fsort,.chips.wrapc[aria-label="Meal"],.chips.wrapc[aria-label="Day"]';
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const n2 = (x: number) => Math.round(x * 100) / 100;
/** How a ground that lies at `to` has to be moved to lie over `from`. */
export const startsAt = (from: Box, to: Box) => `translate(${n2(from.x - to.x)}px,${n2(from.y - to.y)}px) scale(${n2(from.w / to.w)},${n2(from.h / to.h)})`;
/**
 * The ground of what is chosen slides from the old choice to the new one, like the drop in the tab bar. Call before the
 * tap's action, which draws the group again; what it returns, called after that, lets the ground go from where it was. It
 * is a box of its own only while it moves: then the button has its ground back. Null where nothing was chosen before, for
 * anything that is no such group, and with reduced motion.
 */
export function slideFrom(el: HTMLElement): (() => void) | null {
  const act = el.dataset.act;
  if (typeof document === 'undefined' || reduced() || !act || typeof el.animate !== 'function') return null;
  const chosen = (g: ParentNode) => {
    const all = [...g.querySelectorAll<HTMLElement>(`[data-act="${act}"][aria-pressed="true"]`)];
    return all.length === 1 ? all[0] : null;
  };
  const boxIn = (g: HTMLElement, b: HTMLElement): Box => {
    const r = b.getBoundingClientRect(),
      o = g.getBoundingClientRect();
    return { x: r.left - o.left - g.clientLeft + g.scrollLeft, y: r.top - o.top - g.clientTop + g.scrollTop, w: r.width, h: r.height };
  };
  const old = el.closest<HTMLElement>(SLIDES),
    was = old && chosen(old);
  if (!old || !was) return null;
  const from = boxIn(old, was),
    k = was.dataset.k;
  return () => {
    const g = old.isConnected ? old : [...document.querySelectorAll<HTMLElement>(SLIDES)].find(chosen),
      now = g && chosen(g);
    if (!g || !now || now.dataset.k === k) return;
    const to = boxIn(g, now);
    if (!to.w || !to.h || !from.w) return;
    // Its ground as it will be: where the button was changed in place, its own fade has only just begun, and there is
    // nothing to see of it yet.
    now.style.transition = 'none';
    const look = getComputedStyle(now),
      i = document.createElement('i');
    g.querySelector('.sld')?.remove();
    i.className = 'sld';
    i.setAttribute('aria-hidden', 'true');
    Object.assign(i.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px`, backgroundColor: look.backgroundColor, backgroundImage: look.backgroundImage, boxShadow: look.boxShadow, borderRadius: look.borderRadius });
    g.prepend(i);
    g.classList.add('sliding');
    const move = i.animate([{ transform: startsAt(from, to) }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,1.3,.45,1)' });
    move.onfinish = move.oncancel = () => {
      i.remove();
      g.classList.remove('sliding'); // its own ground is back at once, not faded in: that was a blink
      void now.offsetWidth;
      now.style.transition = '';
    };
  };
}
