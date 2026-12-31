import { reduced } from './motion';
import { clamp } from './util';

// The glass of water: a tumbler in 3D that holds what was drunk today, full at the goal (owner, 27 December 2026: "a live 3d object of water
// bottle or a glass that keeps filling in a dynamic way when ever someone logs some water"). The glass and the water in it are pictures rendered
// from a model (scripts/objects_3d.py): empty, full to the brim, and the surface of the water. This file puts them together at any level and moves
// the water: its surface is a row of columns that pull on each other, so it takes the blow of what is poured in, runs up the side and comes to
// rest by itself. A canvas and not WebGL: it looks the same on every phone, the oldest included, and costs nothing while nothing moves.

const PICS: Record<string, string> = import.meta.glob('./objects/glass-*.webp', { eager: true, query: '?url', import: 'default' });
/** Width to height of the pictures. */
const WIDE = 480 / 600;
/**
 * The surface of the water in the pictures, by its height in the model: its middle from the top, half its width, half its height, each as a part
 * of the picture. scripts/objects_3d.py --pack prints it.
 */
const VIEW: [number, number, number, number][] = [
  [1.6, 0.7225, 0.2746, 0.0766],
  [3, 0.6201, 0.2920, 0.0753],
  [4.5, 0.5084, 0.3111, 0.0731],
  [5.6, 0.4251, 0.3252, 0.0709],
  [7, 0.3174, 0.3436, 0.0674],
  [8.5, 0.1998, 0.3636, 0.0626],
  [9.6, 0.1121, 0.3786, 0.0584],
];
/** Heights in the model: just over the base, at the goal, and as full as it ever gets. And the one the picture of the surface was taken at. */
const LOW = 1.32, FULL = 8.75, BRIM = 9.35, TAKEN = 5.6; // prettier-ignore

/** How high the water stands for a part of the goal. Past the goal it still rises a little, and never runs over. */
export const heightFor = (part: number) => (part <= 1 ? LOW + (FULL - LOW) * Math.max(0, part) : BRIM - (BRIM - FULL) * Math.exp(-(part - 1) * 2.5));

/** The surface at a height, between the rows of VIEW. */
export function surfaceAt(z: number): { y: number; rx: number; ry: number } {
  let i = VIEW.findIndex((r) => r[0] >= z);
  i = clamp(i < 0 ? VIEW.length - 1 : i, 1, VIEW.length - 1);
  const [a, b] = [VIEW[i - 1], VIEW[i]],
    k = (z - a[0]) / (b[0] - a[0]),
    at = (n: number) => a[n] + (b[n] - a[n]) * k;
  return { y: at(1), rx: at(2), ry: at(3) };
}

// ---------- the water ----------
const N = 28, STEP = 1 / 240, TALL = 0.075; // prettier-ignore
/** The longest that water moves after something was done. Nothing waits for it. */
export const REST_MS = 2400;

interface Bit { x: number; y: number; vx: number; vy: number; r: number } // prettier-ignore
export interface Water {
  /** The part of the goal it stands at, where it came from and where it goes. */
  at: number; from: number; to: number;
  /** When this began, how long the level takes, and since when something is poured in (0: nothing is). */
  t0: number; ms: number; jet: number;
  /** How far each column of the surface is from rest, and how fast it moves, in parts of the picture's height. */
  h: number[]; v: number[];
  drops: Bit[]; bubbles: Bit[];
  /** The first of it has not landed yet. */
  hit: boolean;
  last: number;
} // prettier-ignore

export const still = (part: number): Water => ({ at: part, from: part, to: part, t0: 0, ms: 0, jet: 0, h: Array(N).fill(0), v: Array(N).fill(0), drops: [], bubbles: [], hit: false, last: 0 });

/** The water is on its way to another level: poured in, or (a glass taken off, another day) let in and out from below. */
export function send(w: Water, to: number, now: number, poured: boolean) {
  const far = Math.abs(to - w.at),
    pouring = w.jet && now < w.t0 + w.ms; // a second glass while the first still runs: one stream
  Object.assign(w, { from: w.at, to, t0: now, last: w.last && now - w.last < 100 ? w.last : now, ms: poured ? 620 + Math.min(620, far * 1900) : 520 });
  w.jet = poured ? (pouring ? w.jet : now) : 0;
  w.hit = poured && !pouring;
  // without a jet it swings from side to side, more the further it goes
  if (!poured) w.v.forEach((_, i) => (w.v[i] += (i / (N - 1) - 0.5) * Math.min(0.55, 0.16 + far * 0.6)));
}

