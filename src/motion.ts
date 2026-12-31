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
  if (resting) {
    resting.set(id, to);
    return `${prop}:${to}`;
  }
  const start = last.get(id) ?? from;
  want.set(id, to);
  if (start !== to) pending.set(id, { prop, to });
  else last.set(id, to);
  return `${prop}:${start}`;
}
let resting: Map<string, string> | null = null;
/**
 * Something drawn a second time, to stand beside the first: every number and bar in it is where it ends, and what the
 * screen remembers is left alone. `keep()` when the second takes the place of the first, so nothing runs once more.
 */
export function atRest(draw: () => string): { html: string; keep(): void } {
  const at = (resting = new Map<string, string>());
  try {
    return {
      html: draw().replace(/ data-tw="[^"]*"/g, ''),
      keep: () => at.forEach((v, id) => (last.set(id, v), want.set(id, v), pending.delete(id))),
    };
  } finally {
    resting = null;
  }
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
 * How long the light takes to turn from one room into the next (src/room.ts). Only the wall behind everything: the screen
 * itself is there at once, and nothing waits for it.
 */
export const ROOM_MS = 900;

/** How long the liquid metal of the opening takes to run off the first screen (src/opening.ts). Once in a cold start, and taps go through it. */
export const OPEN_MS = 820;

/** How long a picture is on its way from a row to its place in the sheet that opens. */
export const FLY_MS = 300;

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

/** What a picture shows, from its address: the small copy for a row and the large one for a card have one name and end differently. */
export const picKey = (src: string) => src.split(/[?#]/)[0].split('/').pop()!.replace(/(?:-[\w-]{8})?\.\w+$/, '');
/** The picture under the finger: in what was tapped, or beside it in the same row. */
let tapped: { key: string; at: DOMRect; round: string } | null = null;
export function noteTap(el: Element | null | undefined) {
  tapped = null;
  if (!el || reduced()) return;
  const img = el.querySelector?.('img') ?? el.closest('.xlook')?.querySelector<HTMLImageElement>('.xdish.on img') ?? el.closest('li')?.querySelector('img');
  if (!img?.getAttribute('src')) return;
  tapped = { key: picKey(img.src), at: img.getBoundingClientRect(), round: getComputedStyle(img).borderRadius };
}
/**
 * The picture that was tapped travels to its place in the sheet that has just been drawn, where the same picture stands, instead
 * of one going and another coming. A copy flies over the page, takes no tap and is gone after FLY_MS; the sheet's own waits for it.
 */
export function flyIn(sheet: HTMLElement | null): boolean {
  const from = tapped;
  tapped = null;
  if (!from || !sheet || typeof sheet.animate !== 'function') return false;
  const to = [...sheet.querySelectorAll('img')].find((i) => picKey(i.src) === from.key);
  if (!to || !from.at.width) return false;
  // The sheet is still below the screen: where it will stand is its own height from the bottom.
  const lift = sheet.getBoundingClientRect().top - (window.innerHeight - sheet.offsetHeight),
    end = to.getBoundingClientRect();
  if (!end.width) return false;
  const copy = document.createElement('img');
  copy.src = to.src;
  copy.className = 'flying';
  copy.alt = '';
  const px = (r: { left: number; top: number; width: number; height: number }, round: string) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: round });
  document.body.append(copy);
  to.style.opacity = '0';
  const done = () => {
    copy.remove();
    to.style.opacity = '';
  };
  const move = copy.animate([px(from.at, from.round), px({ left: end.left, top: end.top - lift, width: end.width, height: end.height }, getComputedStyle(to).borderRadius)], { duration: FLY_MS, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'both' });
  move.onfinish = move.oncancel = done;
  setTimeout(done, FLY_MS + 80); // a tab in the background never tells
  return true;
}

/** Groups of buttons with one that is chosen: glass lies on it. A switch of two or three, the days of the week, the four meals, the dishes to look at. */
const GROUPS = '.seg,.wk,.mealp,.xpick,.tnl,.askt,.askr';
/** Whether a button of a group is the chosen one: it is pressed, or what it opens is open. */
const chosen = (b: HTMLElement) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-expanded') === 'true';
/** Where a button of a group lies in it. */
const placeIn = (b: HTMLElement, seg: Element) => {
  const r = b.getBoundingClientRect(),
    o = seg.getBoundingClientRect();
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
};
/**
 * The glass glides from what was chosen to what is now, as one thing. Where nothing was, it is put down on it. Buttons in two rows, or an old
 * browser: it fades.
 */
function slidePill(on: HTMLElement, from: ReturnType<typeof placeIn> | null) {
  const seg = on.closest<HTMLElement>(GROUPS);
  if (!seg || typeof on.animate !== 'function') return;
  const to = placeIn(on, seg);
  if (!to.w || (from && (!from.w || Math.abs(to.y - from.y) > 2 === Math.abs(to.x - from.x) > 2))) return; // along a row or down a list, never across
  const pill = document.createElement('i');
  pill.className = 'sgl';
  Object.assign(pill.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px`, borderRadius: getComputedStyle(on).borderRadius });
  seg.querySelectorAll('.sgl').forEach((x) => x.remove());
  seg.append(pill);
  seg.classList.add('glid');
  const done = () => {
    if (!pill.isConnected) return;
    pill.remove();
    seg.classList.add('still'); // the button takes the glass over in the same moment, without fading it in
    seg.classList.remove('glid');
    void seg.offsetWidth;
    seg.classList.remove('still');
  };
  const start = from ? { transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.w / to.w},${from.h / to.h})` } : { opacity: 0, transform: 'translateY(-6px) scale(1.16)' };
  const move = pill.animate([start, { opacity: 1, transform: 'none' }], { duration: MAX_MS, easing: 'cubic-bezier(.3,.9,.25,1)' });
  move.onfinish = move.oncancel = done;
  setTimeout(done, MAX_MS + 80); // a tab in the background never tells
}

/** A button of a group is chosen though no finger was on it (a dish was pushed aside, and the next one is on show): it is pressed, and the glass glides over to it. */
export function pressIn(on: HTMLElement) {
  const group = on.closest(GROUPS),
    was = group?.querySelector<HTMLElement>('[aria-pressed=true]');
  if (!group || was === on) return;
  const from = was && !reduced() ? placeIn(was, group) : null;
  was?.setAttribute('aria-pressed', 'false');
  on.setAttribute('aria-pressed', 'true');
  if (!reduced()) slidePill(on, from);
}

/**
 * Switches and groups of buttons are drawn again in their new state, so their CSS transition would never run. Call
 * before the tap's action: it notes which of the group were on, and returns a function to call after the action. That
 * gives the new elements their old look for one frame (classes wason and wasoff, with no transition), then takes it
 * off, so the knob slides as the stylesheet says; the glass of a group glides over (slidePill()). Null for
 * anything else, or with reduced motion.
 */
export function glideFrom(el: HTMLElement): (() => void) | null {
  if (typeof document === 'undefined' || reduced() || !el.dataset.act) return null;
  const seg = el.closest(GROUPS);
  if (!seg && !el.classList.contains('switch')) return null;
  const act = el.dataset.act;
  const group = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(`[data-act="${CSS.escape(act)}"]`)].filter((b) => (seg ? b.closest(GROUPS) : b.classList.contains('switch')));
  const pressed = chosen;
  const keyOf = (b: HTMLElement) => b.dataset.k ?? '';
  const were = group(seg ?? document),
    was = new Map(were.map((b) => [keyOf(b), pressed(b)])),
    lit = seg && were.find(pressed),
    from = lit && placeIn(lit, seg);
  return () => {
    const now = group(document).filter((b) => was.has(keyOf(b)) && was.get(keyOf(b)) !== pressed(b));
    if (!now.length) return;
    const on = seg && now.find(pressed);
    if (on) slidePill(on, from || null);
    for (const b of now) b.classList.add(was.get(keyOf(b)) ? 'wason' : 'wasoff');
    void now[0].offsetWidth; // paint the old look before it goes
    const off = () => now.forEach((b) => b.classList.remove('wason', 'wasoff'));
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(off));
    else off();
  };
}

