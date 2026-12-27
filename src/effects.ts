import { reduced } from './motion';

// What moves because something was done (owner, 27 December 2026: "keep improving after existing design to ultra premium with cool
// effects and animations"). Each of these says something: where the food went, which card opened, what day comes next, how
// much is left while the card is out of sight. Nothing here is waited for: no tap is held up, what flies takes none, and with
// Remove animations none of it runs. The browser moves all of it by itself (Element.animate(), transform and opacity).

/** The longest any of these takes, from the tap to the last of it. */
export const FX_MS = 900;
const FLY = 520,
  GLIDE = 320,
  POUR = 380;
const OUT = 'cubic-bezier(.23,1,.32,1)';

const can = (el: Element | null | undefined): el is HTMLElement => !!el && typeof (el as HTMLElement).animate === 'function' && !reduced();
const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// ---------- food lands in the ring ----------
/** What was tapped last: the food's picture, or where the finger was. */
let from: { src: string; at: DOMRect; t: number } | null = null;
export function noteFood(el: Element | null | undefined) {
  if (!el || reduced() || typeof el.getBoundingClientRect !== 'function') return;
  const near = el.querySelector?.('img') ?? el.closest?.('li,.xcard,.fadded,.mfood')?.querySelector('img') ?? el.closest?.('.sheet-p')?.querySelector('.sheet-b img');
  const seen = near && near.getBoundingClientRect();
  const pic = seen && seen.width > 0 && seen.bottom > 0 && seen.top < innerHeight ? near : null;
  from = { src: pic?.currentSrc || pic?.src || '', at: (pic ?? el).getBoundingClientRect(), t: performance.now() };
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

/**
 * Food was logged: its picture flies in an arc to where its calories are counted, and only then the ring closes, the number
 * runs and the bars grow (`body.late`). To the ring while it is in sight, to the small one in the header when the card has
 * been scrolled away, to the Today tab from any other screen, and to the running total while the log sheet stays open.
 */
export function land() {
  const f = from;
  from = null;
  if (!f || reduced() || performance.now() - f.t > 1000 || !f.at.width || !can(document.body)) return;
  document.body.classList.add('late');
  setTimeout(() => document.body.classList.remove('late'), FLY);
  requestAnimationFrame(() => {
    const open = q('#sheet .sheet-bg:not(.out) .sheet-p'),
      total = open && q('#sheet .fadded'),
      ring = document.body.dataset.tab === 'today' ? q('#view .hero .cring') : null,
      small = q('#tpill .mini');
    if (open && !total) return;
    const top = q('.top')?.getBoundingClientRect().bottom ?? 0,
      inSight = (el: HTMLElement | null) => !!el && el.getBoundingClientRect().top > top - 20 && el.getBoundingClientRect().bottom < innerHeight - 60;
    const to = total ?? (inSight(ring) ? ring : small && small.style.visibility === 'visible' ? small : q('.tabs a[data-k="today"] svg'));
    if (!can(to)) return;
    const end = to.getBoundingClientRect(),
      a = mid(f.at),
      b = total ? { x: end.left + 30, y: end.top + end.height / 2 } : mid(end),
      size = f.src ? Math.min(f.at.width, 220) : 18;
    const el = document.createElement(f.src ? 'img' : 'i');
    if (f.src) (el as HTMLImageElement).src = f.src;
    if (f.src) (el as HTMLImageElement).alt = '';
    el.className = 'fxfood';
    el.style.cssText = `left:${a.x - size / 2}px;top:${a.y - size / 2}px;width:${size}px;height:${size}px`;
    document.body.append(el);
    // Up and over: the way bends to the side of the screen that is further from the line between the two.
    const c = { x: (a.x + b.x) / 2 + (a.x < innerWidth / 2 ? -1 : 1) * 40, y: Math.min(a.y, b.y) - 70 },
      small2 = (f.src ? 26 : 10) / size;
    const steps = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12, u = 1 - t; // prettier-ignore
      const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x - a.x,
        y = u * u * a.y + 2 * u * t * c.y + t * t * b.y - a.y;
      return { transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 + (small2 - 1) * t).toFixed(3)})`, borderRadius: `${Math.round(18 + 32 * t)}%`, opacity: i === 12 ? 0.2 : 1 };
    });
    const go = el.animate(steps, { duration: FLY, easing: 'cubic-bezier(.45,.05,.35,1)' });
    go.onfinish = go.oncancel = () => {
      el.remove();
      if (!to.isConnected) return;
      gulp(to, to === ring ? 1.06 : 1.16);
      if (!total) ripple(mid(to.getBoundingClientRect()), Math.max(18, end.width / 2), 'var(--eaten)');
    };
  });
}

// ---------- the + opens into its menu ----------
/** The menu pours out of the round +: a disc of its colour that grows into the sheet. */
export function pour(p: HTMLElement | null, out: Element | null) {
  if (!can(p) || !out) return;
  p.style.animation = 'none';
  const r = p.getBoundingClientRect(),
    a = out.getBoundingClientRect(),
    { x, y } = { x: mid(a).x - r.left, y: mid(a).y - r.top };
  if (!r.width || !a.width) return;
  const far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)),
    disc = (rad: number) => ({ clipPath: `circle(${rad.toFixed(0)}px at ${x.toFixed(0)}px ${y.toFixed(0)}px)` });
  const ink = document.createElement('i');
  ink.className = 'fxpour';
  p.append(ink);
  p.animate([disc(a.width / 2), disc(far)], { duration: POUR, easing: 'cubic-bezier(.32,.72,.2,1)' });
  const fade = ink.animate([{ opacity: 1 }, { opacity: 0 }], { duration: POUR * 0.7, easing: 'ease-in' });
  fade.onfinish = fade.oncancel = () => ink.remove();
  setTimeout(() => ink.remove(), POUR + 80);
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
export function unroll(li: Element | null | undefined) {
  if (!can(li)) return;
  li.querySelectorAll<HTMLElement>('.dacts').forEach((el) => el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: GLIDE }));
  li.querySelectorAll<HTMLElement>('.mfoods').forEach((el) => {
    el.animate([{ clipPath: 'inset(0 -20px 100% -20px)' }, { clipPath: 'inset(0 -20px 0 -20px)' }], { duration: GLIDE, easing: OUT });
    [...el.children].slice(0, 8).forEach((x, i) => (x as HTMLElement).animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 28, easing: OUT, fill: 'backwards' }));
  });
}

// ---------- the calorie card goes with the page ----------
/**
 * The card draws back a little as it goes under the header, and what is left of the day comes up in the header beside the
 * settings, so it is in sight while the meals are gone through.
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
  if (reduced() || card.dataset.held) return;
  small.style.transform = `translateY(${((1 - p) * 22).toFixed(1)}px) scale(${(0.9 + 0.1 * p).toFixed(3)})`;
const lies = card.offsetTop + ((card.offsetParent as HTMLElement | null)?.offsetTop ?? 0) - scrollY,
    under = clamp((edge - lies) / Math.max(1, card.offsetHeight), 0, 1);
  card.style.transform = under > 0 ? `scale(${(1 - 0.06 * under).toFixed(4)})` : '';
}

// ---------- another day, by pulling the card ----------
interface Days {
  has(by: -1 | 1): boolean;
  /** The card of that day, standing still. */
  card(by: -1 | 1): { html: string; keep(): void };
  go(by: -1 | 1): void;
}
/**
 * The card is pulled to the side and the day before or after comes along beside it, each turned a little away from the middle,
 * like cards in a round. Let go past a quarter of the way, or with a flick, that day is the one on screen.
 */
export function pullDays({ has, card: other, go }: Days) {
  let card: HTMLElement | null = null, next: HTMLElement | null = null, side: -1 | 1 = 1, keep = () => {}, x0 = 0, y0 = 0, x = 0, t0 = 0, on = false; // prettier-ignore
  const lie = (dx: number) => `perspective(1100px) translateX(${dx.toFixed(1)}px) rotateY(${clamp(dx / 16, -20, 20).toFixed(2)}deg)`;
  const by = (): -1 | 1 => (x > 0 ? -1 : 1);
  const far = (c: HTMLElement) => c.offsetWidth + 14;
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
      card.dataset.held = '1';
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
      delete c.dataset.held;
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

// ---------- water ----------
/** Water was added or taken away: it runs to its new level and swings until it is still. `was` and `now` are parts of the whole height. */
export function slosh(level: HTMLElement | null, was: number, now: number) {
  if (!can(level) || Math.abs(now - was) < 0.005) return;
  const w = level.offsetWidth, h = level.offsetHeight, c = document.createElement('canvas'), g = c.getContext('2d'); // prettier-ignore
  if (!g || !w || !h) return;
  const dpr = Math.min(2, devicePixelRatio || 1),
    ink = getComputedStyle(level).color;
  c.className = 'fxwater';
  c.width = w * dpr;
  c.height = h * dpr;
  level.append(c);
  level.classList.add('sloshing');
  const t0 = performance.now();
  const step = (t: number) => {
    const p = clamp((t - t0) / FX_MS, 0, 1);
    if (p >= 1 || !level.isConnected) return level.classList.remove('sloshing'), c.remove();
    const up = 1 - Math.pow(1 - Math.min(1, p * 1.9), 3),
      y = h * (1 - (was + (now - was) * up)),
      swing = Math.pow(1 - p, 1.6) * Math.min(20, 9 + Math.abs(now - was) * h * 0.2);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = ink;
    for (const [k, a] of [[0, 0.16], [1, 0.26]]) {
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(0, h);
      for (let i = 0; i <= w; i += 6) g.lineTo(i, y + swing * Math.sin((i / w) * 5.2 + p * 13 + k * 1.9) * (k ? 1 : 0.7));
      g.lineTo(w + 6, h);
      g.fill();
    } // prettier-ignore
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- a set, a target ----------
/** A set is ticked: the ring round its tick opens and is gone. */
export function burst(el: Element | null | undefined, color = 'var(--pro)') {
  if (!can(el)) return;
  const r = el.getBoundingClientRect();
  if (r.width) ripple(mid(r), r.width / 2 + 3, color);
}
