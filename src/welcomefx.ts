import { animate, stagger } from 'motion';
import { barbell } from './barbell';
import { haptic } from './native';
import { reduced } from './motion';
import { OPEN_MS } from './opening';
import { TABLE, showSum, tableSum, type Food3 } from './views/welcometable';

// What moves on the welcome, with Motion (motion.dev). Without this file every screen of it stands as it ends, and every number can be typed.

const all = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const one = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const OUT = [0.23, 1, 0.32, 1] as const;

// ---------- the opening ----------
/** The rim of the bowl in its picture, as shares of the picture: its middle, half its width and half its height (scripts/welcome_table.py). */
export const RIM = { x: 0.4514, y: 0.3881, w: 0.4271, h: 0.361 };
/** How far a plate reaches in the drawing of the barbell, and how wide the drawing is. */
const PLATE = 18,
  BOX = 64;

/**
 * One rep, and the barbell turns to its end, lies down as a plate and is the bowl of dal: reps, then calories. Then the rest of the meal comes
 * and its calories add up. A tap ends it at once. Over the welcome lies nothing any more as soon as it can be seen, so no tap is held up.
 */
export async function playOpening(el: HTMLElement): Promise<void> {
  const mark = one<HTMLElement>('svg', el),
    dal = one<HTMLImageElement>('.wd.dal');
  if (!mark || !dal) return el.remove();
  await Promise.race([Promise.all(all<HTMLImageElement>('.wd').map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 400))]);
  const from = mark.getBoundingClientRect(),
    to = dal.getBoundingClientRect();
  if (!from.width || !to.width || to.top > innerHeight) return el.remove();
  const ground = one('.oground', el)!,
    rest = all('.top .ttl,.wadds>*,.ws.s0 .wzt,.ws.s0 .kc,.wzhello>*'),
    sum = one('.wtot')!,
    roti = one('.wd.roti')!,
    chai = one('.wd.chai')!;
  // The drawing gets the size it has at the end and is shown smaller before, so that it is sharp all the way.
  const size = (BOX * RIM.w * to.width) / PLATE,
    small = from.width / size,
    start = { x: from.left + from.width / 2, y: from.top + from.height / 2 },
    end = { x: to.left + RIM.x * to.width, y: to.top + RIM.y * to.height },
    flat = (RIM.h * to.height) / (RIM.w * to.width);
  Object.assign(mark.style, { width: `${size}px`, height: `${size}px`, left: `${-size / 2}px`, top: `${-size / 2}px` });
  const o = { lift: 0, turn: 0, go: 0, lie: 0 };
  let drawn = -1;
  const paint = () => {
    if (o.turn !== drawn) mark.innerHTML = barbell((drawn = o.turn));
    const k = small + (1 - small) * o.go;
    // On its way it goes a little over the straight line, as something that is thrown.
    const x = start.x + (end.x - start.x) * o.go,
      y = start.y + (end.y - start.y) * o.go + o.lift - Math.sin(Math.PI * o.go) * 26;
    mark.style.transform = `translate(${x}px,${y}px) scale(${k},${k * (1 - (1 - flat) * o.lie)})`;
  };
  const hidden = [...rest, sum, dal, roti, chai];
  for (const h of hidden) h.style.opacity = '0';
  paint();

  const land = { type: 'spring', stiffness: 420, damping: 24, mass: 0.9 } as const;
  let counted = -1;
  const count = (n: number) => {
    if (n === counted) return;
    counted = n;
    showSum(TABLE.slice(0, n).reduce((a, f) => a + f.kcal, 0));
  };
  count(1); // it stands at the dal before it can be seen
  const tl = animate(
    [
      // One rep: down a little, up, and back into the hands.
      [o, { lift: [0, 9, -34, 0] }, { at: 0.06, duration: 0.56, times: [0, 0.24, 0.62, 1], ease: 'easeInOut' }],
      [o, { turn: [0, Math.PI / 2] }, { at: 0.54, duration: 0.42, ease: [0.55, 0, 0.3, 1] }],
      [ground, { opacity: [1, 0] }, { at: 0.86, duration: 0.26, ease: 'easeOut' }],
      [o, { go: [0, 1] }, { at: 0.84, duration: 0.44, ease: [0.5, 0, 0.15, 1] }],
      [o, { lie: [0, 1] }, { at: 0.94, duration: 0.34, ease: [0.4, 0, 0.2, 1] }],
      [dal, { opacity: [0, 1] }, { at: 1.18, duration: 0.14, ease: 'linear' }],
      [mark, { opacity: [1, 0] }, { at: 1.26, duration: 0.12, ease: 'linear' }],
      [dal, { scale: [1.05, 0.985, 1] }, { at: 1.26, duration: 0.3, ease: 'easeOut' }],
      [roti, { opacity: [0, 1] }, { at: 1.24, duration: 0.12, ease: 'linear' }],
      [roti, { y: [-54, 0], rotate: [7, 0] }, { at: 1.24, ...land }],
      [chai, { opacity: [0, 1] }, { at: 1.38, duration: 0.12, ease: 'linear' }],
      [chai, { y: [-54, 0], rotate: [-6, 0] }, { at: 1.38, ...land }],
      [sum, { opacity: [0, 1], y: [14, 0] }, { at: 1.2, duration: 0.3, ease: OUT }],
      ...rest.map((r, i) => [r, { opacity: [0, 1], y: [16, 0] }, { at: 1 + i * 0.045, duration: 0.36, ease: OUT }] as [HTMLElement, { opacity: number[]; y: number[] }, { at: number; duration: number; ease: typeof OUT }]),
    ],
    {
      onUpdate: (t: number) => {
        paint();
        if (t > 0.86) el.style.pointerEvents = 'none';
        if (t > 1.2) count(t < 1.42 ? 1 : t < 1.58 ? 2 : 3);
      },
    },
  );
  const end_ = new Promise<void>((done) => {
    const skip = () => done();
    addEventListener('pointerdown', skip, { once: true, capture: true });
    addEventListener('keydown', skip, { once: true, capture: true });
    addEventListener('resize', skip, { once: true });
    void tl.finished.then(skip);
    setTimeout(skip, OPEN_MS + 200); // a tab in the background never tells
  });
  await end_;
  tl.stop();
  el.remove();
  for (const h of hidden) for (const p of ['opacity', 'transform', 'will-change']) h.style.removeProperty(p);
  if (counted !== 3) showSum(tableSum());
}