/** Moves the water on to a moment. False once it is at rest. */
export function flow(w: Water, now: number): boolean {
  const gone = now - w.t0,
    p = !w.ms ? 1 : w.jet === w.t0 ? clamp((gone - FALL) / (w.ms - FALL), 0, 1) : clamp(gone / w.ms, 0, 1);
  w.at = w.from + (w.to - w.from) * (w.jet ? p : 1 - Math.pow(1 - p, 3));
  const inside = w.jet && gone > FALL && p < 1,
    dt = Math.min(0.05, Math.max(0, now - w.last) / 1000);
  w.last = now;
  if (inside && w.hit) {
    // it lands off the middle: the water runs up the far side, and throws up a few large drops
    w.hit = false;
    w.v.forEach((_, i) => (w.v[i] += (i / (N - 1) - 0.42) * 1.15));
    for (let i = 0; i < 4; i++) w.drops.push({ x: 0.1 + i * 0.03, y: 0, vx: 0.02 + Math.random() * 0.12, vy: -0.5 - i * 0.09, r: 0.008 + (i % 3) * 0.006 });
  }
  for (let t = 0; t < dt; t += STEP) {
    if (inside) for (const i of [N / 2, N / 2 + 1]) w.v[i] += (Math.sin(now / 41) * 1.1 + Math.random() * 1.6 - 0.8) * STEP * 22;
    const pull = w.h.map((x, i) => (w.h[Math.max(0, i - 1)] - 2 * x + w.h[Math.min(N - 1, i + 1)]) * 13000 - x * 40 - w.v[i] * (p < 1 ? 2.6 : 3.6));
    let mean = 0;
    for (let i = 0; i < N; i++) mean += (w.h[i] = clamp(w.h[i] + (w.v[i] += pull[i] * STEP) * STEP, -TALL, TALL));
    mean /= N;
    for (let i = 0; i < N; i++) w.h[i] -= mean;
  }
  // what flies up where it lands, and the air it takes down with it
  if (inside && w.drops.length < 9 && Math.random() < 0.3) w.drops.push({ x: 0.04, y: 0, vx: (Math.random() - 0.5) * 0.5, vy: -0.3 - Math.random() * 0.4, r: 0.005 + Math.random() * 0.01 });
  if (inside && w.bubbles.length < 12 && Math.random() < 0.35) w.bubbles.push({ x: 0.04 + (Math.random() - 0.5) * 0.24, y: 0.06 + Math.random() * 0.2 * Math.min(1, w.at * 1.5), vx: (Math.random() - 0.5) * 0.06, vy: -0.2 - Math.random() * 0.16, r: 0.004 + Math.random() * 0.007 });
  const move = (b: Bit, fall: number) => ((b.vy += fall * dt), (b.x += b.vx * dt), (b.y += b.vy * dt));
  w.drops.forEach((b) => move(b, 1.9));
  w.bubbles.forEach((b) => move(b, 0));
  w.drops = w.drops.filter((b) => b.y <= 0.01 && Math.abs(b.x) < 0.33);
  w.bubbles = w.bubbles.filter((b) => b.y > 0.012);
  const moving = p < 1 || w.drops.length > 0 || w.bubbles.length > 0 || w.h.some((x, i) => Math.abs(x) > 0.0009 || Math.abs(w.v[i]) > 0.012);
  if (moving && gone < REST_MS) return true;
  Object.assign(w, still(w.to));
  return false;
}
/** How long the first of it falls before it reaches the water, and the last. */
const FALL = 130;

// ---------- drawing it ----------
const loaded = new Map<string, HTMLImageElement>();
/** A picture, once it is here. Until then nothing is drawn, and the glass appears as soon as it is. */
function pic(name: string): HTMLImageElement | null {
  let i = loaded.get(name);
  if (!i) {
    loaded.set(name, (i = new Image()));
    i.onload = () => wake();
    i.src = PICS[`./objects/glass-${name}.webp`];
  }
  return i.complete && i.naturalWidth ? i : null;
}

