import { reduced } from './motion';

// What moves because something was done (owner, 27 December 2026: "keep improving after existing design to ultra premium with cool
// effects and animations"). Each of these says something: where the food went, which card opened, what day comes next, how
// much is left while the card is out of sight. Nothing here is waited for: no tap is held up, what flies takes none, and with
// Remove animations none of it runs. The browser moves all of it by itself (Element.animate(), transform and opacity).

/** The longest any of these takes, from the tap to the last of it. */
export const FX_MS = 900;
const FLY = 520,
  GLIDE = 320;
const OUT = 'cubic-bezier(.23,1,.32,1)';

const can = (el: Element | null | undefined): el is HTMLElement => !!el && typeof (el as HTMLElement).animate === 'function' && !reduced();
const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// ---------- food goes into the tube ----------
/** Foods that fly one behind the other: more than these, and the last would come after the numbers. */
const MOST_FLY = 5,
  APART = 60;
/** What was tapped last: the food's picture, or where the finger was. For the button under a thali, every food that lies on it. */
let from: { foods: { src: string; at: DOMRect }[]; t: number } | null = null;
export function noteFood(el: Element | null | undefined) {
  if (!el || reduced() || typeof el.getBoundingClientRect !== 'function') return;
  const page = el.closest?.('.sheet-p'),
    laid = page && el.closest('.sheet-f') ? [...page.querySelectorAll<HTMLImageElement>('.laid:not(.off) img')] : [];
  const near = el.querySelector?.('img') ?? el.closest?.('.xlook')?.querySelector<HTMLImageElement>('.xdish.on img') ?? el.closest?.('li,.mfood')?.querySelector('img') ?? page?.querySelector<HTMLImageElement>('.sheet-b img:not(.thp)');
  const seen = (img: HTMLImageElement) => {
    const at = img.getBoundingClientRect();
    return at.width > 0 && at.bottom > 0 && at.top < innerHeight ? [{ src: img.currentSrc || img.src || '', at }] : [];
  };
  const foods = (laid.length ? laid : near ? [near] : []).flatMap(seen).slice(-MOST_FLY);
  from = { foods: foods.length ? foods : [{ src: '', at: el.getBoundingClientRect() }], t: performance.now() };
}
/** Something round goes out from where the food landed. */
function ripple(at: { x: number; y: number }, r: number, color: string) {
  const el = document.createElement('i');
  el.className = 'fxring';
  el.style.cssText = `left:${at.x - r}px;top:${at.y - r}px;width:${2 * r}px;height:${2 * r}px;color:${color}`;
  document.body.append(el);
  const go = el.animate([{ transform: 'scale(.7)', opacity: 0.8 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 420, easing: OUT });
  go.onfinish = go.oncancel = () => el.remove();
}
/** What takes the food gives a little under it. */
const gulp = (el: HTMLElement, by = 1.09) => void el.animate([{ transform: 'none' }, { transform: `scale(${by})`, offset: 0.3 }, { transform: 'scale(.985)', offset: 0.65 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });

/** The way from `a` to `b` in an arc towards `c`, as places seen from `a`. */
function arc(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) {
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, u = 1 - t; // prettier-ignore
    return { t, x: u * u * a.x + 2 * u * t * c.x + t * t * b.x - a.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y - a.y };
  });
}
/** One more of a food that lies on the thali already. */
export const gulpAt = (el: Element | null | undefined) => void (can(el) && gulp(el, 1.12));
/** A food that was taken goes from the picture it was tapped on, over in an arc, to its place on the thali, which it has already (`el`). */
export function layDown(el: HTMLElement | null, was: DOMRect | undefined) {
  if (!can(el) || !was?.width) return;
  const now = el.getBoundingClientRect(),
    a = mid(was),
    b = mid(now);
  if (!now.width || now.bottom < 0 || now.top > innerHeight) return;
  const own = el.style.transform,
    k = was.width / now.width;
  el.classList.add('fly');
  const go = el.animate(
    arc(a, b, { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 60 }).map(({ t, x, y }) => ({ transform: `translate(${(a.x + x - b.x).toFixed(1)}px,${(a.y + y - b.y).toFixed(1)}px) ${own} scale(${(k + (1 - k) * t).toFixed(3)})` })),
    { duration: FLY, easing: 'cubic-bezier(.45,.05,.35,1)' },
  );
  go.onfinish = go.oncancel = () => el.classList.remove('fly');
}

