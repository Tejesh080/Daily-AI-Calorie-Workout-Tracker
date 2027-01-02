// A number with handles: minus, a wheel of titanium knurled like the grip of a barbell, and plus (Molten Sun, 31 December 2026; the owner on titanium:
// “it will be good for selecting too but too much of it hurts eyes we have to use it sparingly”). The wheel is drawn point by point in a canvas, from a
// table of how each side of the small pyramids shines at each place across it, so it follows the finger on any phone and needs no picture.
// It only turns: what the number is and which steps it takes is said by whoever put it there (`onTurn`).
import { act, drawn } from '../app';
import { haptic } from '../native';
import { esc, minusSvg, plusSvg } from '../util';

/** How far a finger goes for one step, in px. */
const STEP_PX = 14;
/** Turns the number named `key` by one step. `end` when the finger is off it: only then is it a choice that is made. False where it goes no further. */
type Turn = (key: string, dir: -1 | 1, end: boolean) => boolean;
const turns: Record<string, { turn: Turn; end: (key: string) => void }> = {};
/** Who a group of numbers belongs to. A key is written "group:the rest". */
export const onTurn = (group: string, turn: Turn, end: (key: string) => void = () => {}) => void (turns[group] = { turn, end });
const cut = (k: string): [string, string] => [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];

/** Minus, what stands between, plus. `less` and `more` say what a tap does, for a screen reader. */
export const turnRow = (key: string, less: string, more: string, mid = '<canvas class="wheel" aria-hidden="true"></canvas>', cls = '') =>
  `<div class="turn${cls}" data-turn="${esc(key)}"><button class="tstep" data-act="turn" data-k="${esc(key)}" data-f="less" aria-label="${esc(less)}" type="button">${minusSvg}</button>${mid}<button class="tstep" data-act="turn" data-k="${esc(key)}" data-f="more" aria-label="${esc(more)}" type="button">${plusSvg}</button></div>`;
act({
  turn(k, el) {
    const [g, key] = cut(k),
      dir = el?.dataset.f === 'less' ? -1 : 1;
    if (!turns[g]?.turn(key, dir, true)) return;
    haptic('tap');
    const w = el?.parentElement?.querySelector<HTMLCanvasElement>('.wheel');
    if (w) roll(w, dir * STEP_PX);
  },
});

// ---------- how it looks ----------
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm = (a: V3): V3 => a.map((x) => x / Math.hypot(...a)) as V3,
  smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
const WINDOW = norm([-0.52, -0.72, 0.52]),
  GLOW = norm([0.92, -0.22, 0.3]);