/** Whether what the canvas stands on is dark: its own text colour says so, because that is always the one that can be read there. */
function onDark(c: HTMLElement): boolean {
  const [r, g, b] = (getComputedStyle(c).color.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
  return r * 0.3 + g * 0.59 + b * 0.11 > 128;
}

function paint(c: HTMLCanvasElement, w: Water, now: number) {
  const g = c.getContext('2d'),
    W = c.clientWidth,
    H = c.clientHeight;
  if (!g || !W || !H) return;
  const dark = (c.dataset.on ??= onDark(c) ? 'dark' : 'light') === 'dark',
    set = dark ? 'dark' : 'light',
    empty = pic(`${set}-empty`),
    full = pic(`${set}-full`),
    top = pic(`${set}-half`);
  if (!empty || !full || !top) return;
  const dpr = Math.min(3, devicePixelRatio || 1);
  if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr);
  if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.imageSmoothingQuality = 'high';
  // The glass stands at the foot of its canvas; what is over it is room for the water that is poured, more of it on Today, where no sheet's edge is near.
  const gh = Math.min(H * (c.dataset.id === 'today' ? 0.65 : 0.87), (W * 0.98) / WIDE),
    gw = gh * WIDE,
    gx = (W - gw) / 2,
    gy = H - gh * 1.05,
    X = W / 2,
    foot = gy + gh * 0.945;

  // its shadow, and the light the water throws on the ground
  const pool = (col: string, a: number, rx: number, dy: number) => {
    g.save();
    g.translate(X, foot + gh * dy);
    g.scale(1, 0.2);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    s.addColorStop(0, `rgba(${col},${a})`);
    s.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = s;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
  };
  pool('0,0,0', dark ? 0.55 : 0.24, gw * 0.52, 0.012);
  if (w.at > 0) pool('70,212,232', (dark ? 0.34 : 0.3) * Math.min(1, w.at + 0.15), gw * 0.5, 0.02);
  /** Marks on the front of the big glass, as on a measuring jug: a short one for a quarter of a litre, a long one with a dot for each litre, the goal in lime. */
  const marks = () => {
    const goal = Number(c.dataset.goal) || 0,
      each = goal > 3000 ? 500 : 250;
    if (!goal) return;
    g.lineCap = 'round';
    for (let ml = each; ml <= goal; ml += each) {
      const s = surfaceAt(heightFor(ml / goal)),
        y = gy + (s.y + s.ry * 1.04) * gh,
        last = ml + each > goal,
        long = last || ml % 1000 === 0,
        under = ml / goal < w.at;
      g.strokeStyle = g.fillStyle = last ? (dark || under ? '#D4FF3A' : '#5E8A00') : dark || under ? 'rgba(255,255,255,.78)' : 'rgba(20,60,76,.5)';
      g.lineWidth = long ? 1.6 : 1.2;
      g.beginPath();
      g.moveTo(X - gw * (long ? 0.065 : 0.024), y);
      g.lineTo(X + gw * (long ? 0.045 : 0.024), y);
      g.stroke();
      if (long) {
        g.beginPath();
        g.arc(X + gw * 0.095, y, 2, 0, 7);
        g.fill();
      }
    }
  };
  if (w.at <= 0.002 && !w.jet) return void (g.drawImage(empty, gx, gy, gw, gh), marks());

  const s = surfaceAt(heightFor(w.at)),
    Y = gy + s.y * gh,
    RX = s.rx * gw,
    RY = s.ry * gh,
    M = 44;
  /** The edge of the surface, from left to right: near us (1) or at the back (-1). */
  const edge = (side: 1 | -1) =>
    Array.from({ length: M + 1 }, (_, i) => {
      const u = -Math.cos((Math.PI * i) / M),
        k = ((u + 1) / 2) * (N - 1),
        j = Math.min(N - 2, Math.floor(k));
      return [X + RX * u, Y + side * RY * Math.sqrt(Math.max(0, 1 - u * u)) + (w.h[j] + (w.h[j + 1] - w.h[j]) * (k - j)) * gh] as const;
    });
  const near = edge(1),
    back = edge(-1),
    line = (pts: (readonly [number, number])[], move = true) => pts.forEach(([x, y], i) => (i || !move ? g.lineTo(x, y) : g.moveTo(x, y)));

  // what is being poured
  const gone = now - w.jet,
    left = w.t0 + w.ms - now;
  if (w.jet && left > -FALL) {
    const land = Y + (w.h[N / 2] ?? 0) * gh,
      from = left < 0 ? land * clamp(-left / FALL, 0, 1) - 4 : -4,
      to = land * Math.min(1, Math.pow(gone / FALL, 1.6)),
      x0 = X + gw * 0.12,
      x1 = X + gw * 0.05,
      at = (y: number) => x0 + (x1 - x0) * Math.sqrt(clamp(y / (land || 1), 0, 1)) + Math.sin(y / (gh * 0.09) - now / 34) * gw * 0.004,
      wide = (y: number) => gw * (0.046 - 0.014 * clamp(y / (land || 1), 0, 1)) * (1 + 0.12 * Math.sin(y / (gh * 0.05) - now / 26));
    if (to > from) {
      const ys = Array.from({ length: 15 }, (_, i) => from + ((to - from) * i) / 14),
        q = g.createLinearGradient(X + gw * 0.03, 0, X + gw * 0.16, 0);
      for (const [k, col] of (dark ? ['#7FE6F4', '#F2FEFF', '#38BFD6', '#A9F3FB'] : ['#46BCD2', '#D8FAFD', '#2FAFC8', '#8FE4F0']).entries()) q.addColorStop(k / 3, col);
      g.beginPath();
      line(ys.map((y) => [at(y) - wide(y), y] as const));
      line(ys.reverse().map((y) => [at(y) + wide(y), y] as const), false);
      g.closePath();
      g.fillStyle = q;
      g.globalAlpha = 0.92;
      g.fill();
      g.globalAlpha = 1;
      // it begins softly in the air: there is nothing here that it could come out of
      const soft = g.createLinearGradient(0, 0, 0, gy);
      soft.addColorStop(0, '#000');
      soft.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = soft;
      g.fillRect(0, 0, W, gy);
      g.globalCompositeOperation = 'source-over';
    }
  }

  // the surface: its own colour, the picture of it bent to where it stands now, and light from the back
  g.save();
  g.beginPath();
  line(back);
  line([...near].reverse(), false);
  g.closePath();
  g.clip();
  g.fillStyle = dark ? '#6FDCEB' : '#A9EAF4';
  g.fillRect(0, Y - gh * 0.2, W, gh * 0.4);
  const t = surfaceAt(TAKEN),
    lean = ((w.h[N - 3] - w.h[2]) * gh) / (RX * 1.7);
  g.transform(1, lean, 0, 1, 0, -lean * X);
  g.globalAlpha = 0.55;
  g.drawImage(top, (0.5 - t.rx) * top.naturalWidth, (t.y - t.ry) * top.naturalHeight, t.rx * 2 * top.naturalWidth, t.ry * 2 * top.naturalHeight, X - RX, Y - RY, RX * 2, RY * 2);
  g.globalAlpha = 1;
  const sky = g.createLinearGradient(0, Y - RY, 0, Y + RY);
  sky.addColorStop(0, dark ? 'rgba(190,247,253,.55)' : 'rgba(255,255,255,.7)');
  sky.addColorStop(0.55, 'rgba(120,226,240,.22)');
  sky.addColorStop(1, 'rgba(120,226,240,.05)');
  g.fillStyle = sky;
  g.fillRect(X - RX, Y - RY * 3, RX * 2, RY * 6);
  g.restore();

  // the glass above the water, and the glass with water in it below
  const half = (y: number, p: HTMLImageElement, more?: () => void) => {
    g.save();
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(0, near[0][1]);
    line(near, false);
    g.lineTo(W, near[M][1]);
    g.lineTo(W, y);
    g.closePath();
    g.clip();
    g.drawImage(p, gx, gy, gw, gh);
    more?.();
    g.restore();
  };
  half(0, empty);
  half(H, full, () => {
    g.fillStyle = 'rgba(232,253,255,.62)';
    for (const b of w.bubbles) {
      g.beginPath();
      g.arc(X + b.x * gw, Y + RY * 0.5 + b.y * gh, Math.max(0.5, b.r * gh), 0, 7);
      g.fill();
    }
  });

  marks();

  // where the water meets the glass
  g.lineCap = 'round';
  g.lineWidth = Math.max(0.6, gh * 0.0045);
  const rim = g.createLinearGradient(X - RX, 0, X + RX, 0);
  for (const [k, a] of [[0, 0], [0.16, 0.75], [0.5, 0.45], [0.84, 0.75], [1, 0]]) rim.addColorStop(k, `rgba(240,254,255,${a})`); // prettier-ignore
  g.strokeStyle = rim;
  g.beginPath();
  line(near);
  g.stroke();
  g.lineWidth = Math.max(0.5, gh * 0.0035);
  g.strokeStyle = dark ? 'rgba(214,251,255,.4)' : 'rgba(20,120,140,.4)';
  g.beginPath();
  line(back.slice(2, -2));
  g.stroke();
  // a drop is a small glass ball: clear in the middle, dark at its edge, with one light on it
  for (const b of w.drops) {
    const x = X + b.x * gw,
      y = Y + b.y * gh,
      r = Math.max(0.6, b.r * gh),
      ball = g.createRadialGradient(x, y, 0, x, y, r);
    ball.addColorStop(0, 'rgba(200,244,252,.55)');
    ball.addColorStop(0.7, dark ? 'rgba(120,214,234,.7)' : 'rgba(60,170,200,.7)');
    ball.addColorStop(1, dark ? 'rgba(228,252,255,.95)' : 'rgba(20,120,155,.9)');
    g.fillStyle = ball;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    if (r > 1.2) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x - r * 0.35, y - r * 0.35, r * 0.24, 0, 7);
      g.fill();
    }
  }
}