/**
 * Food was logged: its picture flies in an arc to where its calories are counted, and only then the liquid rises and the
 * numbers run (`body.late`). To the end of the liquid while the tube is in sight, to the small one in the header when it has
 * been scrolled away, and to the Today tab from any other screen. The foods of a thali go one behind the other.
 */
export function land() {
  const f = from;
  from = null;
  if (!f || reduced() || performance.now() - f.t > 1000 || !f.foods[0].at.width || !can(document.body)) return;
  document.body.classList.add('late');
  setTimeout(() => document.body.classList.remove('late'), FLY);
  requestAnimationFrame(() => {
    const liquid = document.body.dataset.tab === 'today' ? q('#view .hero .tube.thick>i[data-tw]') : null,
      small = q('#tpill .mini');
    if (q('#sheet .sheet-bg:not(.out) .sheet-p')) return;
    const top = q('.top')?.getBoundingClientRect().bottom ?? 0,
      inSight = (el: HTMLElement | null) => !!el && el.getBoundingClientRect().top > top - 20 && el.getBoundingClientRect().bottom < innerHeight - 60;
    const to = inSight(liquid) ? liquid : small && small.style.visibility === 'visible' ? small : q('.tabs a[data-k="today"] svg');
    if (!can(to)) return;
    const end = to.getBoundingClientRect(),
      b = to === liquid ? { x: Math.max(end.left + end.height / 2, end.right - end.height / 2), y: end.top + end.height / 2 } : mid(end);
    f.foods.forEach(({ src, at }, i) => {
      const a = mid(at),
        size = src ? Math.min(at.width, 220) : 18,
        el = document.createElement(src ? 'img' : 'i');
      if (src) Object.assign(el, { src, alt: '' });
      el.className = 'fxfood';
      el.style.cssText = `left:${a.x - size / 2}px;top:${a.y - size / 2}px;width:${size}px;height:${size}px`;
      document.body.append(el);
      // Up and over: the way bends to the side of the screen that is further from the line between the two.
      const c = { x: (a.x + b.x) / 2 + (a.x < innerWidth / 2 ? -1 : 1) * 40, y: Math.min(a.y, b.y) - 70 },
        less = (src ? 26 : 10) / size;
      const steps = arc(a, b, c).map(({ t, x, y }) => ({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 + (less - 1) * t).toFixed(3)})`, borderRadius: `${Math.round(18 + 32 * t)}%`, opacity: t === 1 ? 0.2 : 1 }));
      const go = el.animate(steps, { duration: FLY, delay: i * APART, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'backwards' });
      go.onfinish = go.oncancel = () => {
        el.remove();
        // The liquid takes it without a sign of its own: it rises.
        if (!to.isConnected || to === liquid || i) return;
        gulp(to, 1.16);
        ripple(mid(to.getBoundingClientRect()), Math.max(18, end.width / 2), 'var(--eaten)');
      };
    });
  });
}

// ---------- rows glide to their new places ----------
/** Where everything that may move stands (`data-flip`), before the screen is drawn again. */
export function places(root: ParentNode | null): Map<string, number> {
  const was = new Map<string, number>();
  if (typeof window === 'undefined' || reduced()) return was;
  root?.querySelectorAll?.<HTMLElement>('[data-flip]').forEach((el) => was.set(el.dataset.flip!, el.getBoundingClientRect?.().top ?? 0));
  return was;
}
/** The screen was drawn again and is a little longer or shorter: what stands below glides there instead of jumping, and what was opened unrolls. */
export function glide(root: ParentNode | null, was: Map<string, number>) {
  if (!was.size) return;
  root?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
    const old = was.get(el.dataset.flip!);
    if (old == null || !can(el)) return;
    const by = old - el.getBoundingClientRect().top;
    if (Math.abs(by) < 1 || Math.abs(by) > innerHeight) return;
    el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: GLIDE, easing: OUT });
  });
}
/** What is under a row that was just opened: it unrolls as the rows below make room, its lines one after the other. */
export function unroll(el: Element | null | undefined) {
  if (!can(el)) return;
  el.animate([{ clipPath: 'inset(0 0 100% 0 round 28px)' }, { clipPath: 'inset(0 0 0 0 round 28px)' }], { duration: 300, easing: OUT });
  el.querySelectorAll<HTMLElement>('.mfoods').forEach((rows) => {
    [...rows.children].slice(0, 8).forEach((x, i) => (x as HTMLElement).animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 28, easing: OUT, fill: 'backwards' }));
  });
}

// ---------- what is left stays in sight ----------
/**
 * As the number goes under the header, what is left of the day comes up in the header beside the settings, so it is in sight
 * while the meals are gone through.
 */
export function follow() {
  const small = q('#tpill .mini'),
    card = q('#view .hero[data-days]');
  if (!small || !card || typeof card.getBoundingClientRect !== 'function') return;
  const edge = q('.top')!.getBoundingClientRect().bottom,
    num = (card.querySelector('.hl') ?? card).getBoundingClientRect(),
    p = clamp((edge + 6 - num.top) / Math.max(1, num.height * 0.7), 0, 1);
  small.style.visibility = p > 0.02 ? 'visible' : 'hidden';
  small.style.opacity = p.toFixed(3);
  if (reduced()) return;
  small.style.transform = `translateY(${((1 - p) * 22).toFixed(1)}px) scale(${(0.9 + 0.1 * p).toFixed(3)})`;
}

// ---------- another day, by pulling ----------
interface Days {
  has(by: -1 | 1): boolean;
  /** The calories of that day, standing still. */
  card(by: -1 | 1): { html: string; keep(): void };
  go(by: -1 | 1): void;
}
/**
 * The calories are pulled to the side and those of the day before or after come along beside them. Let go past a quarter of the
 * way, or with a flick, that day is the one on screen.
 */
export function pullDays({ has, card: other, go }: Days) {
  let card: HTMLElement | null = null, next: HTMLElement | null = null, side: -1 | 1 = 1, keep = () => {}, x0 = 0, y0 = 0, x = 0, t0 = 0, on = false; // prettier-ignore
  const lie = (dx: number) => `translateX(${dx.toFixed(1)}px)`;
  const by = (): -1 | 1 => (x > 0 ? -1 : 1);
  const far = (c: HTMLElement) => c.offsetWidth + 32;
  /** Puts the other day beside the card, on the side that is being pulled open. */
  const beside = (c: HTMLElement) => {
    if (next && side === by()) return;
    next?.remove();
    next = null;
    side = by();
    if (!has(side) || !can(c)) return;
    const o = other(side),
      box = document.createElement('div');
    box.innerHTML = o.html;
    next = box.firstElementChild as HTMLElement;
    keep = o.keep;
    next.removeAttribute('data-days');
    next.setAttribute('aria-hidden', 'true');
    next.inert = true;
    next.classList.add('nextday');
    next.style.cssText += `;top:${c.offsetTop}px;left:${c.offsetLeft}px;width:${c.offsetWidth}px`;
    c.after(next);
  };
  const place = (c: HTMLElement) => {
    c.style.transform = lie(x);
    if (next) next.style.transform = lie(x + side * far(c));
  };
  document.addEventListener('pointerdown', (e) => {
    card = e.isPrimary && !e.button && !document.body.classList.contains('pulling') ? ((e.target as Element).closest?.<HTMLElement>('#view [data-days]') ?? null) : null;
    [x0, y0, x, t0, on] = [e.clientX, e.clientY, 0, e.timeStamp, false];
  });
  document.addEventListener('pointermove', (e) => {
    if (!card) return;
    const dx = e.clientX - x0;
    if (!on) {
      if (Math.abs(e.clientY - y0) > 12) return void (card = null); // the page is being scrolled
      if (Math.abs(dx) < 12) return;
      on = true;
      document.body.classList.add('pulling');
    }
    x = dx - Math.sign(dx) * 12;
    if (!has(by())) x *= 0.22; // there is no such day: it gives a little and no more
    if (reduced()) return;
    beside(card);
    place(card);
  });
  const end = (e: PointerEvent) => {
    const c = card;
    card = null;
    if (!c || !on) return;
    on = false;
    // The lift of a finger that pulled is no tap on the card.
    const stop = (ev: Event) => (ev.preventDefault(), ev.stopPropagation());
    addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', stop, true), 60);
    const way = by(),
      n = next,
      flick = Math.abs(x) / Math.max(1, e.timeStamp - t0) > 0.4 && Math.abs(x) > 24,
      turn = e.type !== 'pointercancel' && has(way) && (Math.abs(x) > c.offsetWidth / 4 || flick);
    next = null;
    const done = () => {
      document.body.classList.remove('pulling');
      c.style.transform = '';
      n?.remove();
      if (!turn) return;
      if (n) keep();
      go(way);
    };
    if (!can(c)) return done();
    const to = turn ? -way * far(c) : 0,
      opts = { duration: 280, easing: OUT, fill: 'forwards' as const };
    n?.animate([{ transform: lie(x + way * far(c)) }, { transform: lie(to + way * far(c)) }], opts);
    const a = c.animate([{ transform: lie(x) }, { transform: lie(to) }], opts);
    a.onfinish = a.oncancel = () => {
      a.onfinish = a.oncancel = null;
      done();
      a.cancel();
    };
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}

// ---------- a set, a target ----------
/** A set is ticked: the ring round its tick opens and is gone. */
export function burst(el: Element | null | undefined, color = 'var(--pro)') {
  if (!can(el)) return;
  const r = el.getBoundingClientRect();
  if (r.width) ripple(mid(r), r.width / 2 + 3, color);
}

// ---------- Meals ----------
/** The dish of the meal that was chosen is put down: it comes from a little above. */
export const putDown = (el: Element | null | undefined) =>
  void (can(el) && el.animate([{ opacity: 0, transform: 'translateY(-54px) scale(1.05)' }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none' }], { duration: 420, easing: OUT }));
/**
 * Another dish was chosen by its tile, however far down the row: the one that was on show is pushed off to one side and the new one comes in from the
 * other, as if they lay next to each other. `gap` is how far apart they lie, `wide` how wide one is. What is in them moves, not they themselves: the row
 * snaps to where they are.
 */
export function pushAside(old: Element | undefined, now: Element | undefined, gap: number, wide: number) {
  const by = Math.sign(gap) * wide,
    go = (box: Element | undefined, a: number, b: number) => [...(box?.children ?? [])].forEach((el) => can(el) && el.animate([{ transform: `translateX(${a}px)` }, { transform: `translateX(${b}px)` }], { duration: 420, easing: OUT }));
  go(old, gap, gap - by);
  go(now, by, 0);
}

// ---------- Train ----------
/** Another day, month or part takes the place of the one on show: it comes in from its own side, what is later in time or further right from the right. */
export function comeFrom(els: Iterable<Element>, side: -1 | 1) {
  [...els].slice(0, 8).forEach((el, i) => can(el) && el.animate([{ opacity: 0, transform: `translateX(${side * 30}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, delay: i * 24, easing: OUT, fill: 'backwards' }));
}
/** What was chosen gives a little, so the eye finds it. */
export const settleIn = (el: Element | null | undefined) => void (can(el) && el.animate([{ transform: 'scale(.88)' }, { transform: 'none' }], { duration: 260, easing: OUT }));
/** Columns come up from their ground, one after the other. */
export function growUp(els: Iterable<Element>) {
  [...els].slice(0, 12).forEach((el, i) => can(el) && el.animate([{ transform: 'scaleY(.04)' }, { transform: 'none' }], { duration: 420, delay: i * 34, easing: OUT, fill: 'backwards' }));
}
/** A line is drawn from its first day to its last. */
export function drawOut(els: Iterable<Element>) {
  [...els].slice(0, 8).forEach((el, i) => can(el) && el.animate([{ clipPath: 'inset(-8px 100% -8px -8px)' }, { clipPath: 'inset(-8px -8px -8px -8px)' }], { duration: 420, delay: i * 40, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'backwards' }));
}
/** Plates are put on a bar: each slides on from the end, the inner one first. */
export function slideOn(els: Iterable<Element>) {
  [...els].slice(0, 8).forEach((el, i) => can(el) && el.animate([{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: i * 50, easing: OUT, fill: 'backwards' }));
}
/** The muscles of a workout light up one after the other on the body that shows them, the one that worked most first. */
export function lightUp(map: Element | null | undefined) {
  if (!can(map)) return;
  const on = [...map.querySelectorAll<HTMLElement>('i>i')].map((el) => ({ el, o: Number(el.style.getPropertyValue('--o')) || 1 })),
    // The same muscle on the front and on the back comes up at once.
    order = [...new Map(on.sort((a, b) => b.o - a.o).map((x) => [x.el.style.getPropertyValue('--x'), 0])).keys()],
    step = Math.min(90, 420 / Math.max(1, order.length));
  for (const { el, o } of on) el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.55 }, { opacity: o }], { duration: 420, delay: order.indexOf(el.style.getPropertyValue('--x')) * step, easing: OUT, fill: 'backwards' });
}