/** The light that comes back from metal that looks this way: a bright window high on the left, a softer one on the right, and the wall below. */
function shine(n: V3): number {
  const r: V3 = [2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1];
  const w = smooth(0.1, 0.62, dot(r, WINDOW)),
    s = smooth(0.35, 0.95, dot(r, GLOW));
  return 0.17 + (0.31 - 0.17) * smooth(-0.55, 0.75, -r[1]) + 1.36 * w * w + 0.39 * s;
}
/** Shades from 0 to 4, as the colour of a point on the screen: warm, and never burnt out. */
const TONE = 1024;
let tones: Uint32Array | null = null;
function toneTable() {
  if (tones) return tones;
  tones = new Uint32Array(TONE);
  for (let i = 0; i < TONE; i++) {
    const l = Math.pow(1 - Math.exp(-(i / TONE) * 4 * 0.95), 1 / 2.1) * 252,
      c = [l, l * 0.968, l * 0.925].map((x) => Math.round(Math.min(255, x)));
    tones[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  }
  return tones;
}
interface Look { w: number; h: number; px: number; pic: ImageData; u: Float32Array; k: Float32Array[]; far: Float32Array; melt: Float32Array; mul: Float32Array; top: number; bot: number }
/** Everything that stays as it is while the wheel turns, for a wheel of this size. */
function lookOf(ctx: CanvasRenderingContext2D, w: number, h: number, px: number): Look {
  const R = (w / px / 2) * 1.03,
    size = 5.4,
    n = R / size,
    u = new Float32Array(w), far = new Float32Array(w), melt = new Float32Array(w), mul = new Float32Array(w * h),
    k = [0, 1, 2, 3].map(() => new Float32Array(w)); // prettier-ignore
  for (let x = 0; x < w; x++) {
    const sx = Math.max(-0.999, Math.min(0.999, ((x + 0.5) / px - w / px / 2) / R)),
      cx = Math.sqrt(1 - sx * sx);
    u[x] = Math.asin(sx) * n;
    const facet = (a: number, b: number, tilt: number) => shine(norm([sx + cx * a * tilt, b * tilt, cx - sx * a * tilt]));
    // left, right, top and bottom of a pyramid, and how they look together where they stand too close to tell apart
    [facet(-1, -1, 0.46), facet(1, 1, 0.46), facet(-1, 1, 0.46), facet(1, -1, 0.46)].forEach((v, i) => (k[i][x] = v));
    far[x] = 0.8 * 0.25 * [facet(1, 1, 0.32), facet(1, -1, 0.32), facet(-1, 1, 0.32), facet(-1, -1, 0.32)].reduce((a, b) => a + b, 0);
    melt[x] = Math.max(0, Math.min(1, 1 - (1.7 * 0.5) / (size * cx * px) - 0.12));
    const turn = 0.16 + 0.84 * smooth(0, 0.55, cx); // it turns away into the dark at both ends
    for (let y = 0; y < h; y++) {
      const v = ((y + 0.5) / h) * 2 - 1,
        rim = Math.abs(v) > 0.71,
        // the slot it lies in throws its shadow on it from above and from the left
        deep = 0.3 + 0.7 * smooth(0, 7, (y + 0.5) / px) * (0.55 + 0.45 * smooth(0, 9, (x + 0.5) / px));
      let l = turn * deep * (1 - 0.72 * smooth(0.045, 0, Math.abs(Math.abs(v) - 0.735)));
      // The rim on either side is polished and looks the same however far it is turned.
      if (rim) l *= shine(norm([sx, Math.sign(v) * smooth(0.76, 1.05, Math.abs(v)) * 1.6, cx]));
      mul[y * w + x] = l;
    }
  }
  return { w, h, px, pic: ctx.createImageData(w, h), u, k, far, melt, mul, top: Math.ceil(h * 0.145), bot: Math.floor(h * 0.855) };
}
const looks = new WeakMap<HTMLCanvasElement, Look>();
/** How far each wheel is turned, by the number it belongs to: it is drawn anew with its screen and stands as it stood. */
const at = new Map<string, number>();
const keyOf = (el: HTMLElement) => el.closest<HTMLElement>('[data-turn]')?.dataset.turn ?? '';

function draw(el: HTMLCanvasElement) {
  const box = el.getBoundingClientRect(),
    px = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1),
    w = Math.round(el.clientWidth * px),
    h = Math.round(el.clientHeight * px),
    ctx = w > 20 && box.width ? el.getContext('2d') : null;
  if (!ctx) return;
  let l = looks.get(el);
  if (!l || l.w !== w || l.h !== h) {
    [el.width, el.height] = [w, h];
    looks.set(el, (l = lookOf(ctx, w, h, px)));
  }
  const tone = toneTable(),
    to = new Uint32Array(l.pic.data.buffer),
    turned = (at.get(keyOf(el)) ?? 0) / 5.4;
  for (let y = 0; y < h; y++) {
    const band = y >= l.top && y < l.bot,
      v = (y + 0.5 - h / 2) / px / 5.4;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let s = l.mul[i];
      if (band) {
        const u = l.u[x] - turned,
          g = (u + v) * 0.5,
          f = (u - v) * 0.5,
          a = (g - Math.floor(g)) * 2 - 1,
          b = (f - Math.floor(f)) * 2 - 1,
          p = a < 0 ? 1 + a : 1 - a,
          q = b < 0 ? 1 + b : 1 - b,
          low = p < q ? p : q,
          side = l.k[p < q ? (a < 0 ? 0 : 1) : b < 0 ? 2 : 3][x] * (low > 0.3 ? 1 : 0.34 + 2.2 * low),
          m = l.melt[x];
        s *= side * m + l.far[x] * (1 - m);
      }
      const c = (s * (TONE / 4)) | 0;
      to[i] = tone[c < TONE ? c : TONE - 1];
    }
  }
  ctx.putImageData(l.pic, 0, 0);
}
function roll(el: HTMLCanvasElement, px: number) {
  const k = keyOf(el);
  at.set(k, (at.get(k) ?? 0) + px);
  draw(el);
}
const drawAll = () => document.querySelectorAll<HTMLCanvasElement>('canvas.wheel').forEach(draw);

if (typeof document !== 'undefined') {
  drawn.push(drawAll);
  if (typeof addEventListener === 'function') addEventListener('resize', drawAll);
  // A finger that goes across the wheel turns it; one that goes down scrolls the page (`touch-action: pan-y`).
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement | null)?.closest?.<HTMLCanvasElement>('canvas.wheel');
    if (!el || e.button) return;
    const key = keyOf(el),
      [g, k] = cut(key),
      who = turns[g];
    if (!who) return;
    let x = e.clientX,
      left = 0,
      moved = false,
      felt = 0;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId || !el.isConnected) return;
      const by = m.clientX - x;
      x = m.clientX;
      left += by;
      let stuck = false;
      while (Math.abs(left) >= STEP_PX) {
        const dir = left > 0 ? 1 : -1;
        left -= dir * STEP_PX;
        if (!who.turn(k, dir, false)) stuck = true;
        else {
          moved = true;
          // A step is felt, but a fast turn is not one long buzz.
          if (m.timeStamp - felt > 55) haptic('tap');
          felt = m.timeStamp;
        }
      }
      if (!stuck) roll(el, by);
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      for (const t of ['pointerup', 'pointercancel'] as const) document.removeEventListener(t, up);
      document.removeEventListener('pointermove', move);
      if (moved) who.end(k);
    };
    document.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel'] as const) document.addEventListener(t, up);
    e.preventDefault(); // a mouse would mark the text around it
  });
}