// ---------- one more of a food ----------
/** The dish gives a hop, and its calories go up to the sum, which then runs. */
export function hop(k: Food3, kcal: number, there: () => void) {
  const dish = one(`.wd.${k}`),
    sum = one('#wsum');
  if (!dish || !sum || reduced()) return there();
  animate(dish, { y: [0, -16, 0], scale: [1, 1.05, 1] }, { duration: 0.46, times: [0, 0.38, 1], ease: 'easeOut' });
  const a = dish.getBoundingClientRect(),
    b = sum.getBoundingClientRect(),
    tag = document.createElement('span');
  tag.className = 'wplus num';
  tag.setAttribute('aria-hidden', 'true');
  tag.textContent = `+${kcal}`;
  Object.assign(tag.style, { left: `${a.left + a.width / 2}px`, top: `${a.top + a.height * 0.3}px` });
  document.body.append(tag);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2),
    dy = b.top + b.height / 2 - (a.top + a.height * 0.3);
  const go = animate(tag, { x: [0, dx * 0.2, dx], y: [0, -34, dy], scale: [0.6, 1.1, 0.7], opacity: [0, 1, 0] }, { duration: 0.44, times: [0, 0.42, 1], ease: ['easeOut', 'easeIn'] });
  let once = false;
  const arrive = () => {
    if (once) return;
    once = true;
    tag.remove();
    there();
    animate(sum, { scale: [1, 1.05, 1] }, { duration: 0.26 });
  };
  void go.finished.then(arrive);
  setTimeout(arrive, 520);
}

// ---------- the dials ----------
interface Turn {
  sync(): void;
}
const turns = new WeakMap<HTMLElement, Turn>();