// ---------- on the page ----------
const waters = new Map<string, Water>();
let frame = 0,
  pouredAt = -1e9,
  watching = false;

/** A glass for a screen, with marks for the litres on it when it is told the goal in ml. `id` is its name: drawn again under the same one, its water goes on as it was. The words beside it say how much. */
export const tumbler = (id: string, part: number, goal = 0) => `<canvas class="tumbler" data-id="${id}" data-part="${part.toFixed(4)}"${goal ? ` data-goal="${goal}"` : ''} aria-hidden="true"></canvas>`;

/** What is logged next is poured in from above, wherever a glass is on the page. */
export const pour = () => void (pouredAt = performance.now());
/** Forgets a glass, so that it fills from the bottom when it is next on the page. */
export const emptied = (id: string) => void waters.delete(id);

const all = () => (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function' ? [] : [...document.querySelectorAll<HTMLCanvasElement>('canvas.tumbler')]);

/** Looks at the glasses that are on the page now: each is drawn at once as it was, and goes on to what it should hold. */
export function tumblers() {
  const cs = all().filter((c) => typeof c.getContext === 'function');
  if (!cs.length) return;
  const now = performance.now();
  for (const c of cs) {
    const id = c.dataset.id!,
      to = Number(c.dataset.part) || 0;
    let w = waters.get(id);
    if (!w) waters.set(id, (w = still(reduced() ? to : 0)));
    if (w.to !== to) {
      if (reduced()) Object.assign(w, still(to));
      else send(w, to, now, to > w.to && now - pouredAt < 500);
    }
    paint(c, w, now);
  }
  if (!watching) {
    watching = true;
    // a finger on the big glass makes a wave there
    document.addEventListener('pointerdown', (e) => {
      const c = e.target as HTMLElement;
      const w = c.matches?.('.hero .tumbler') && !reduced() ? waters.get(c.dataset.id!) : null;
      if (!w || !w.at) return;
      const i = Math.round(clamp(e.offsetX / c.offsetWidth, 0.12, 0.88) * (N - 1));
      if (!w.ms) send(w, w.to, performance.now(), false);
      for (const k of [-1, 0, 1]) w.v[i + k] += 0.7;
      wake();
    });
  }
  wake();
}

function wake() {
  if (!frame && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
}
function tick() {
  frame = 0;
  const now = performance.now();
  let busy = false;
  const cs = all(),
    sheet = cs.some((c) => c.dataset.id === 'sheet');
  for (const c of cs) {
    const w = waters.get(c.dataset.id!);
    if (!w) continue;
    const moves = w.ms > 0 && flow(w, now);
    if (moves) busy = true;
    // the small one behind the open sheet is drawn once it is still, not sixty times a second
    if (!moves || !sheet || c.dataset.id === 'sheet') paint(c, w, now);
  }
  if (busy) wake();
}