function turnable(el: HTMLElement): Turn {
  const d = el.dataset,
    rule = one('.drule', el)!,
    strip = rule.querySelector('svg')!,
    [min, max, step, per] = [+d.min!, +d.max!, +d.step!, +d.per!],
    lo = () => +(d.lo ?? min),
    hi = () => +(d.hi ?? max),
    snap = (v: number) => clamp(Math.round(v / step) * step, lo(), hi());
  const form = el.closest('form')!,
    box = (s: string) => form.querySelector<HTMLInputElement>(s)!,
    inches = d.dial === 'inch';
  /** What the box says, or null: nothing yet, or something no ruler shows. */
  const typed = (): number | null => {
    const n = (s: string) => (box(s).value.trim() === '' ? null : Number(box(s).value.replace(',', '.')));
    const v = inches ? (n('#hft') == null ? null : n('#hft')! * 12 + (n('#hin') ?? 0)) : n(`[name=${d.dial}]`);
    return v != null && Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  let at = +d.at!,
    told: number | null = null,
    mine = false,
    run: { stop(): void } | null = null;
  const put = (v: number) => {
    at = v;
    strip.style.transform = `translateX(${(-(v - min) * per).toFixed(2)}px)`;
  };
  const tell = () => {
    const v = snap(at);
    if (v === told) return;
    told = v;
    el.classList.remove('unset');
    mine = true;
    if (inches) {
      box('#hft').value = String(Math.floor(v / 12));
      box('#hin').value = String(v % 12);
      box('#hin').dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      const b = box(`[name=${d.dial}]`);
      b.value = String(v);
      b.dispatchEvent(new Event('input', { bubbles: true }));
    }
    mine = false;
  };
  const rest = () => {
    run = null;
    put(snap(at));
    tell();
    haptic('tap');
  };
  const slide = (to: number, says: boolean) => {
    run?.stop();
    if (reduced()) return put(to), void (says && rest());
    run = animate(at, to, { type: 'spring', stiffness: 260, damping: 32, onUpdate: (v: number) => (put(v), says && tell()), onComplete: () => (says ? rest() : (run = null)) });
  };
  const sync = () => {
    const v = typed();
    // A number the ruler does not reach is still one that was typed: only an empty box is not set.
    el.classList.toggle('unset', v == null && box(inches ? '#hft' : `[name=${d.dial}]`).value.trim() === '');
    told = v;
    slide(v ?? clamp(+d.at!, lo(), hi()), false);
  };

  let down: { x: number; at: number; far: boolean; seen: { t: number; x: number }[] } | null = null;
  rule.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    run?.stop();
    run = null;
    down = { x: e.clientX, at, far: false, seen: [{ t: e.timeStamp, x: e.clientX }] };
    rule.setPointerCapture(e.pointerId);
  });
  rule.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x;
    if (!down.far && Math.abs(dx) < 4) return;
    down.far = true;
    down.seen.push({ t: e.timeStamp, x: e.clientX });
    while (down.seen.length > 2 && e.timeStamp - down.seen[0].t > 90) down.seen.shift();
    const v = down.at - dx / per,
      in_ = clamp(v, lo(), hi());
    put(in_ + (v - in_) * 0.3); // past the end it gives a little
    tell();
  });
  const up = (e: PointerEvent) => {
    const was = down;
    down = null;
    if (!was) return;
    if (!was.far) {
      if (e.type !== 'pointerup') return; // the finger went down the page
      const r = rule.getBoundingClientRect(); // a tap on the ruler goes there
      return slide(snap(at + (e.clientX - r.left - r.width / 2) / per), true);
    }
    const [a] = was.seen,
      b = was.seen[was.seen.length - 1],
      speed = b.t - a.t > 8 && e.timeStamp - b.t < 60 ? (-(b.x - a.x) / (b.t - a.t)) * 1000 / per : 0;
    if (reduced() || Math.abs(speed) < 3 || at < lo() || at > hi()) return slide(snap(at), true);
    run = animate(at, at, { type: 'inertia', velocity: speed, power: 0.28, timeConstant: 190, modifyTarget: snap, min: lo(), max: hi(), bounceStiffness: 420, bounceDamping: 42, restDelta: 0.02, onUpdate: (v: number) => (put(v), tell()), onComplete: rest });
  };
  rule.addEventListener('pointerup', up);
  rule.addEventListener('pointercancel', up);
  el.addEventListener('input', () => mine || sync());
  return { sync };
}
/** Makes the rulers of the welcome turn, or brings them to what the boxes say. */
export function dials(form: HTMLElement) {
  for (const el of all('.wdial', form)) {
    let t = turns.get(el);
    if (!t) turns.set(el, (t = turnable(el)));
    t.sync();
  }
}

// ---------- the target ----------
/** The day's target is drawn: the ring closes from protein through carbs to fat, the figures run up, and then what it means. */
export function reveal(box: HTMLElement) {
  if (reduced() || typeof box.animate !== 'function') return;
  box.classList.add('drawn');
  const arcs = all('.cring .m', box),
    lens = arcs.map((a) => parseFloat(a.getAttribute('stroke-dasharray') ?? '0')),
    sum = lens.reduce((a, b) => a + b, 0) || 1;
  let at = 0.12;
  arcs.forEach((a, i) => {
    const d = (0.62 * lens[i]) / sum;
    a.animate([{ strokeDashoffset: `${lens[i]}` }, { strokeDashoffset: '0' }], { duration: d * 1000, delay: at * 1000, easing: i === arcs.length - 1 ? 'cubic-bezier(.2,.7,.3,1)' : 'linear', fill: 'backwards' });
    at += d;
  });
  const figures = all('.dcol', box);
  figures.forEach((c, i) => {
    const to = Number(c.dataset.d);
    c.querySelector('.dstack')?.animate([{ transform: 'translateY(0%)' }, { transform: `translateY(${-to * 10}%)` }], { duration: 560 + i * 70, delay: 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  });
  animate(all('.stb,.note', box), { opacity: [0, 1], y: [12, 0] }, { duration: 0.32, ease: OUT, delay: stagger(0.07, { startDelay: 0.42 }) });
  setTimeout(() => box.classList.remove('drawn'), 950);
}
