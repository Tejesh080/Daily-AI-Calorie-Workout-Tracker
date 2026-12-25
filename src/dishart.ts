import { PLAN_FOODS } from './data/plan';
import type { MenuDish } from './menu';

// A picture of every dish, drawn in code from what is in it.
//
//   dishArt(dish)               the dish on its plate, as an SVG string
//   dishArt(dish, true)         the same picture for a list (44 to 72 px wide): fewer marks
//   foodArt(id, grams, name)    one food by itself, for the list of what goes in
//   emptyPlate()                the plate with nothing on it
//
// How it is drawn. The table is tilted towards the person: plates, bowls and glasses keep a round top, and what has height
// shows its front side below it. Every food has a top tone, a side tone and one tone of marks. No outline, no gloss, no
// gradient. Light comes from the top left. Amounts are true: four rotis are four rotis, thirty grams of almonds are
// twenty-five almonds, and heaps and bowls grow with their grams. Every shape is a little uneven, by a random row that
// starts from the dish's name, so a dish always looks the same. The plate and the shadow take their colours from the page
// (--pl1, --pl2, --pl3, --psh); food keeps its own in light and dark.
//
// Kept light for a cheap phone: whole numbers in the paths, and one element for each tone, not for each bean. The drawings
// are the largest part of Meals, so they are loaded with import() (src/views/dishpic.ts) and do nothing before the first
// one is asked for. No picture is kept here: a dish's amounts follow the person's calories, so its name alone does not say
// what is on the plate.
//
// To draw a new food, give it a line in foods(), under the name it has in src/data/plan.json. Until then it is a plain heap.

/** A point of the plate, which is drawn in a square of 240. */
type Pt = [x: number, y: number];
/** A point and how far something reaches round it. */
type Circle = [x: number, y: number, radius: number];
/** From a thing's own directions (u along it, v across) to the picture's. */
type Place = (u: number, v: number) => Pt;
type Colours = readonly string[];
/** A tone that fills, or one that is drawn in lines of a width. */
type Tone = string | readonly [colour: string, width: number];
/** How something lies: `n` of them where they are counted, turned by `t` or `rot`. */
interface Lie {
  n?: number;
  t?: number;
  rot?: number;
}
/** Draws a thing round x, y. R is its size, as a radius; `M` is what makes it this food and not another, its colours first. */
type Shape<M = unknown> = (r: Rand, x: number, y: number, R: number, o: Lie & M) => string;
/** Draws a food of the table, which knows its grams as well. */
type Draw = Shape<{ grams: number }>;
/** What is strewn over a heap: its middle, its two radii and its turn. */
type Topping = (r: Rand, x: number, y: number, rx: number, ry: number, rot: number) => string;
/** What is in a bowl: the middle and the radius of what can be seen of it. */
type Surface = (x: number, y: number, R: number) => string;

const { PI, sin, cos, sqrt, min, max, round, floor, ceil, abs, atan2 } = Math;
const TAU = PI * 2;
/** How long a line is that goes x across and y down. (Math.hypot is slow, and browsers differ in its last digits.) */
const dist = (x: number, y: number) => sqrt(x * x + y * y);

/** True while a small picture is drawn, for a list: the same shapes with fewer marks on them. */
let tiny = false;

// ---------- random rows ----------
interface Rand {
  /** The next number, from 0 to 1. */
  (): number;
  /** The next number, between two others. */
  a(lo: number, hi: number): number;
}
/** A random row that is the same every time for the same words. */
function seeded(words: string): Rand {
  let h = 2166136261;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 16777619);
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { a: (lo: number, hi: number) => lo + (hi - lo) * next() });
}

// ---------- paths: drawn in a square of 240, written in half units as whole numbers (viewBox 480) ----------
const Q = (n: number) => round(n * 2);
const nums = (...v: number[]) => {
  let s = '';
  for (const n of v) s += (s && n >= 0 ? ' ' : '') + n;
  return s;
};
// The svg element itself says fill="none" and round ends, so a stroke needs only its colour and width.
const P = (c: string, d: string, more = '') => (d ? `<path fill="${c}" d="${d}"${more}/>` : '');
const S = (c: string, w: number, d: string) => (d ? `<path stroke="${c}" stroke-width="${Q(w)}" d="${d}"/>` : '');
const pt = (p: Pt) => nums(Q(p[0]), Q(p[1]));
/** A smooth closed line through points; `open` leaves the ends apart. */
function curve(p: readonly Pt[], k = 1 / 6, open = false): string {
  const n = p.length,
    m = open ? n - 1 : n,
    at = (i: number) => (open ? p[i < 0 ? 0 : i >= n ? n - 1 : i] : p[(i + n) % n]);
  let X = Q(p[0][0]),
    Y = Q(p[0][1]),
    d = `M${nums(X, Y)}c`;
  for (let i = 0; i < m; i++) {
    const a = at(i - 1),
      b = at(i),
      c = at(i + 1),
      e = at(i + 2),
      x = Q(c[0]) - X,
      y = Q(c[1]) - Y,
      s = nums(Q(b[0] + (c[0] - a[0]) * k) - X, Q(b[1] + (c[1] - a[1]) * k) - Y, Q(c[0] - (e[0] - b[0]) * k) - X, Q(c[1] - (e[1] - b[1]) * k) - Y, x, y);
    d += (i && s[0] !== '-' ? ' ' : '') + s;
    X += x;
    Y += y;
  }
  return open ? d : d + 'z';
}
/** Straight sides with sharp corners: crumbs and dice. */
function cut(p: readonly Pt[]): string {
  let X = Q(p[0][0]),
    Y = Q(p[0][1]),
    d = `M${nums(X, Y)}l`;
  for (let i = 1; i < p.length; i++) {
    const x = Q(p[i][0]) - X,
      y = Q(p[i][1]) - Y,
      s = nums(x, y);
    d += (i > 1 && s[0] !== '-' ? ' ' : '') + s;
    X += x;
    Y += y;
  }
  return d + 'z';
}
/** Straight sides, corners a little worn. */
function poly(p: readonly Pt[], q = 2): string {
  const n = p.length;
  let d = '',
    X = 0,
    Y = 0;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n],
      b = p[i],
      c = p[(i + 1) % n],
      u = min(q / (dist(a[0] - b[0], a[1] - b[1]) || 1), 0.45),
      v = min(q / (dist(c[0] - b[0], c[1] - b[1]) || 1), 0.45),
      x0 = Q(b[0] + (a[0] - b[0]) * u),
      y0 = Q(b[1] + (a[1] - b[1]) * u),
      x1 = Q(b[0] + (c[0] - b[0]) * v),
      y1 = Q(b[1] + (c[1] - b[1]) * v);
    d += (i ? 'l' + nums(x0 - X, y0 - Y) : 'M' + nums(x0, y0)) + 'q' + nums(Q(b[0]) - x0, Q(b[1]) - y0, x1 - x0, y1 - y0);
    X = x1;
    Y = y1;
  }
  return d + 'z';
}
/** Points round an ellipse whose radius wanders a little, as a hand cuts a circle. */
function ringPts(r: Rand, x: number, y: number, rx: number, ry: number, w: number, n: number, rot: number): Pt[] {
  const a = r() * TAU,
    b = r() * TAU,
    c = r() * TAU,
    co = cos(rot),
    si = sin(rot),
    p: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU,
      q = 1 + w * (0.7 * sin(2 * t + a) + 0.6 * sin(3 * t + b) + 0.4 * sin(5 * t + c)),
      u = cos(t) * rx * q,
      v = sin(t) * ry * q;
    p.push([x + u * co - v * si, y + u * si + v * co]);
  }
  return p;
}
const blob = (r: Rand, x: number, y: number, rx: number, ry = rx, w = 0.03, n = 10, rot = 0) => curve(ringPts(r, x, y, rx, ry, w, n, rot));
const dot = (x: number, y: number, r: number) => {
  const q = max(1, Q(r));
  return `M${nums(Q(x) - q, Q(y))}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`;
};
/** Many round marks of one size: a line of no length with round ends, a few letters each. */
const pin = (p: Pt) => `M${pt(p)}h0`;
const pins = (c: string, d: number, pts: readonly Pt[]) => S(c, d, pts.map(pin).join(''));
const place = (x: number, y: number, t: number): Place => {
  const c = cos(t),
    s = sin(t);
  return (u, v) => [x + u * c - v * s, y + u * s + v * c];
};
const line = (a: Pt, b: Pt) => `M${pt(a)}l${nums(Q(b[0]) - Q(a[0]), Q(b[1]) - Q(a[1]))}`;
/** A line from a to b that is drawn towards m. */
const bow = (a: Pt, m: Pt, b: Pt) => `M${pt(a)}q${nums(Q(m[0]) - Q(a[0]), Q(m[1]) - Q(a[1]), Q(b[0]) - Q(a[0]), Q(b[1]) - Q(a[1]))}`;
const oval = (x: number, y: number, rx: number, ry: number, t: number) => {
  const dx = Q(2 * rx * cos(t)),
    dy = Q(2 * rx * sin(t)),
    R = `${max(1, Q(rx))} ${max(1, Q(ry))} ${round((t * 180) / PI) % 180} 1 0 `;
  return `M${nums(Q(x - rx * cos(t)), Q(y - rx * sin(t)))}a${R}${nums(dx, dy)}a${R}${nums(-dx, -dy)}`;
};
/** A bean: an oval bent by b. */
function bean(x: number, y: number, l: number, w: number, b: number, t: number): string {
  const T = place(x, y, t),
    p: Pt[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU,
      u = cos(a);
    p.push(T(u * l, sin(a) * w * 1.08 + b * (u * u - 0.4)));
  }
  return curve(p, 0.185);
}
/** Pointed at one end and round at the other: an almond, a seed, a leaf. */
function drop(x: number, y: number, l: number, w: number, t: number, q = 1.05): string {
  const T = place(x, y, t),
    a = T(l, 0),
    e = T(-l, 0),
    X = Q(a[0]),
    Y = Q(a[1]),
    E = Q(e[0]),
    F = Q(e[1]),
    rel = (p: Pt, x: number, y: number) => nums(Q(p[0]) - x, Q(p[1]) - y);
  return `M${nums(X, Y)}c${rel(T(l * 0.4, -w * 1.2), X, Y)} ${rel(T(-l * q, -w * 1.25), X, Y)} ${nums(E - X, F - Y)}c${rel(T(-l * q, w * 1.25), E, F)} ${rel(T(l * 0.4, w * 1.2), E, F)} ${nums(X - E, Y - F)}`;
}
/** The points that a string round all of them would touch. */
function hull(pts: readonly Pt[]): Pt[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    turn = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = (q: Pt[]) => {
      const o: Pt[] = [];
      for (const z of q) {
        while (o.length > 1 && turn(o[o.length - 2], o[o.length - 1], z) <= 0) o.pop();
        o.push(z);
      }
      return o.slice(0, -1);
    };
  return half(p).concat(half(p.reverse()));
}
/** The same points further down, where the front side or the shadow ends. */
const down = (p: readonly Pt[], h: number, dx = 0) => p.map((q): Pt => [q[0] + dx, q[1] + h]);
/** The outline of a flat-topped piece and its front side together. */
const swept = (p: readonly Pt[], h: number, q?: number) => poly(hull(p.concat(down(p, h))), q);
/** n places spread evenly over an ellipse, shaken a little: a ring for a few, the turn of a sunflower's seeds for many. */
function spread(r: Rand, n: number, x: number, y: number, rx: number, ry = rx, rot = 0, shake = 0.4): Pt[] {
  const o: Pt[] = [],
    T = place(x, y, rot),
    a = r() * TAU,
    j = shake / sqrt(n),
    few = n < 8,
    ring = n > 5 ? n - 1 : n;
  for (let i = 0; i < n; i++) {
    const q = few ? (n === 1 || i >= ring ? 0 : n < 3 ? 0.55 : n < 6 ? 0.66 : 0.76) : sqrt((i + 0.5) / n),
      t = a + (few ? (i / ring) * TAU : i * 2.399963);
    o.push(T((cos(t) * q + r.a(-j, j)) * rx, (sin(t) * q + r.a(-j, j)) * ry));
  }
  return o;
}
/**
 * Pieces that lie over one another, from the back to the front in k rows. make(p, i) gives one path for each tone, and a
 * row becomes one element a tone, so thirty beans are nine elements and not ninety.
 */
function rows<T extends readonly number[]>(pts: readonly T[], k: number, tones: readonly Tone[], make: (p: T, i: number) => string[]): string {
  const p = pts.slice().sort((a, b) => a[1] - b[1]),
    size = max(1, ceil(p.length / (tiny ? min(k, 2) : k)));
  let s = '';
  for (let j = 0; j < p.length; j += size) {
    const d = tones.map(() => '');
    for (let i = j; i < min(p.length, j + size); i++) make(p[i], i).forEach((x, n) => (d[n] += x));
    tones.forEach((c, n) => (s += typeof c === 'string' ? P(c, d[n]) : S(c[0], c[1], d[n])));
  }
  return s;
}

/** Places for n pieces of one size, in shares of that size: in rows, the longest in the middle. */
function tray(n: number): Pt[] {
  const m = round(sqrt(n)),
    middle = (m - 1) / 2,
    longer = Array.from({ length: m }, (_, j) => j).sort((a, b) => abs(a - middle) - abs(b - middle)).slice(0, n % m),
    out: Pt[] = [];
  let before = 0,
    shift = 0;
  for (let j = 0; j < m; j++) {
    const c = floor(n / m) + (longer.includes(j) ? 1 : 0);
    // Rows of one length stand a little to the side of each other: nobody sets food out in columns.
    shift = c === before ? (shift > 0 ? -0.48 : 0.48) : 0;
    before = c;
    for (let i = 0; i < c; i++) out.push([(i - (c - 1) / 2) * 1.93 + shift, (j - middle) * 1.76]);
  }
  return out;
}
/** Where the pieces of something counted lie, and how large one of them is: in shares of the size of all of them. */
interface Laid {
  z: number;
  at: readonly Pt[];
}
/** The places made by hand for n pieces, or rows in which they share the room. `z`: how large a single one would be. */
function laid(n: number, byHand: Record<number, Laid>, z: number): Laid {
  const one = z / sqrt(n);
  return byHand[n] ?? { z: one, at: tray(n).map((p): Pt => [p[0] * one, p[1] * one]) };
}

// ---------- the plate, the bowl, the glass ----------
const SHADE = 'var(--psh)';
/** The middle of the plate. */
const PX = 120,
  PY = 115;
const PLATE = '<circle cx="240" cy="242" r="218" fill="var(--pl3)"/><circle cx="240" cy="230" r="218" fill="var(--pl1)"/><circle cx="240" cy="233" r="184" fill="var(--pl2)"/>';
const BOWL = ['#424643', '#737A75', '#303331'];
const arc = (r: number, big: 0 | 1, dx: number, dy: number, turn: 0 | 1 = 1) => `a${Q(r)} ${Q(r)} 0 ${big} ${turn} ${nums(dx, dy)}`;
/** A bowl: what is in it lies a little under the rim, so the far wall shows. */
function bowl(x: number, y: number, R: number, ground: string, fill: Surface): string {
  const b = R * 0.74,
    h = R * 0.46,
    co = (R - b) / h,
    si = sqrt(1 - co * co),
    ri = R - 2.9,
    e = R * 0.17,
    cw = sqrt(ri * ri - (e * e) / 4),
    w = Q(x + cw) - Q(x - cw),
    foot = Q(x + b * si) - Q(x - b * si);
  return (
    P(SHADE, dot(x + R * 0.2, y + h + R * 0.02, R * 0.9)) +
    P(BOWL[0], `M${nums(Q(x - R * si), Q(y + R * co))}L${nums(Q(x - b * si), Q(y + h + b * co))}${arc(b, 0, foot, 0, 0)}L${nums(Q(x + R * si), Q(y + R * co))}z`) +
    P(BOWL[1], dot(x, y, R)) +
    P(BOWL[2], dot(x, y, ri)) +
    P(ground, `M${nums(Q(x - cw), Q(y + e / 2))}${arc(ri, 0, w, 0)}${arc(ri, 0, -w, 0)}z`) +
    fill(x, y + e * 0.62, ri - e * 0.42)
  );
}
/** The outline of a glass from its rim down to its foot. */
function cone(x: number, y: number, R: number, b: number, h: number): string {
  const co = (R - b) / h,
    si = sqrt(1 - co * co);
  return `M${nums(Q(x - R * si), Q(y + R * co))}${arc(R, 1, Q(x + R * si) - Q(x - R * si), 0)}L${nums(Q(x + b * si), Q(y + h + b * co))}${arc(b, 0, Q(x - b * si) - Q(x + b * si), 0)}z`;
}
/** The shadow of a glass lies on the plate to the right of its foot, under whatever stands there. */
function glassShade(x: number, y: number, R: number): string {
  const f = y + R * 2.72,
    b = R * 0.74;
  let u = x + R * 1.15,
    v = f + R * 0.16;
  const l = dist(u - PX, v - PY),
    k = min(1, (107 - b) / l);
  u = PX + (u - PX) * k;
  v = PY + (v - PY) * k;
  return S(SHADE, b * 2, line([x + R * 0.1, f + 2], [u, v]));
}
/** A glass of something. c: its top, its side, the bubbles on it. */
function glass(r: Rand, x: number, y: number, R: number, c: Colours): string {
  const h = R * 2.72,
    b = R * 0.72,
    e = R * 0.46,
    k = R * 0.92;
  return (
    P('#A7B3AD', cone(x, y, R, b, h), ' opacity=".4"') +
    P(c[1], cone(x, y + e, k, b * 0.85, h - e - 2.5)) +
    P(c[0], dot(x, y + e, k)) +
    pins(c[2], 5, spread(r, tiny ? 4 : 6, x, y + e, k * 0.72)) +
    (tiny ? '' : pins(c[2], 2.6, spread(r, 9, x, y + e, k * 0.84))) +
    `<circle cx="${Q(x)}" cy="${Q(y)}" r="${Q(R - 1.1)}" stroke="#C6D0CA" stroke-width="4.4" opacity=".85"/>`
  );
}

// ---------- food colours: a top, a side and marks of each, all a little dusty ----------
interface Bread {
  edge: string;
  base: string;
  light: string;
  toast: string;
  char: string;
  /** Green of leaves in the dough. */
  fleck?: string;
  /** The holes of a batter. */
  pores?: string;
}
const WHEAT: Bread = { edge: '#B48753', base: '#D9B57F', light: '#E7C998', toast: '#C99C63', char: '#95613A' };
const CORN: Bread = { edge: '#B27F2B', base: '#E0B251', light: '#ECC872', toast: '#C98F36', char: '#8F5A26' };
const GRAIN: Bread = { edge: '#7F5B39', base: '#B48A5B', light: '#C49F70', toast: '#9A6E43', char: '#6A4529' };
const METHI: Bread = { edge: '#94712F', base: '#C9A552', light: '#D8B869', toast: '#AE8439', char: '#7A5426', fleck: '#5E7A35' };
const CRISP: Bread = { edge: '#B98F4F', base: '#E2C587', light: '#ECD5A0', toast: '#C99F5C', char: '#9C6B38' };
const LACE: Bread = { edge: '#94744A', base: '#CBB189', light: '#D9C3A0', toast: '#B3946A', char: '#8E6A42', pores: '#A98A60' };
const RAVA: Bread = { edge: '#A87B3E', base: '#E3C587', light: '#EED7A3', toast: '#CFA45C', char: '#A06F36', pores: '#B98C4C' };
const LEAF = ['#334620', '#46602B', '#5D7C38', '#77954A', '#A9C077'];
const MUSTARD = ['#3D4A1C', '#566826', '#708533', '#8B9E47', '#B9C67A'];
const HERB = '#62843A',
  SEED = '#3B2A1C';

const FAN: readonly Pt[] = [[-1, 0.08], [-0.35, -0.3], [-0.42, -0.86], [0.12, -0.98], [0.3, -0.5], [0.82, -0.46], [1, 0.02], [0.78, 0.46], [0.28, 0.5], [0.08, 0.98], [-0.46, 0.84], [-0.35, 0.3]];
/** A coriander leaf: a fan of three lobes on a short stalk. */
function sprig(r: Rand, x: number, y: number, z: number): string {
  const T = place(x, y, r() * TAU);
  return curve(FAN.map((q) => T(q[0] * z, q[1] * z)), 0.18);
}
const herbs = (r: Rand, n: number, x: number, y: number, rx: number, ry = rx, z = 4.4) => P(HERB, spread(r, n, x, y, rx, ry).map((p) => sprig(r, p[0], p[1], r.a(z * 0.85, z * 1.15))).join(''));
/** Short strokes in every direction: cumin, coconut. */
const flecks = (r: Rand, n: number, x: number, y: number, rx: number, ry: number, l: number, rot = 0) =>
  spread(r, n, x, y, rx, ry, rot, 0.6)
    .map((p) => {
      const t = r() * TAU,
        u = cos(t) * l,
        v = sin(t) * l;
      return line([p[0] - u, p[1] - v], [p[0] + u, p[1] + v]);
    })
    .join('');

// ---------- breads ----------
interface Round {
  /** How thick it is, and how uneven its edge. */
  th?: number;
  w?: number;
}
/** One round of bread. `under` is one that lies under another: only its edge shows. */
function round1(r: Rand, x: number, y: number, R: number, c: Bread, under: boolean, o: Round): string {
  const th = o.th || 2.4,
    p = ringPts(r, x, y, R, R, o.w || 0.018, 12, 0);
  let s = P(tiny && under ? c.char : SHADE, curve(down(p, th + (tiny && under ? 1 : 3), 1.5))) + (tiny && under ? '' : P(c.edge, curve(down(p, th)))) + P(c.base, curve(p)),
    a = '',
    b = '';
  if (tiny && under) return s;
  if (!under) s += P(c.light, blob(r, x - R * 0.06, y - R * 0.08, R * 0.82, R * 0.8, 0.09, 11, r() * 3));
  spread(r, under ? 9 : 17, x, y, R * (under ? 0.94 : 0.92), undefined, 0, 1).forEach((p, i) => {
    const z = [0.15, 0.06, 0.09, 0.045, 0.11, 0.05, 0.075][i % 7] * r.a(0.85, 1.15) * R,
      t = r() * 3;
    if (dist(p[0] - x, p[1] - y) > R * 0.92) return;
    a += under || z < R * 0.07 ? oval(p[0], p[1], z, z * 0.66, t) : blob(r, p[0], p[1], z, z * r.a(0.5, 0.85), 0.26, 7, t);
    // The brownest are small and lie to one side of their patch.
    if (i % 7 === 0 || i % 7 === 3) b += oval(p[0] + z * r.a(-0.5, 0.5), p[1] + z * r.a(-0.3, 0.4), R * r.a(0.03, 0.05), R * r.a(0.018, 0.028), t);
  });
  s += P(c.toast, a) + P(c.char, b);
  if (c.fleck) s += P(c.fleck, spread(r, under ? 8 : 16, x, y, R * 0.88).map((p) => oval(p[0], p[1], r.a(1.4, 2.4), 1, r() * 3)).join(''));
  if (c.pores) s += pins(c.pores, 1.8, spread(r, under ? 14 : 40, x, y, R * 0.92));
  return s;
}
/** How far each bread stands out from the one under it, in shares of its size. More than eight lie closer, or they would not stay on the plate. */
const GAP = (n: number) => (n > 8 ? 1.89 / (n - 1) : n > 3 ? 0.27 : n > 2 ? 0.33 : 0.44);
/** n rounds of bread, each showing its edge under the next. */
const breads: Shape<Round & { c: Bread }> = (r, x, y, R, o) => {
  const n = o.n || 1,
    t = o.t ?? 0.42;
  let s = '';
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * GAP(n) * R;
    s += round1(r, x + cos(t) * u, y + sin(t) * u, R, o.c, i < n - 1, o);
  }
  return s;
};
type Pancake = Pick<Bread, 'edge' | 'base' | 'toast' | 'char'> & { crisp: string; fleck: string };
interface Fold {
  c: Pancake;
  th?: number;
  /** Paneer crumbled over it. */
  crumb?: boolean;
}
/** A thin pancake folded in half: the round edge away from the fold, brown where the pan was hottest. */
function folded(r: Rand, x: number, y: number, R: number, t: number, o: Fold, under: boolean): string {
  const T = place(x, y, t),
    c = o.c,
    sd = r() * 6,
    th = o.th || 4,
    half = (k: number, h: number) => {
      const p: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = -PI / 2 + (i / 8) * PI,
          q = R * k * (1 + 0.02 * sin(i * 2.4 + sd));
        p.push(T(cos(a) * q * 0.98, sin(a) * q));
      }
      p.push(T(-R * 0.045, R * 0.5), T(-R * 0.06, -R * 0.45));
      return curve(down(p, h), 0.15);
    },
    inside = (n: number) => spread(r, n, R * 0.44, 0, R * 0.36, R * 0.64).map((p) => T(p[0], p[1]));
  let a = '',
    b = '';
  inside(under ? 5 : 9).forEach((p, i) => {
    const z = R * (i % 2 ? r.a(0.1, 0.17) : r.a(0.05, 0.08));
    a += blob(r, p[0], p[1], z, z * 0.7, 0.22, 6, r() * 3);
    if (i % 3 !== 2) b += oval(p[0] + 1, p[1], z * 0.45, z * 0.3, r() * 3);
  });
  let s = P(SHADE, half(1.02, th + 3)) + P(c.edge, half(1.03, th)) + P(c.crisp, half(1.03, 0)) + P(c.base, half(0.96, -0.6)) + P(c.toast, a) + P(c.char, b) + P(c.fleck, inside(under ? 5 : 9).map((p) => oval(p[0], p[1], r.a(1.5, 2.5), r.a(0.9, 1.3), r() * 3)).join(''));
  if (o.crumb) {
    let w = '',
      v = '';
    for (let i = 0; i < 12; i++) {
      const z = T(r.a(-0.12, 0.05) * R, r.a(-0.8, 0.8) * R),
        l = r.a(2.6, 4.2),
        m = r.a(2, 3),
        g = r() * 3;
      v += oval(z[0], z[1] + 1.6, l, m, g);
      w += oval(z[0], z[1], l, m, g);
    }
    s += P('#D5C095', v) + P('#FBF3DF', w);
  }
  return s;
}
const folds: Shape<Fold> = (r, x, y, R, o) => {
  const n = o.n || 1,
    t = o.t ?? -0.35,
    gap = n > 8 ? 2.52 / (n - 1) : n > 3 ? 0.36 : n > 2 ? 0.42 : 0.5;
  let s = '';
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * R * gap - R * 0.36;
    s += folded(r, x + cos(t) * u, y + sin(t) * u, R, t + r.a(-0.07, 0.07), o, n > 2 && i < n - 1);
  }
  return s;
};
/** A masala dosa: rolled long, the rings of the batter across it, its filling at both ends. */
const dosa: Shape = (r, x, y, R, o) => {
  const t = o.t ?? -0.3,
    L = R * 1.5,
    W = R * 0.4,
    T = place(x, y, t),
    body = (k: number, h: number, dx = 0) => {
      const p: Pt[] = [];
      for (let i = 0; i <= 6; i++) p.push(T(-L + (L * i) / 3, -W * k * (0.9 + 0.024 * i + 0.03 * sin(i * 2))));
      for (let i = 6; i >= 0; i--) p.push(T(-L + (L * i) / 3 + (i === 6 ? -W * 0.25 : i === 0 ? W * 0.25 : 0), W * k * (0.9 + 0.024 * i + 0.03 * cos(i * 2))));
      return curve(down(p, h, dx), 0.13);
    };
  let rings = '',
    brown = '',
    crumb = '',
    side = '';
  for (let i = 0; i < 15; i++) {
    const u = -L * 0.93 + (L * 1.86 * i) / 14 + r.a(-2, 2),
      d = bow(T(u - 4, -W * r.a(0.6, 0.86)), T(u + r.a(4, 8), 0), T(u - 4, W * r.a(0.5, 0.86)));
    if (i % 3 === 1) brown += d;
    else rings += d;
  }
  const lit: Pt[] = [],
    seam: Pt[] = [];
  for (let i = 0; i <= 5; i++) {
    lit.push(T(-L * 0.86 + (L * 1.7 * i) / 5, -W * (0.5 + 0.06 * sin(i * 1.9))));
    seam.push(T(-L * 0.97 + (L * 1.93 * i) / 5, W * (0.62 - 0.064 * i + 0.05 * sin(i * 1.7))));
  }
  for (const e of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const z = T(e * (L + r.a(-1, 8)), r.a(-0.62, 0.62) * W),
        l = r.a(2.6, 4.6),
        g = r() * 3;
      side += oval(z[0], z[1] + 3, l, l * 0.75, g);
      crumb += oval(z[0], z[1], l, l * 0.75, g);
    }
  return (
    P(SHADE, body(1.02, 12, 2)) + P('#BF9746', side) + P('#F6E3B0', crumb) + P('#A8692A', body(1, 7)) + P('#DB9F46', body(1, 0)) +
    S('#EDC47A', W * 0.3, curve(lit, 1 / 6, true)) + S('#CB8D3E', 2.4, rings) + S('#A9682C', 3, brown) + S('#B97730', 2, curve(seam, 1 / 6, true))
  );
};

// ---------- pieces on a plate ----------
/** Where idlis lie, in shares of the size of one, and how large one is in shares of all of them. */
const IDLIS: Record<number, Laid> = {
  3: { z: 0.47, at: [[-0.98, -0.62], [1, -0.74], [0.08, 1]] },
  4: { z: 0.45, at: [[-0.98, -0.98], [1, -0.86], [-0.94, 0.9], [1.04, 1.02]] },
  5: { z: 0.36, at: [[-0.98, -1.55], [0.98, -1.6], [-1.9, 0.1], [0, 0.06], [1.9, 0.08]] },
  6: { z: 0.36, at: [[-0.98, -1.55], [0.98, -1.6], [-1.9, 0.1], [0, 0.06], [1.9, 0.08], [-0.9, 1.72]] },
};
/** Steamed rice cakes: a soft side below a domed top. c: top, side, light, and for some a seed and a leaf in them. */
const idlis: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const n = o.n || 4,
    { z: share, at } = IDLIS[n] ?? { z: 0.88 / sqrt(n), at: tray(n) },
    z = R * share,
    c = o.c,
    tones: Tone[] = [SHADE, c[1], c[0], c[2]];
  if (c[3]) tones.push([c[3], 2], c[4]);
  return rows(at.map((p): Pt => [x + p[0] * z + r.a(-1.4, 1.4), y - 3 + p[1] * z * 0.88 + r.a(-1.4, 1.4)]), n > 4 ? 3 : 2, tones, (p) => {
    const q = ringPts(r, p[0], p[1], z, z * 0.95, 0.014, 10, 0),
      out = [curve(down(q, 11, 3)), curve(down(q, 8)) + curve(down(q, 4)), curve(q), blob(r, p[0] - z * 0.12, p[1] - z * 0.14, z * 0.68, z * 0.62, 0.05)];
    if (c[3]) {
      const k = spread(r, 12, p[0], p[1], z * 0.8);
      out.push(k.slice(4).map(pin).join(''), k.slice(0, 4).map((q) => oval(q[0], q[1], 2.2, 1, r() * 3)).join(''));
    }
    return out;
  });
};
/** Squares cut from one slab, steamed and full of holes. c: top, side, hole, seed, leaf. */
const squares: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const n = o.n || 4,
    cols = n > 4 ? 3 : 2,
    z = R * (n > 4 ? 0.56 : 0.76),
    t = o.t ?? -0.2,
    T = place(x, y - 4, t),
    c = o.c,
    ps: Pt[] = [];
  for (let i = 0; i < n; i++) ps.push(T(((i % cols) - (cols - 1) / 2) * (z + 2.5) + r.a(-1, 1), (floor(i / cols) - (ceil(n / cols) - 1) / 2) * (z + 6)));
  return rows(ps, ceil(n / cols), [SHADE, c[1], c[0], [c[2], 2], [c[3], 2.5], c[4]], (p) => {
    const U = place(p[0], p[1], t + r.a(-0.06, 0.06)),
      h = z / 2,
      sq = [U(-h, -h), U(h, -h), U(h, h), U(-h, h)],
      at = (n: number, k: number) => spread(r, n, p[0], p[1], h * k);
    return [swept(down(sq, 6, 4), 8, 2), swept(sq, 11, 2.4), poly(sq, 2.6), at(tiny ? 8 : 15, 1.05).map(pin).join(''), at(4, 0.95).map(pin).join(''), at(tiny ? 1 : 2, 0.6).map((k) => sprig(r, k[0], k[1], 4.6)).join('')];
  });
};
/** The four corners of a cube's top. */
function top4(r: Rand, x: number, y: number, z: number, t = r() * TAU): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const a = t + (i * TAU) / 4 + r.a(-0.09, 0.09);
    p.push([x + cos(a) * z * 0.71, y + sin(a) * z * 0.68]);
  }
  return p;
}
/** Cubes in a loose heap: paneer, tofu, potato, pumpkin. c: top, side. z: how large one is, h: how high. */
const cubes: Shape<{ c: Colours; z?: number; h?: number }> = (r, x, y, R, o) => {
  const z = o.z || max(13, R * 0.42),
    h = o.h || z * 0.42,
    n = o.n || max(4, round((R * R * 1.95) / (z * z))),
    c = o.c;
  return rows(spread(r, n, x, y - 2, R - z * 0.52, (R - z * 0.5) * 0.88, o.rot || 0, 0.22), ceil(n / 3), [SHADE, c[1], c[0]], (p) => {
    const q = top4(r, p[0], p[1], z);
    return [swept(down(q, h * 0.7, 3), h * 0.7, 2), swept(q, h, 2), poly(q, 2.2)];
  });
};
/** On skewers, straight from the grill. c: top, side, char, light. */
const skewers: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const t = o.t ?? -0.38,
    T = place(x, y - 2, t),
    z = R * 0.42,
    c = o.c;
  let s = '';
  for (const v of [-0.45, 0.47]) {
    const ps: Pt[] = [];
    for (let i = 0; i < 4; i++) ps.push(T((i - 1.5) * z * 1.04 + v * 8, v * R + r.a(-1, 1)));
    const a = T(-2.5 * z + v * 8, v * R),
      b = T(2.7 * z + v * 8, v * R);
    s += S(SHADE, 2.6, line([a[0] + 2, a[1] + 6], [b[0] + 2, b[1] + 6])) + S('#B7925E', 2.4, line(a, b));
    s += rows(ps, 1, [SHADE, c[1], c[0], c[3], c[2]], (p) => {
      const q = top4(r, p[0], p[1], z * 1.02, t + PI / 4 + r.a(-0.12, 0.12)),
        U = place(p[0], p[1], t + PI / 2 + r.a(-0.15, 0.15));
      let m = '';
      for (const k of [-0.24, 0.12]) m += cut([U(-z * 0.36, z * k), U(z * 0.36, z * (k + 0.02)), U(z * 0.34, z * (k + 0.13)), U(-z * 0.33, z * (k + 0.1))]);
      return [swept(down(q, 4, 3), 4, 2), swept(q, z * 0.36, 2.4), poly(q, 2.8), blob(r, p[0] - z * 0.06, p[1] - z * 0.1, z * 0.32, z * 0.26, 0.15, 7), m];
    });
  }
  return s;
};
/** Slabs of paneer browned on the griddle. */
const slabs: Shape = (r, x, y, R, o) => {
  const t = o.t ?? -0.35,
    N = place(x, y - 3, 0),
    l = R * 0.47,
    w = R * 0.33;
  return rows([[-0.48, -0.56], [0.5, -0.5], [-0.5, 0.2], [0.5, 0.26], [0, 0.82]].map((p) => N(p[0] * R + r.a(-2, 2), p[1] * R * 0.92)), 3, [SHADE, '#B9823F', '#EBC68A', '#C98A3E', '#8E5522'], (p) => {
    const g = t * 0.5 + r.a(-0.2, 0.2),
      T = place(p[0], p[1], g),
      q = [T(-l, -w), T(l, -w), T(l, w), T(-l, w)];
    let a = '',
      b = '';
    spread(r, 6, 0, 0, l * 0.8, w * 0.74).forEach((k, i) => {
      const z = T(k[0], k[1]);
      a += blob(r, z[0], z[1], r.a(4, 7.4), r.a(2.6, 4.6), 0.2, 6, g + r.a(-0.5, 0.5));
      if (i % 2) b += oval(z[0], z[1], r.a(1.6, 3), r.a(1.1, 1.8), g);
    });
    return [swept(down(q, 5, 3), 4, 2.4), swept(q, 6.4, 2.6), poly(q, 3.4), a, b];
  });
};
/** Flat cakes from the pan. c: top, side, char, light. */
const cakes: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const c = o.c,
    z = R * 0.46;
  return rows([[-0.5, -0.5], [0.52, -0.54], [-0.46, 0.44], [0.56, 0.4]].map((p): Pt => [x + p[0] * R, y - 2 + p[1] * R]), 2, [SHADE, c[1], c[0], c[3], c[2]], (p) => {
    const q = ringPts(r, p[0], p[1], z, z * 0.92, 0.04, 10, 0);
    return [curve(down(q, 9, 3)), curve(down(q, 5.5)), curve(q), blob(r, p[0] - 2, p[1] - 2.5, z * 0.62, z * 0.52, 0.12, 8), spread(r, 5, p[0], p[1], z * 0.8).map((k) => blob(r, k[0], k[1], r.a(2.4, 4.6), r.a(1.6, 3), 0.2, 6, r() * 3)).join('')];
  });
};

// ---------- heaps ----------
/** The ground of a heap: its shadow, its side and its top. c: side, top; without them there is only the shadow. */
function mound(r: Rand, x: number, y: number, rx: number, ry: number, rot: number, c?: Colours, w = 0.05, h = 4.5): string {
  const p = ringPts(r, x, y, rx, ry, w, 14, rot);
  return P(SHADE, curve(down(p, h + 4, 3))) + (c ? P(c[0], curve(down(p, h))) + P(c[1], curve(p)) : '');
}
const RICE = ['#C6BA9C', '#EFE7D4', '#FDF9EE', '#DACFB7'];
/** Rice: a soft heap with its grains lying along the edge, light where the heap faces the light. c: side, ground, lit grain, grain. */
const rice: Shape<{ c?: Colours; add?: Topping }> = (r, x, y, R, o) => {
  const c = o.c || RICE,
    rx = R * 1.05,
    ry = R * 0.92,
    rot = o.rot || 0,
    T = place(x, y, rot),
    m = tiny ? 22 : 44,
    grain = (p: Pt, g: number, l: number, h = 0) => line([p[0] - cos(g) * l, p[1] - sin(g) * l + h], [p[0] + cos(g) * l, p[1] + sin(g) * l + h]);
  let side = '',
    edge = '',
    lit = '',
    rest = '';
  for (let i = 0; i < m; i++) {
    const t = (i / m) * TAU + r.a(-0.05, 0.05),
      p = T(cos(t) * rx * r.a(0.94, 0.985), sin(t) * ry * r.a(0.94, 0.985)),
      g = rot + atan2(cos(t) * ry, -sin(t) * rx) + r.a(-0.42, 0.42),
      l = r.a(1.6, 2.6);
    edge += grain(p, g, l);
    if (sin(t) > 0.1) side += grain(p, g, l, 5);
  }
  spread(r, round((R * R) / (tiny ? 62 : 25)), x, y, rx * 0.95, ry * 0.93, rot, 0.6).forEach((p) => {
    const d = grain(p, r() * TAU, r.a(1.8, 2.7));
    if (-(p[0] - x) / rx - ((p[1] - y) / ry) * 1.15 + r.a(-0.9, 0.9) > -0.4) lit += d;
    else rest += d;
  });
  return mound(r, x, y, rx * 0.985, ry * 0.985, rot, c, 0.03, 5) + S(c[0], 2.9, side) + S(c[1], 2.9, edge) + S(c[3], 2.5, rest) + S(c[2], 2.6, lit) + (o.add ? o.add(r, x, y, rx * 0.86, ry * 0.84, rot) : '');
};
/** Leaves cooked down, folded over one another. c: from the darkest to the lightest, stems: the colour of thin red or pale ones. */
const greens: Shape<{ c?: Colours; stems?: string; add?: Topping }> = (r, x, y, R, o) => {
  const c = o.c || LEAF,
    rx = R * 1.1,
    ry = R * 0.88,
    rot = o.rot || 0,
    L = max(10, R * 0.3);
  const lay = (n: number, k: number, leaf: string, L: number, vein: string) => {
    let d = '',
      v = '',
      side = '';
    spread(r, n, x, y - 0.5, rx * k, ry * k, rot).forEach((p) => {
      const l = r.a(0.7, 1.2) * L,
        w = l * r.a(0.46, 0.66),
        T = place(p[0], p[1], r() * TAU),
        e = r.a(-0.25, 0.25) * w,
        q = [T(l, 0), T(l * 0.4, -w * 0.86), T(-l * 0.4, -w * 0.96), T(-l, e), T(-l * 0.4, w * 0.96), T(l * 0.45, w * 0.8)];
      d += curve(q, 0.19);
      side += curve(down(q, 1.8), 0.19);
      v += line(T(-l * 0.8, e * 0.7), T(l * 0.72, 0)) + (tiny ? '' : line(T(-l * 0.25, e * 0.5), T(l * 0.05, -w * 0.6)) + line(T(-l * 0.2, e * 0.5), T(l * 0.08, w * 0.6)));
    });
    return P(c[0], side) + P(leaf, d) + S(vein, 0.9, v);
  };
  let s = mound(r, x, y, rx * 0.93, ry * 0.92, rot, c, 0.06) + lay(tiny ? 9 : 15, 0.95, c[1], L * 1.05, c[2]) + lay(tiny ? 6 : 11, 0.78, c[2], L, c[3]) + (tiny ? '' : lay(5, 0.5, c[3], L * 0.86, c[4]));
  if (o.stems)
    s += S(o.stems, 1.7, spread(r, 8, x, y, rx * 0.72, ry * 0.7, rot).map((p) => {
      const T = place(p[0], p[1], r() * TAU),
        l = r.a(5, 9);
      return bow(T(-l, 0), T(0, r.a(-5, 5)), T(l, 0));
    }).join(''));
  return s + (o.add ? o.add(r, x, y, rx * 0.74, ry * 0.7, rot) : '');
};
/** Something crumbled: scrambled paneer or tofu, mince. c: side, ground, crumb, light crumb. z: how coarse it is. */
const crumbs: Shape<{ c: Colours; z?: number; add?: Topping }> = (r, x, y, R, o) => {
  const c = o.c,
    rx = R * 1.06,
    ry = R * 0.88,
    rot = o.rot || 0,
    z = o.z || 1,
    n = (R * R) / (z * z),
    m = tiny ? 14 : round(26 / z),
    T = place(x, y, rot),
    rim: Pt[] = [];
  // The edge first, so the heap has no smooth outline.
  for (let i = 0; i < m; i++) {
    const t = (i / m) * TAU + r.a(-0.1, 0.1);
    rim.push(T(cos(t) * rx * r.a(0.9, 1.02), sin(t) * ry * r.a(0.9, 1.02)));
  }
  const lay = (pts: readonly Pt[], top: string, lo: number, hi: number) => {
    let d = '',
      side = '';
    pts.forEach((p) => {
      const w = r.a(lo, hi) * z,
        t = r() * TAU,
        q: Pt[] = [];
      for (let i = 0; i < 5; i++) {
        const a = t + (i / 5) * TAU + r.a(-0.22, 0.22);
        q.push([p[0] + cos(a) * w * r.a(0.8, 1.2), p[1] + sin(a) * w * r.a(0.66, 1)]);
      }
      d += cut(q);
      side += cut(down(q, 2.4));
    });
    return P(c[0], side) + P(top, d);
  };
  return (
    mound(r, x, y, rx * 0.94, ry * 0.94, rot, c, 0.06) + lay(rim, c[1], 2.6, 4.6) + lay(spread(r, tiny ? 14 : round(n / 42), x, y - 1, rx * 0.96, ry * 0.95, rot, 0.6), c[2], 2.8, 4.8) + lay(spread(r, tiny ? 9 : round(n / 80), x, y - 1.5, rx * 0.84, ry * 0.82, rot, 0.6), c[3], 2.6, 4.8) +
    (o.add ? o.add(r, x, y, rx * 0.8, ry * 0.76, rot) : '')
  );
};
/** Fine grains cooked soft in one heap. c: side, ground, dark grain, light grain. */
const granules: Shape<{ c: Colours; add?: Topping }> = (r, x, y, R, o) => {
  const c = o.c,
    rx = R * 1.06,
    ry = R * 0.88,
    rot = o.rot || 0,
    n = round((R * R) / (tiny ? 40 : 12)),
    m = tiny ? 18 : 46,
    T = place(x, y, rot),
    rim: Pt[] = [];
  for (let i = 0; i < m; i++) rim.push(T(cos((i / m) * TAU) * rx * r.a(0.94, 1), sin((i / m) * TAU) * ry * r.a(0.94, 1)));
  return (
    mound(r, x, y, rx * 0.97, ry * 0.97, rot, c, 0.05) + pins(c[1], 3.8, rim) + pins(c[2], 2.1, spread(r, n, x, y, rx * 0.95, ry * 0.94, rot, 0.7)) + pins(c[3], 2.6, spread(r, round(n * 0.8), x - 1, y - 1.5, rx * 0.93, ry * 0.92, rot, 0.7)) +
    (o.add ? o.add(r, x, y, rx * 0.82, ry * 0.8, rot) : '')
  );
};
/** Rounds of one size in a heap: peas, roasted soya. c: side, top, light. z: how large one is. */
const balls: Shape<{ c: Colours; z: number }> = (r, x, y, R, o) => {
  const c = o.c,
    z = o.z,
    rx = R * 1.05,
    ry = R * 0.86;
  return (
    P(SHADE, blob(r, x + 3, y + 7, rx * 0.98, ry * 0.98, 0.06, 12)) + P(c[0], blob(r, x, y + 2, rx * 0.86, ry * 0.86, 0.06, 12)) +
    rows(spread(r, round((R * R * (tiny ? 1.5 : 2.3)) / (z * z)), x, y, rx - z * 0.8, ry - z * 0.7, 0, 0.5), 3, [[c[0], z * 2], [c[1], z * 2], [c[2], z * 0.72]], (p) => [pin([p[0], p[1] + z * 0.42]), pin(p), pin([p[0] - z * 0.3, p[1] - z * 0.34])])
  );
};
/** Flattened or puffed rice, with something in it. c: side, ground, dark flake, light flake. */
const flakes: Shape<{ c: Colours; add: Topping }> = (r, x, y, R, o) => {
  const c = o.c,
    rx = R * 1.06,
    ry = R * 0.88;
  return (
    mound(r, x, y, rx * 0.95, ry * 0.95, 0, c, 0.05) +
    rows(spread(r, tiny ? 24 : round((R * R) / 22), x, y - 1, rx * 0.97, ry * 0.95, 0, 0.7), 3, [c[0], c[2], c[3]], (p, i) => {
      const t = r() * TAU,
        l = r.a(3.2, 4.8),
        d = oval(p[0], p[1], l, l * 0.58, t);
      return [oval(p[0], p[1] + 1.6, l, l * 0.58, t), i % 3 ? d : '', i % 3 ? '' : d];
    }) +
    o.add(r, x, y, rx * 0.8, ry * 0.76, 0)
  );
};

// ---------- vegetables ----------
const LOBES: readonly Circle[] = [[0.06, -0.62, 0.36], [0.06, 0.62, 0.36], [-0.42, -0.42, 0.42], [-0.42, 0.42, 0.42], [-0.66, 0, 0.4], [-0.12, 0, 0.5]];
/** Florets: small rounded lobes on a pale stalk that forks. c: lobe side, lobe, lit lobe, stalk, stalk side, marks. */
const florets: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const c = o.c,
    z = max(12, R * 0.4),
    n = o.n || max(4, round((R * R * 1.25) / (z * z)));
  return rows(spread(r, n, x, y - 2, R * 1.06 - z * 0.62, R * 0.88 - z * 0.56, o.rot || 0, 0.25), ceil(n / 2), [SHADE, [c[4], z * 0.4], [c[3], z * 0.36], [c[3], z * 0.18], c[0], c[1], c[2], [c[5], 1.6]], (p) => {
    const q = z * r.a(0.88, 1.12),
      T = place(p[0], p[1], PI / 2 + r.a(-1.15, 1.15)),
      e = T(q * 0.98, 0),
      s = T(q * 0.2, 0),
      f = T(q * 0.6, 0);
    let side = '',
      top = '',
      lit = '';
    LOBES.forEach((k, i) => {
      const w = T(k[0] * q, k[1] * q),
        g = k[2] * q * r.a(0.92, 1.1);
      side += dot(w[0], w[1] + 3, g);
      top += dot(w[0], w[1], g);
      if (!tiny || i % 2) lit += dot(w[0] - g * 0.2, w[1] - g * 0.26, g * 0.62);
    });
    return [blob(r, p[0] + 3, p[1] + 8, q * 0.95, q * 0.85, 0.03), line([s[0], s[1] + 3], [e[0], e[1] + 3]), line(s, e), line(f, T(q * 0.14, -q * 0.5)) + line(f, T(q * 0.14, q * 0.5)), side, top, lit, tiny ? '' : spread(r, 26, ...T(-q * 0.22, 0), q * 0.78, undefined, 0, 0.9).map(pin).join('')];
  });
};
const lift = (p: Pt, dy: number): Pt => [p[0], p[1] + dy];
/** A line along a thing, bent by b. */
const stroke = (T: Place, l: number, b: number, dy = 0) => bow(lift(T(-l, 0), dy), lift(T(0, b), dy), lift(T(l, 0), dy));
/** A strip with square ends, bent by b. */
const strip = (T: Place, l: number, w: number, b: number, dy = 0) => {
  const h = lift(T(l, w), dy),
    n = lift(T(0, w + b), dy),
    k = lift(T(-l, w), dy);
  return `${bow(lift(T(-l, -w), dy), lift(T(0, -w + b), dy), lift(T(l, -w), dy))}L${pt(h)}q${nums(Q(n[0]) - Q(h[0]), Q(n[1]) - Q(h[1]), Q(k[0]) - Q(h[0]), Q(k[1]) - Q(h[1]))}z`;
};
/** Short sticks with round ends, heaped: beans. c: side, top, light. den: a smaller number puts more of them in the heap. */
const cutBeans: Shape<{ c?: Colours; w?: number; l?: number; den?: number; add?: Topping }> = (r, x, y, R, o) => {
  const c = o.c || ['#48642B', '#65873A', '#93AF5E'],
    w = o.w || 5,
    n = tiny ? 13 : round((R * R) / (o.den || 54)),
    rx = R * 1.05,
    ry = R * 0.84,
    rot = o.rot || 0;
  return (
    P(SHADE, blob(r, x + 3, y + 6, rx * 0.88, ry * 0.86, 0.07, 12, rot)) +
    P(c[0], blob(r, x, y + 2, rx * 0.8, ry * 0.8, 0.08, 12, rot)) +
    rows(spread(r, n, x, y, rx * 0.8, ry * 0.8, rot, 0.6), 3, [[c[0], w], [c[1], w], [c[2], 1.3]], (p) => {
      const T = place(p[0], p[1], rot - 0.5 + r.a(-0.75, 0.75)),
        l = r.a(0.8, 1.2) * (o.l || 9),
        b = r.a(-4, 4);
      return [stroke(T, l, b, 2.6), stroke(T, l, b), stroke(T, l * 0.72, b, -1.1)];
    }) +
    (o.add ? o.add(r, x, y, rx * 0.76, ry * 0.74, rot) : '')
  );
};
/** n long pieces lying the same way: okra, drumstick. make(p, turn) draws one. */
function lying(r: Rand, x: number, y: number, R: number, n: number, rot: number, loose: number, tones: readonly Tone[], make: (p: Pt, t: number) => string[]): string {
  const T = place(x, y - 1, rot),
    ps: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1) - 0.5) * 2;
    ps.push(T(r.a(-0.26, 0.26) * R * (1 - abs(v) * 0.4), v * R * 0.68));
  }
  return rows(ps, 3, tones, (p) => make(p, rot + r.a(-loose, loose)));
}
/** Okra, whole, with a few cut across; with `masala` slit and filled, and none cut. */
const okra: Shape<{ masala?: boolean }> = (r, x, y, R, o) => {
  const { masala } = o,
    w = max(4.4, R * 0.12);
  const s = lying(r, x, y, R, R > 38 ? 7 : 5, o.rot ?? -0.35, 0.12, [SHADE, '#3F5B27', '#64863A', masala ? ['#9A5426', w * 0.62] : ['#9DB765', 1.2], '#4A6A2C'], (p, t) => {
    const l = R * r.a(0.64, 0.76),
      T = place(p[0], p[1], t),
      b = r.a(-3, 3),
      q = [T(l, b * 0.8), T(l * 0.45, -w * 0.72 + b * 0.2), T(-l * 0.4, -w), T(-l * 0.92, -w * 0.72), T(-l * 0.92, w * 0.72), T(-l * 0.4, w), T(l * 0.45, w * 0.72 + b * 0.2)];
    return [curve(down(q, 5, 2), 0.17), curve(down(q, 3), 0.17), curve(q, 0.17), masala ? line(T(-l * 0.55, w * 0.1), T(l * 0.42, b * 0.4)) : line(T(-l * 0.8, -w * 0.36), T(l * 0.62, b * 0.5 - w * 0.12)), cut([T(-l * 0.88, -w * 0.62), T(-l * 1.12, -w * 0.3), T(-l * 1.12, w * 0.3), T(-l * 0.88, w * 0.62)])];
  });
  if (masala) return s + pins('#C98A4C', 1.7, spread(r, 16, x, y, R * 0.62, R * 0.6));
  // Cut across it has five sides and a ring of seeds.
  const z = max(5.6, R * 0.16);
  return s + rows(spread(r, 4, x + R * 0.14, y + R * 0.3, R * 0.6, R * 0.42), 1, ['#3F5B27', '#6E9040', '#D5DFAE', ['#F6F2DF', 2]], (p) => {
    const pent = (k: number, h: number) => {
      const q: Pt[] = [];
      for (let i = 0; i < 10; i++) {
        const a = p[0] + (i / 10) * TAU,
          m = z * k * (i % 2 ? 0.86 : 1.04);
        q.push([p[0] + cos(a) * m, p[1] + h + sin(a) * m * 0.95]);
      }
      return cut(q);
    };
    let seeds = '';
    for (let i = 0; i < 5; i++) seeds += pin([p[0] + cos(i * 1.256 + p[0]) * z * 0.36, p[1] + sin(i * 1.256 + p[0]) * z * 0.34]);
    return [pent(1, 3), pent(1, 0), pent(0.74, 0), seeds];
  });
};
const drumsticks: Shape = (r, x, y, R, o) =>
  lying(r, x, y, R, R > 38 ? 6 : 5, o.rot ?? -0.3, 0.1, [SHADE, '#55692F', '#7F9549', ['#A9BB72', 1.5], ['#5F7436', 1.2], '#D9DDB2', ['#8E9C58', 3]], (p, t) => {
    const l = R * r.a(0.66, 0.8),
      w = max(5, R * 0.13),
      T = place(p[0], p[1], t),
      q = [T(-l, -w), T(l, -w), T(l, w), T(-l, w)],
      e = T(l * 0.98, 0);
    return [poly(down(q, 6, 2), 3.4), poly(down(q, 4), 3.4), poly(q, 3.4), line(T(-l * 0.88, -w * 0.4), T(l * 0.84, -w * 0.4)), line(T(-l * 0.88, w * 0.36), T(l * 0.84, w * 0.36)), oval(e[0], e[1], w * 0.55, w * 0.94, t), pin(e)];
  });
/** Draws the top of one slice, z in size. */
type Face = (r: Rand, x: number, y: number, z: number) => string;
interface Slices {
  n: number;
  /** How large one slice is, and how thick. */
  z: number;
  h?: number;
  /** How many stand in a row; none: they lie in one bow. */
  grid?: number;
  /** Rind: top, side. */
  c: Colours;
  face: Face;
}
/** Round slices that lie over one another, in a bow or in rows. */
const slices: Shape<Slices> = (r, x, y, R, o) => {
  const { n, z, grid: g } = o,
    T = place(x, y, o.rot ?? -0.3),
    ps: Pt[] = [];
  for (let i = 0; i < n; i++) {
    if (g) {
      const j = floor(i / g);
      ps.push(T(((i % g) - (g - 1) / 2 + (j % 2 ? 0.4 : -0.1)) * z * 1.42 + r.a(-1.5, 1.5), (j - (ceil(n / g) - 1) / 2) * z * 1.24 + r.a(-1.5, 1.5)));
    } else {
      const u = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
      ps.push(T(u * (R - z * 0.7), (u * u - 0.5) * R * 0.24));
    }
  }
  ps.sort(g ? (a, b) => a[1] - b[1] : (a, b) => a[0] - b[0]);
  let s = '';
  for (const p of ps) {
    const q = ringPts(r, p[0], p[1], z, z * 0.96, 0.02, 10, 0);
    s += (tiny ? '' : P(SHADE, curve(down(q, 6, 2)))) + P(o.c[1], curve(down(q, o.h || 3.4))) + P(o.c[0], curve(q)) + o.face(r, p[0], p[1], z);
  }
  return s;
};
const tomatoFace: Face = (r, x, y, z) => {
  let g = '',
    s = '';
  const a0 = r() * TAU;
  for (let i = 0; i < 5; i++) {
    const a = a0 + (i / 5) * TAU,
      T = place(x + cos(a) * z * 0.5, y + sin(a) * z * 0.48, a);
    g += curve([T(-z * 0.2, 0), T(z * 0.06, -z * 0.2), T(z * 0.26, -z * 0.1), T(z * 0.26, z * 0.1), T(z * 0.06, z * 0.2)], 0.19);
    if (!tiny) for (const k of [-0.09, 0.09]) s += pin(T(z * 0.08, z * k));
  }
  return P('#DE6545', dot(x, y, z * 0.88)) + P('#EE9A5B', g) + S('#F8E3AE', 2, s);
};
const cucumberFace: Face = (r, x, y, z) => {
  let s = '';
  const a0 = r() * TAU;
  for (let i = 0; i < 9; i++) {
    const a = a0 + (i / 9) * TAU;
    s += line([x + cos(a) * z * 0.34, y + sin(a) * z * 0.33], [x + cos(a) * z * 0.52, y + sin(a) * z * 0.5]);
  }
  return P('#D9E7B9', dot(x, y, z * 0.87)) + (tiny ? '' : P('#EBF2D5', dot(x, y, z * 0.6)) + S('#BACB90', 1.6, s));
};
const gourdFace: Face = (r, x, y, z) => P('#DCE5B4', dot(x, y, z * 0.83)) + (tiny ? '' : P('#EBF0CE', blob(r, x, y, z * 0.54, z * 0.5, 0.05, 8))) + pins('#B4C284', 2, spread(r, 6, x, y, z * 0.5));
const lotusFace: Face = (r, x, y, z) => {
  let s = pin([x, y]);
  const a0 = r() * TAU;
  for (let i = 0; i < 8; i++) s += pin([x + cos(a0 + (i / 8) * TAU) * z * 0.54, y + sin(a0 + (i / 8) * TAU) * z * 0.52]);
  return P('#E3C28D', dot(x, y, z * 0.85)) + S('#8B5A30', z * 0.27, s);
};
/** Bitter gourd cut across: bumpy rings. */
const karela: Shape = (r, x, y, R) => {
  const z = R * 0.38;
  return rows(spread(r, 6, x, y - 1, R - z * 0.7, R * 0.88 - z * 0.7, 0, 0.2), 3, [SHADE, '#4B682C', '#7D9C48', '#DDE4B2', '#C4CF90', ['#EFE9C9', 3]], (p) => {
    const q: Pt[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU,
        m = z * (i % 2 ? 0.9 : 1.07);
      q.push([p[0] + cos(a) * m, p[1] + sin(a) * m * 0.95]);
    }
    return [curve(down(q, 6, 2)), curve(down(q, 3.6)), curve(q), dot(p[0], p[1], z * 0.72), blob(r, p[0], p[1], z * 0.44, z * 0.42, 0.06, 8), spread(r, 5, p[0], p[1], z * 0.36).map(pin).join('')];
  });
};
/** Capsicum cut across: hollow, with three or four lobes. */
const capsicum: Shape = (r, x, y, R) => {
  const n = R > 31 ? 4 : 3,
    z = R * 0.48,
    ps: Pt[] = n === 3 ? [[x - z * 0.74, y - z * 0.36], [x + z * 0.7, y - z * 0.52], [x + z * 0.08, y + z * 0.74]] : [[x - z * 0.95, y - z * 0.55], [x + z * 0.5, y - z * 0.8], [x - z * 0.35, y + z * 0.62], [x + z * 1.05, y + z * 0.4]];
  return rows(ps, n, [[SHADE, 6], ['#456B2A', 6.4], ['#6A9A3B', 6], ['#B4D07E', 1.7], ['#D3E3AA', 2.2]], (p) => {
    const k = r() > 0.5 ? 4 : 3,
      t = r() * TAU,
      ring = (m: number, h: number, dx = 0) => {
        const q: Pt[] = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU,
            w = z * m * (0.86 + 0.13 * cos(k * a));
          q.push([p[0] + dx + cos(a + t) * w, p[1] + h + sin(a + t) * w * 0.93]);
        }
        return curve(q);
      };
    let rib = '';
    for (let i = 0; i < k; i++) {
      const a = t + ((i + 0.5) / k) * TAU;
      rib += line([p[0] + cos(a) * z * 0.62, p[1] + sin(a) * z * 0.58], [p[0] + cos(a) * z * 0.34, p[1] + sin(a) * z * 0.32]);
    }
    return tiny ? ['', ring(1, 3), ring(1, 0), ring(0.86, 0.2), ''] : [ring(1, 6, 2), ring(1, 3), ring(1, 0), ring(0.86, 0.2), rib];
  });
};
interface Strips {
  /** Side and top of each kind of strip, and the light along its edge. */
  c: readonly Colours[];
  e?: string;
  /** A sauce they lie in: side, top. */
  sauce?: Colours;
  /** Half the width and half the length of one, how far it bends and how thick it is. */
  w: number;
  l: number;
  bend?: number;
  h?: number;
  /** A smaller number puts more of them in the heap; `n` says how many. */
  den?: number;
  add?: Topping;
}
/** Strips with square ends, heaped: cooked capsicum, cabbage, vegetables cut long. */
const strips: Shape<Strips> = (r, x, y, R, o) => {
  const rx = R * 1.05,
    ry = R * 0.86,
    rot = o.rot || 0,
    full = o.n || round((R * R) / (o.den || 34)),
    n = tiny ? min(16, full) : full,
    k = o.c.length,
    tones: Tone[] = o.c.flat();
  if (o.e) tones.push([o.e, 1.3]);
  return (
    mound(r, x, y, rx, ry, rot, o.sauce) +
    rows(spread(r, n, x, y, rx * 0.74, ry * 0.74, rot, 0.6), tiny ? 2 : 3, tones, (p, i) => {
      const T = place(p[0], p[1], r() * TAU),
        l = r.a(0.75, 1.25) * o.l,
        b = r.a(-1, 1) * o.l * (o.bend ?? 0.6),
        out = tones.map(() => ''),
        j = (i * 7 + 3) % k;
      out[2 * j] = strip(T, l, o.w, b, o.h || 2.6);
      out[2 * j + 1] = strip(T, l, o.w, b);
      if (o.e) out[2 * k] = stroke((u, v) => T(u, v - o.w * 0.6), l * 0.86, b);
      return out;
    }) +
    (o.add ? o.add(r, x, y, rx * 0.76, ry * 0.74, rot) : '')
  );
};
/** Sprouts: a small bean and its white tail. c: side, ground, bean, light. */
const sprouts: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const c = o.c,
    rx = R * 1.08,
    ry = R * 0.88,
    rot = o.rot || 0;
  return (
    mound(r, x, y, rx * 0.9, ry * 0.9, rot, c, 0.08, 4) +
    rows(spread(r, tiny ? 18 : round((R * R) / 45), x, y, rx * 0.9, ry * 0.88, rot, 0.6), tiny ? 2 : 3, [['#B9A877', 2.4], ['#F2EBD2', 2.2], c[0], c[2], [c[3], 2.4]], (p) => {
      const T = place(p[0], p[1], r() * TAU),
        a = T(4, 0),
        m = T(11, 5),
        e = T(14, -3),
        t = r() * TAU;
      return [tiny ? '' : bow(lift(a, 1.6), lift(m, 1.6), lift(e, 1.6)), bow(a, m, e), oval(p[0], p[1] + 2, 5, 3.9, t), oval(p[0], p[1], 5, 3.9, t), tiny ? '' : pin([p[0] - 1.3, p[1] - 1.1])];
    })
  );
};
/** A whole small vegetable, slit and filled: bitter gourd (`long`), tinda, capsicum. c: top, side, light. */
const stuffed: Shape<{ n: number; c: Colours; long?: boolean }> = (r, x, y, R, o) => {
  const { n, c, long } = o,
    rot = o.rot || -0.3,
    T = place(x, y, rot),
    ps: Pt[] = [];
  for (let i = 0; i < n; i++) ps.push(long ? T(r.a(-0.08, 0.08) * R, (i - (n - 1) / 2) * R * 0.72) : T([-0.46, 0.46, 0.02][i] * R, [-0.3, -0.36, 0.48][i] * R));
  return rows(ps, n, [SHADE, c[1], c[0], [c[2], 1.6], '#6F3B1D', ['#B06A35', 4]], (p) => {
    const l = long ? R * 0.88 : R * 0.45,
      w = long ? R * 0.3 : R * 0.43,
      t = long ? rot + r.a(-0.08, 0.08) : r() * TAU,
      U = place(p[0], p[1], t),
      N = long ? 20 : 10,
      q: Pt[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU,
        m = 1 + (long ? (i % 2 ? -0.07 : 0.07) : 0) + r.a(-0.02, 0.02);
      q.push(U(cos(a) * l * m, sin(a) * w * m));
    }
    let lines = '';
    if (long) for (const v of [-0.62, 0.66]) for (let i = -2; i < 3; i++) lines += line(U(i * l * 0.26 - 2, v * w * (1 - abs(i) * 0.12)), U(i * l * 0.26 + 2, v * w * (1 - abs(i) * 0.12)));
    return [curve(down(q, 8, 3)), curve(down(q, 5)), curve(q), lines, long ? blob(r, p[0], p[1], l * 0.62, w * 0.36, 0.06, 9, t) : blob(r, p[0], p[1] - 0.5, l * 0.62, w * 0.58, 0.08, 9), spread(r, long ? 7 : 6, p[0], p[1], l * (long ? 0.5 : 0.44), w * (long ? 0.2 : 0.4), long ? t : 0).map(pin).join('')];
  });
};
/** Mushrooms sliced through: a cap and a stem. */
const mushrooms = (r: Rand, n: number, x: number, y: number, rx: number, ry: number, rot: number, z: number) =>
  rows(spread(r, n, x, y, rx, ry, rot, 0.3), 2, ['#8E6F4C', '#E8D8BB', ['#A98660', 1.3]], (p) => {
    const T = place(p[0], p[1], r.a(-0.8, 0.8)),
      q = [T(-z, z * 0.1), T(-z * 0.72, -z * 0.62), T(0, -z * 0.86), T(z * 0.72, -z * 0.62), T(z, z * 0.1), T(z * 0.62, z * 0.26), T(z * 0.27, z * 0.18), T(z * 0.3, z * 0.82), T(-z * 0.3, z * 0.82), T(-z * 0.27, z * 0.18), T(-z * 0.62, z * 0.26)];
    return [curve(down(q, 2.2), 0.13), curve(q, 0.13), bow(T(-z * 0.72, z * 0.06), T(0, -z * 0.3), T(z * 0.72, z * 0.06))];
  });
/** Cubes strewn over something: potato, carrot. c: top, side. */
const dice = (r: Rand, n: number, x: number, y: number, rx: number, ry: number, rot: number, z: number, c: Colours, k = 2) =>
  rows(spread(r, n, x, y, rx, ry, rot, 0.35), k, [c[1], c[0]], (p) => {
    const q = top4(r, p[0], p[1], z * r.a(0.9, 1.1));
    return z < 7 ? [cut(down(q, z * 0.3)), cut(q)] : [swept(q, z * 0.34, 1.6), poly(q, 1.8)];
  });
const peasOn = (r: Rand, n: number, x: number, y: number, rx: number, ry: number, rot: number, z = 3.6) => {
  const p = spread(r, n, x, y, rx, ry, rot, 0.6);
  return pins('#4F6E27', z * 2, down(p, 1.6)) + pins('#86A646', z * 2, p) + pins('#B2CB78', z * 0.72, down(p, -z * 0.32, -z * 0.3));
};
// Cut vegetables. The cubes are top, side; the strips are side, top.
const POTATO = ['#EBCB7C', '#C39A45'],
  CARROT = ['#E28A3A', '#B4601F'],
  BEAN = ['#53702B', '#7C9A45'],
  LONGCARROT = ['#AF5F20', '#E28A3A'],
  PALE = ['#C2A866', '#EFE0B2'],
  REDP = ['#8E2E1C', '#C5482E'],
  GOURD = ['#A5B277', '#DBE4B8'];

// ---------- fruit ----------
/** A papaya cut open: skin, flesh and black seeds. */
const papaya: Shape = (r, x, y, R, o) => {
  const L = R * 1.3,
    W = R * 0.62,
    T = place(x, y, o.t ?? -0.2),
    egg = (l: number, w: number, m: number, h = 0) => {
      const p: Pt[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        p.push(T(cos(a) * l - (m ? 0 : L * 0.02), sin(a) * w * (1 + m * cos(a))));
      }
      return curve(down(p, h));
    },
    seeds = spread(r, tiny ? 9 : 18, 0, 0, L * 0.5, W * 0.24, 0, 0.7).map((p) => T(p[0] - L * 0.02, p[1]));
  return P(SHADE, egg(L, W, 0.13, 9)) + P('#A97A28', egg(L, W, 0.13, 5)) + P('#E3A63E', egg(L, W, 0.13)) + P('#EC8A44', egg(L * 0.93, W * 0.92, 0.13)) + P('#F4A869', egg(L * 0.68, W * 0.46, 0)) + P('#CF6A2C', egg(L * 0.6, W * 0.36, 0, 1)) + pins('#2E2A26', 5, seeds) + (tiny ? '' : pins('#7A7067', 1.5, down(seeds, -1, -0.9)));
};
const GUAVAS: Record<number, Laid> = {
  2: { z: 0.64, at: [[-0.42, -0.26], [0.48, 0.28]] },
  4: { z: 0.54, at: [[-0.52, -0.5], [0.52, -0.56], [-0.48, 0.46], [0.56, 0.42]] },
};
/** Guavas cut in half: n of them are twice as many halves. */
const guavas: Shape = (r, x, y, R, o) => {
  const n = (o.n || 1) * 2,
    { z: share, at } = laid(n, GUAVAS, 1.08),
    z = R * share;
  return rows(at.map((p): Pt => [x + p[0] * R, y - 2 + p[1] * R]), max(2, ceil(n / 2)), [SHADE, '#6D8436', '#A3B75A', '#F7F0DA', '#EBA18C', '#F3BBA6', ['#FAE9C8', 2.3]], (p) => {
    const q = ringPts(r, p[0], p[1], z, z * 0.95, 0.025, 10, 0);
    let seeds = '';
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + r.a(-0.14, 0.14),
        g = z * r.a(0.36, 0.5);
      seeds += pin([p[0] + cos(a) * g, p[1] + sin(a) * g * 0.95]);
    }
    return [curve(down(q, 9, 2.5)), curve(down(q, 5.5)), curve(q), dot(p[0], p[1] - 0.3, z * 0.86), blob(r, p[0], p[1], z * 0.62, z * 0.58, 0.05, 9), tiny ? '' : blob(r, p[0], p[1], z * 0.26, z * 0.23, 0.08, 7), seeds];
  });
};
const PEAR: readonly Pt[] = [[0, -1.3], [0.34, -1.08], [0.42, -0.6], [0.76, -0.1], [0.9, 0.44], [0.6, 0.94], [0, 0.98], [-0.6, 0.94], [-0.9, 0.44], [-0.76, -0.1], [-0.42, -0.6], [-0.34, -1.08]],
  APPLE: readonly Pt[] = [[0, -0.72], [0.36, -0.9], [0.8, -0.74], [1, -0.14], [0.86, 0.48], [0.48, 0.86], [0, 0.88], [-0.48, 0.86], [-0.86, 0.48], [-1, -0.14], [-0.8, -0.74], [-0.36, -0.9]],
  CORE: readonly Pt[] = [[0, -0.36], [0.24, -0.06], [0.2, 0.28], [0, 0.42], [-0.2, 0.28], [-0.24, -0.06]];
interface Pome {
  /** Skin, its side, flesh, core. */
  c: Colours;
  pear?: boolean;
}
/** An apple or a pear cut in half: the skin as a thin edge, the core with its seeds. */
function pome(x: number, y: number, z: number, t: number, o: Pome): string {
  const T = place(x, y, t),
    half = (k: number, h = 0, dx = 0) => curve(down((o.pear ? PEAR : APPLE).map((q) => T(q[0] * z * k, q[1] * z * k)), h, dx)),
    cy = o.pear ? 0.3 : 0.02;
  let seeds = '';
  for (const e of [-1, 1]) seeds += drop(...T(e * z * 0.1, (cy + 0.04) * z), z * 0.13, z * 0.06, t - PI / 2);
  return (
    P(SHADE, half(1, 9, 2)) + S('#6B4A2A', 2.4, line(T(0, o.pear ? -z * 1.2 : -z * 0.62), T(z * 0.08, o.pear ? -z * 1.54 : -z * 1.08))) + P(o.c[1], half(1, 5)) + P(o.c[0], half(1)) + P(o.c[2], half(0.9)) +
    P(o.c[3], curve(CORE.map((q) => T(q[0] * z, (q[1] + cy) * z)))) + P('#5A3A22', seeds)
  );
}
/** A slice of it, lying on its side. */
function wedge(x: number, y: number, L: number, W: number, t: number, c: Colours): string {
  const T = place(x, y, t),
    shape = (k: number, h: number) => curve(down([T(-L, 0), T(-L * 0.5, W * 0.76 * k), T(0, W * k), T(L * 0.5, W * 0.76 * k), T(L, 0), T(0, -W * 0.22)], h), 0.15);
  return P(SHADE, shape(1, 7)) + P(c[1], shape(1, 4)) + P(c[0], shape(1, 0)) + P(c[2], shape(0.76, -0.6));
}
/** One apple is a half and two slices, two are two halves and a slice; more are as many halves. */
const pomes: Shape<Pome> = (r, x, y, R, o) => {
  const n = o.n || 1;
  if (n > 2) {
    const { z, at } = laid(n, {}, 0.78);
    return at.map((p) => pome(x + p[0] * R, y - 2 + p[1] * R, z * R, r.a(-0.4, 0.4), o)).join('');
  }
  const z = R * (o.pear ? 0.6 : 0.64) * (n > 1 ? 0.86 : 1);
  if (n > 1) return pome(x + z * 0.78, y - z * 0.5, z, r.a(0.2, 0.5), o) + pome(x - z * 0.86, y - z * 0.16, z, r.a(-0.6, -0.25), o) + wedge(x + z * 0.5, y + z * 1.02, z * 0.94, z * 0.54, r.a(-0.35, 0), o.c);
  return pome(x - z * 0.36, y - z * 0.26, z, r.a(-0.5, -0.15), o) + wedge(x + z * 0.7, y + z * 0.4, z * 0.92, z * 0.52, r.a(-0.7, -0.3), o.c) + wedge(x + z * 0.36, y + z * 0.86, z * 0.88, z * 0.5, r.a(-0.35, -0.05), o.c);
};
function banana1(r: Rand, x: number, y: number, L: number, t: number): string {
  const T = place(x, y, t),
    W = L * 0.18,
    // The middle line is a bow.
    at = (u: number, v: number) => T(u * L, (1 - u * u) * L * 0.36 - L * 0.18 + v * W * (1 - 0.5 * u * u * u * u) * (abs(u) > 0.9 ? 0.6 : 1)),
    band = (a: number, b: number, h = 0, dx = 0) => {
      const p: Pt[] = [];
      for (let i = 0; i <= 6; i++) p.push(at(-1 + i / 3, a));
      for (let i = 6; i >= 0; i--) p.push(at(-1 + i / 3, b));
      return curve(down(p, h, dx), 0.14);
    };
  let spots = '';
  if (!tiny) for (let i = 0; i < 6; i++) spots += oval(...at(r.a(-0.7, 0.75), r.a(-0.6, 0.7)), r.a(1, 2.4), 0.8, t);
  return P(SHADE, band(-1, 1, 10, 2)) + P('#B98A20', band(-1, 1, 5)) + P('#EDC348', band(-1, 1)) + P('#F6D775', band(-0.86, -0.12)) + P('#A87C2A', spots) + S('#7A5B26', W * 0.72, line(at(-0.98, 0), at(-1.1, -0.1))) + S('#6A4E22', W * 0.5, line(at(1, 0), at(1.03, 0)));
}
/** One banana, or n of them one below the other. */
const bananas: Shape = (r, x, y, R, o) => {
  const n = o.n || 1,
    t = o.t ?? -0.5;
  if (n < 2) return banana1(r, x, y - 2, R * 1.14, t);
  // Two fill the size; more have to share it, and lie closer.
  const z = R * sqrt(2 / n),
    gap = min(1, 3.5 / (n - 1));
  let s = '';
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * gap;
    s += banana1(r, x + u * z * 0.12, y + (u * 0.46 - 0.11) * z, z * 1.02, t + i * gap * 0.1);
  }
  return s;
};
const ORANGES: Record<number, Laid> = {
  2: { z: 0.66, at: [[-0.38, -0.28], [0.44, 0.28]] },
  4: { z: 0.54, at: [[-0.52, -0.5], [0.52, -0.46], [-0.46, 0.46], [0.56, 0.5]] },
};
/** Oranges cut across: ten segments in a pale ring. n of them are twice as many halves. */
const oranges: Shape = (r, x, y, R, o) => {
  const n = (o.n || 1) * 2,
    { z: share, at } = laid(n, ORANGES, 1.08),
    z = R * share;
  return rows(at.map((p): Pt => [x + p[0] * R, y - 2 + p[1] * R]), max(2, ceil(n / 2)), [SHADE, '#B4610F', '#E88B22', '#FBE9C9', '#F29A34', ['#F8B865', z * 0.14]], (p) => {
    const [X, Y] = p,
      a0 = r() * TAU;
    let g = '',
      l = '';
    for (let i = 0; i < 10; i++) {
      const T = place(X, Y, a0 + (i / 10) * TAU),
        k = z * 0.84;
      g += poly([T(k * 0.14, 0), T(k * 0.94, -k * 0.265), T(k * 0.94, k * 0.265)], 3);
      l += line(T(k * 0.52, 0), T(k * 0.78, 0));
    }
    return [dot(X + 2.5, Y + 9, z), dot(X, Y + 5.5, z), dot(X, Y, z), dot(X, Y, z * 0.91), g, l];
  });
};
/** Rings of pineapple: a hole, a jagged edge, fibres. */
const pineapple: Shape = (r, x, y, R) => {
  const n = R > 42 ? 3 : 2,
    z = n > 2 ? R * 0.56 : R * 0.64,
    hole = ' fill-rule="evenodd"';
  let s = '';
  for (const p of n > 2 ? [[-0.46, -0.46], [0.48, -0.3], [-0.06, 0.48]] : [[-0.36, -0.28], [0.4, 0.28]]) {
    const X = x + p[0] * R,
      Y = y - 1 + p[1] * R,
      ring = (h: number, dx = 0) => {
        const q: Pt[] = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * TAU,
            m = z * (i % 2 ? 0.95 : 1.03);
          q.push([X + dx + cos(a) * m, Y + h + sin(a) * m * 0.95]);
        }
        return curve(q) + dot(X + dx, Y + h, z * 0.24);
      };
    let g = '',
      l = '';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + r.a(-0.08, 0.08),
        u = z * r.a(0.42, 0.5),
        v = z * r.a(0.68, 0.84),
        d = line([X + cos(a) * u, Y + sin(a) * u], [X + cos(a) * v, Y + sin(a) * v]);
      if (i % 2) g += d;
      else l += d;
    }
    s += P(SHADE, ring(9, 2.5), hole) + P('#B98A20', ring(5), hole) + P('#EDC146', ring(0), hole) + S('#D29F2C', 1.6, g) + S('#F7DB82', 2.2, l);
  }
  return s;
};
/** Watermelon in three-cornered slices. */
const watermelon: Shape = (r, x, y, R) => {
  const n = R > 62 ? 3 : 2,
    L = R * (n > 2 ? 1.18 : 1.34);
  let s = '';
  for (const p of n > 2 ? [[-0.66, -0.76, 0.5], [0.5, -0.9, 1.82], [-0.04, -0.3, 1.16]] : [[-0.62, -0.72, 0.62], [0.3, -0.7, 1.66]]) {
    const T = place(x + p[0] * R, y + p[1] * R, p[2]),
      half = 0.42,
      w = (k: number, k0 = 0) => {
        const q = [T(k0 * L, 0)];
        for (let i = 0; i <= 4; i++) {
          const a = -half + (i / 4) * half * 2;
          q.push(T(cos(a) * k * L, sin(a) * k * L));
        }
        return q;
      },
      full = w(1);
    let seeds = '';
    for (let i = 0; i < 8; i++) {
      const a = r.a(-0.3, 0.3),
        k = (0.4 + 0.05 * i) * L,
        c = T(cos(a) * k, sin(a) * k);
      seeds += drop(c[0], c[1], 2.8, 1.5, p[2] + a + PI);
    }
    s += P(SHADE, poly(down(full, 9, 3), 3)) + P('#8F2E2B', swept(full, 5.5, 3)) + P('#48703A', poly(full, 3)) + P('#D5E1AE', poly(w(0.93), 3)) + P('#D8534A', poly(w(0.87), 3)) + P('#E57367', poly(w(0.62, 0.12), 6)) + P('#3B2621', seeds);
  }
  return s;
};
/** Melon in long bows. */
const melon: Shape = (r, x, y, R, o) => {
  const n = R > 46 ? 3 : 2,
    t = o.t ?? -0.45,
    N = place(x, y, t);
  let s = '';
  for (let i = 0; i < n; i++) {
    const c = N(0, (i - (n - 1) / 2) * R * 0.62),
      T = place(c[0], c[1] - R * 0.12, t + r.a(-0.06, 0.06)),
      L = R * 1.1,
      moon = (a: Pt, b: Pt, h = 0, dx = 0) => {
        const p: Pt[] = [];
        for (let k = 0; k <= 6; k++) p.push(T((-1 + k / 3) * L * a[1], (1 - (-1 + k / 3) ** 2) * R * a[0]));
        for (let k = 5; k > 0; k--) p.push(T((-1 + k / 3) * L * b[1], (1 - (-1 + k / 3) ** 2) * R * b[0]));
        return curve(down(p, h, dx), 0.14);
      };
    s += P(SHADE, moon([0.62, 1], [0.04, 1], 8, 2)) + P('#A68E55', moon([0.62, 1], [0.04, 1], 4.5)) + P('#D6C48E', moon([0.62, 1], [0.04, 1])) + P('#C3CB86', moon([0.565, 0.98], [0.04, 0.98])) + P('#F0A565', moon([0.52, 0.96], [0.04, 0.97])) + P('#F7C391', moon([0.24, 0.9], [0.06, 0.94]));
  }
  return s;
};
/** The cheek of a mango, scored into squares. */
const mango: Shape = (r, x, y, R) => {
  const n = R > 44 ? 2 : 1,
    z = n > 1 ? R * 0.8 : R * 1.02;
  let s = '';
  for (let i = 0; i < n; i++) {
    const X = n > 1 ? x + (i ? 0.38 : -0.42) * R : x,
      Y = (n > 1 ? y + (i ? 0.32 : -0.34) * R : y) - 2,
      T = place(X, Y, (n > 1 ? [-0.5, -0.2][i] : -0.35) + r.a(-0.1, 0.1)),
      cheek = (k: number, h = 0, dx = 0) => {
        const p: Pt[] = [];
        for (let j = 0; j < 12; j++) {
          const a = (j / 12) * TAU;
          p.push(T(cos(a) * z * k, sin(a) * z * 0.68 * k * (1 + 0.1 * cos(a))));
        }
        return curve(down(p, h, dx));
      };
    let cuts = '';
    const lit: Pt[] = [];
    for (let u = -3; u <= 3; u++) {
      const a = u * z * 0.24,
        e = sqrt(max(0, 1 - (a / (z * 0.86)) ** 2)) * z * 0.57;
      cuts += line(T(a, -e), T(a, e));
    }
    for (let v = -2; v <= 2; v++) {
      const b = v * z * 0.235,
        w = sqrt(max(0, 1 - (b / (z * 0.6)) ** 2)) * z * 0.86;
      cuts += line(T(-w, b), T(w, b));
    }
    for (let u = -3; u < 3; u++)
      for (let v = -2; v < 2; v++) {
        const a = (u + 0.46) * z * 0.24,
          b = (v + 0.44) * z * 0.235;
        if ((a / (z * 0.74)) ** 2 + (b / (z * 0.48)) ** 2 < 1) lit.push(T(a, b));
      }
    s += P(SHADE, cheek(1, 9, 2)) + P('#B0662A', cheek(1, 5)) + P('#DC9A35', cheek(1)) + P('#F5B843', cheek(0.92)) + S('#D98F26', 2, cuts) + pins('#FBD27C', z * 0.115, lit);
  }
  return s;
};
const grapes: Shape = (r, x, y, R) => {
  const full = tiny ? [3, 4, 3, 1] : [3, 4, 5, 4, 2],
    z = R * (tiny ? 0.25 : 0.205),
    T = place(x, y - R * 0.04, -0.12),
    ps: Pt[] = [];
  full.forEach((m, j) => {
    for (let i = 0; i < m; i++) ps.push(T((i - (m - 1) / 2) * z * 1.94 + r.a(-0.8, 0.8), (j - (full.length - 1) / 2) * z * 1.56 + r.a(-1, 1)));
  });
  const top = T(0, -R * 0.62);
  return (
    S('#7B6236', 2.8, bow(top, [top[0] - 4, top[1] - 8], [top[0] + 5, top[1] - 13])) +
    rows(ps, full.length, [SHADE, '#617833', '#93AC4E', '#A9C065'], (p) => {
      const t = PI / 2 + r.a(-0.3, 0.3);
      return [oval(p[0] + 2.5, p[1] + 6, z * 1.08, z * 0.95, t), oval(p[0], p[1] + 2.6, z * 1.08, z * 0.95, t), oval(p[0], p[1], z * 1.08, z * 0.95, t), oval(p[0] - z * 0.14, p[1] - z * 0.18, z * 0.76, z * 0.64, t)];
    })
  );
};
const SHELL: readonly Pt[] = [[-1, -0.05], [-0.74, 0.5], [-0.28, 0.8], [0.26, 0.82], [0.76, 0.5], [1, -0.05], [0.52, -0.32], [0.2, -0.2], [0, -0.42], [-0.26, -0.24], [-0.6, -0.36]];
/** Pomegranate: a broken piece of the shell, and the seeds that fell out. */
const pomegranate: Shape = (r, x, y, R) => {
  const T = place(x - R * 0.2, y - R * 0.18, -0.5),
    z = R * 0.92,
    shell = (k: number, h = 0, dx = 0) => curve(down(SHELL.map((q) => T(q[0] * z * k, q[1] * z * k)), h, dx), 0.13),
    tones: Tone[] = ['#6E0F22', '#B32039', ['#E4687A', 2]],
    seed = (p: Pt) => {
      const t = r() * TAU;
      return [drop(p[0], p[1] + 2, 4.7, 3.3, t, 1), drop(p[0], p[1], 4.7, 3.3, t, 1), tiny ? '' : pin([p[0] - 0.9, p[1] - 0.9])];
    };
  return (
    P(SHADE, shell(1, 9, 2)) + P('#7E1F28', shell(1, 5)) + P('#B53A3E', shell(1)) + P('#F3DFB2', shell(0.9)) +
    rows(spread(r, tiny ? 10 : 17, 0, z * 0.16, z * 0.68, z * 0.4, 0, 0.5).map((p) => T(p[0], p[1])), 3, tones, seed) +
    rows(spread(r, tiny ? 8 : 13, x + R * 0.42, y + R * 0.46, R * 0.56, R * 0.4, -0.5, 0.6), 2, [[SHADE, 7], ...tones], (p) => [pin([p[0] + 2, p[1] + 4]), ...seed(p)])
  );
};

// ---------- nuts and seeds: about as many as weigh that much ----------
/** More than these would only lie on top of one another. */
const NUTS = 200;
/** Draws one, half as long as l: its shadow, its side, its top and its marks. */
type Nut = (x: number, y: number, l: number, t: number) => string[];
interface Nuts {
  one: Nut;
  many: number;
  l: number;
  /** Top, side, marks, and how thick the marks are. */
  c: Colours;
  w?: number;
}
const nuts: Shape<Nuts> = (r, x, y, R, o) => rows(spread(r, o.many, x, y, R - o.l * 0.6, R * 0.84 - o.l * 0.5, -0.2, 0.3), 4, [SHADE, o.c[1], o.c[0], [o.c[2], o.w || 1.1]], (p) => o.one(p[0], p[1], o.l * r.a(0.9, 1.1), r() * TAU));
const almond: Nut = (x, y, l, t) => {
  const T = place(x, y, t);
  return [drop(x + 2, y + 5, l, l * 0.54, t), drop(x, y + 2.8, l, l * 0.54, t), drop(x, y, l, l * 0.54, t), line(T(l * 0.34, 0), T(-l * 0.56, 0))];
};
const pumpkinSeed: Nut = (x, y, l, t) => {
  const T = place(x, y, t);
  return [drop(x + 1.6, y + 3.4, l, l * 0.56, t), drop(x, y + 1.7, l, l * 0.56, t), drop(x, y, l, l * 0.56, t), tiny ? '' : bow(T(l * 0.5, 0), T(0, -l * 0.42), T(-l * 0.66, 0))];
};
const KERNEL: readonly Pt[] = [[0, -0.86], [0.46, -0.98], [0.9, -0.56], [0.94, 0.04], [0.8, 0.54], [0.4, 0.94], [0, 0.8]];
const walnut: Nut = (x, y, l, t) => {
  const T = place(x, y, t),
    side = (e: number, h: number, dx: number) => curve(down(KERNEL.map((q) => T(q[0] * l * e, q[1] * l)), h, dx), 0.18),
    body = (h: number, dx = 0) => side(1, h, dx) + side(-1, h, dx);
  let g = line(T(0, -l * 0.66), T(0, l * 0.62));
  if (!tiny) for (const e of [-1, 1]) g += bow(T(e * l * 0.24, -l * 0.5), T(e * l * 0.62, -l * 0.42), T(e * l * 0.5, -l * 0.06)) + bow(T(e * l * 0.26, l * 0.5), T(e * l * 0.28, l * 0.16), T(e * l * 0.64, l * 0.22));
  return [body(6, 2.5), body(3.4), body(0), g];
};
const POD: readonly Pt[] = [[-1, 0], [-0.82, -0.4], [-0.46, -0.48], [-0.04, -0.24], [0.36, -0.42], [0.76, -0.38], [1.02, 0.02], [0.78, 0.4], [0.38, 0.44], [-0.02, 0.26], [-0.46, 0.5], [-0.82, 0.4]];
const peanuts: Shape = (r, x, y, R) => {
  let s = rows(spread(r, tiny ? 11 : round((R * R) / 34), x + R * 0.06, y + R * 0.1, R * 0.88, R * 0.66, -0.2, 0.5), 2, [SHADE, '#A9753F', '#DDB07A', '#BA6C43'], (p, i) => {
    const t = r() * TAU,
      d = oval(p[0], p[1], 5, 3.7, t),
      k = i % 3;
    return [oval(p[0] + 2, p[1] + 4, 5, 3.7, t), oval(p[0], p[1] + 2.2, 5, 3.7, t), k ? d : '', k ? '' : d];
  });
  // One or two still in the shell say what they are.
  for (let i = 0; i < (tiny ? 1 : 2); i++) {
    const T = place(x + (i ? 0.52 : -0.5) * R, y + (i ? -0.5 : -0.3) * R, i ? 0.42 : -0.5),
      l = max(13, R * 0.5),
      q = POD.map((k) => T(k[0] * l, k[1] * l * 0.9));
    let net = '';
    for (const v of [-0.2, 0.04, 0.28]) net += line(T(-l * 0.78, l * v * 0.9), T(-l * 0.36, l * v)) + line(T(l * 0.26, l * v * 0.9), T(l * 0.7, l * v * 0.9));
    s += P(SHADE, curve(down(q, 7, 3))) + P('#A87C41', curve(down(q, 4))) + P('#DFBE86', curve(q)) + S('#BE975B', 1.4, net);
  }
  return s;
};

// ---------- eggs, chicken, fish ----------
const EGGS: Record<number, Laid> = {
  2: { z: 0.52, at: [[-0.46, -0.3], [0.48, 0.28]] },
  4: { z: 0.45, at: [[-0.5, -0.48], [0.5, -0.52], [-0.46, 0.46], [0.54, 0.42]] },
  6: { z: 0.38, at: [[-0.6, -0.56], [0.12, -0.66], [-0.24, 0.02], [0.56, -0.08], [-0.62, 0.56], [0.2, 0.66]] },
  8: { z: 0.34, at: [[-0.62, -0.6], [0.02, -0.72], [0.64, -0.5], [-0.34, 0], [0.34, 0.04], [-0.66, 0.58], [0.02, 0.72], [0.66, 0.6]] },
};
/** Boiled eggs cut in half: n of them are twice as many halves. `white`: without the yolk. */
const eggs: Shape<{ white?: boolean }> = (r, x, y, R, o) => {
  const n = (o.n || 1) * 2,
    { z: share, at } = laid(n, EGGS, 0.96),
    z = R * share;
  return rows(at.map((p): Pt => [x + p[0] * R, y - 2 + p[1] * R * 0.92]), ceil(n / 2), [SHADE, '#D2C9B4', '#FAF6EB', ...(o.white ? ['#E4DCC9'] : ['#EFA436', '#F8C566'])], (p) => {
    const T = place(p[0], p[1], r() * TAU),
      c = T(-z * 0.12, 0),
      q: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      q.push(T(cos(a) * z * 1.12, sin(a) * z * 0.84 * (1 - 0.13 * cos(a))));
    }
    const e = [curve(down(q, 8, 2.5)), curve(down(q, 4.6)), curve(q)];
    return o.white ? [...e, blob(r, c[0], c[1], z * 0.46, z * 0.42, 0.03, 8)] : [...e, blob(r, c[0], c[1], z * 0.5, z * 0.47, 0.03, 8), blob(r, c[0] - 1, c[1] - 1, z * 0.28, z * 0.25, 0.05, 7)];
  });
};
/** Meat cut across the grain, one slice leaning on the next. c: flesh, crust, grain. */
const carved: Shape<{ c: Colours }> = (_r, x, y, R, o) => {
  const c = o.c,
    t = o.t ?? -0.35,
    N = place(x, y, t);
  let s = '';
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) / 2.5,
      p = N(u * R * 0.86, 0),
      w = R * 0.66 * sqrt(1 - u * u * 0.5),
      a = t + PI / 2 + 0.24,
      T = place(p[0], p[1], a),
      e = (k: number, h: number, dx = 0) => oval(p[0] + dx, p[1] + h, w * k, R * 0.29 * k, a);
    let g = '';
    for (const v of [-0.09, 0.04]) g += bow(T(-w * 0.6, R * v), T(0, R * (v - 0.05)), T(w * 0.6, R * v));
    s += P(SHADE, e(1, 7, 2)) + P(c[1], e(1, 3.6) + e(1, 0)) + P(c[0], e(0.86, -0.4)) + S(c[2], 1.4, g);
  }
  return s;
};
/** Pieces off a grill: chicken or fish tikka. c: top, side, bars, light. k: how large one is. `plain`: without the bars of the grill. */
const chunks: Shape<{ c: Colours; k?: number; plain?: boolean }> = (r, x, y, R, o) => {
  const c = o.c,
    n = o.n || 6,
    z = R * (o.k || 0.42);
  return rows(spread(r, n, x, y - 2, R - z * 0.6, R * 0.92 - z * 0.55, 0, 0.25), ceil(n / 2), [SHADE, c[1], c[0], c[3], c[2]], (p) => {
    const t = r() * TAU,
      q = ringPts(r, p[0], p[1], z, z * 0.74, 0.1, 9, t),
      T = place(p[0], p[1], t);
    let m = '';
    if (!o.plain) for (const v of [-0.26, 0.1]) m += cut([T(-z * 0.5, z * v), T(z * 0.46, z * (v + 0.02)), T(z * 0.44, z * (v + 0.13)), T(-z * 0.46, z * (v + 0.1))]);
    return [curve(down(q, 8, 3)), curve(down(q, 5)), curve(q), blob(r, p[0] - z * 0.16, p[1] - z * 0.16, z * 0.5, z * 0.32, 0.15, 7, t), m];
  });
};
const LEG: readonly Pt[] = [[-0.96, 0], [-0.74, -0.54], [-0.26, -0.64], [0.24, -0.4], [0.66, -0.16], [1.02, -0.1], [1.04, 0.12], [0.66, 0.18], [0.24, 0.44], [-0.28, 0.67], [-0.76, 0.52]];
/** Two chicken legs with the bone standing out. c: top, side, cuts, light. */
const legs: Shape<{ c: Colours }> = (r, x, y, R, o) => {
  const c = o.c;
  let s = '';
  for (const p of [[-0.3, -0.36, 0.5], [0.22, 0.3, 0.28]]) {
    const g = p[2] + r.a(-0.1, 0.1),
      T = place(x + p[0] * R, y + p[1] * R, g),
      l = R * 0.8,
      q = LEG.map((k) => T(k[0] * l, k[1] * l * 0.86));
    let m = '';
    for (const u of [-0.56, -0.26, 0.04]) m += poly([T(u * l, -l * 0.34), T((u + 0.1) * l, -l * 0.34), T((u + 0.13) * l, l * 0.34), T((u + 0.03) * l, l * 0.34)], 2);
    s += S('#E9DCC0', l * 0.15, line(T(l * 0.96, 0), T(l * 1.18, l * 0.02))) + P(SHADE, curve(down(q, 9, 3))) + P(c[1], curve(down(q, 5))) + P(c[0], curve(q)) + P(c[3], blob(r, ...T(-l * 0.34, -l * 0.16), l * 0.36, l * 0.2, 0.12, 8, g)) + P(c[2], m);
  }
  return s;
};
/** Two fillets: wide at the shoulder, thin at the tail, the flesh falling apart along the middle. c: flesh, side, bars, flakes. `plain`: without bars. */
const fillet: Shape<{ c: Colours; plain?: boolean }> = (_r, x, y, R, o) => {
  const c = o.c,
    t = o.t ?? -0.3;
  let s = '';
  for (const e of [-1, 1]) {
    const T = place(x + e * R * 0.06, y - 2 + e * R * 0.4, t + (e < 0 ? 0 : PI) + e * 0.05),
      l = R * 1.04,
      half = (u: number) => 0.4 * sqrt(max(0, 1 - ((u + 0.42) / (u < -0.42 ? 0.58 : 1.46)) ** 2)),
      shape = (k: number) => {
        const q: Pt[] = [];
        for (const u of [-1, -0.84, -0.5, 0, 0.45, 0.8]) q.push([u, -half(u)]);
        q.push([1.02, -0.17], [0.95, 0], [1.02, 0.17]);
        for (const u of [0.8, 0.45, 0, -0.5, -0.84]) q.push([u, half(u)]);
        return q.map((p) => T(p[0] * l * k, p[1] * l * k));
      },
      q = shape(1);
    let f = line(T(-l * 0.72, 0), T(l * 0.8, 0)),
      m = '';
    for (const u of [-0.62, -0.38, -0.14, 0.1, 0.34, 0.56]) f += bow(T((u - 0.12) * l, -half(u) * 0.82 * l), T((u + 0.06) * l, -half(u) * 0.3 * l), T((u + 0.1) * l, 0)) + bow(T((u - 0.12) * l, half(u) * 0.82 * l), T((u + 0.06) * l, half(u) * 0.3 * l), T((u + 0.1) * l, 0));
    if (!o.plain) for (const u of [-0.5, -0.1, 0.3]) m += line(T((u - 0.09) * l, -half(u) * 0.66 * l), T((u + 0.09) * l, half(u) * 0.66 * l));
    s += P(SHADE, curve(down(q, 8, 3), 0.15)) + P(c[1], curve(down(q, 4.4), 0.15) + curve(q, 0.15)) + P(c[0], curve(down(shape(0.92), -0.4), 0.15)) + S(c[3], 1.5, f) + S(c[2], 3.4, m);
  }
  return s;
};

// ---------- what is in a bowl ----------
interface Soup {
  /** A swirl of cream. */
  cream?: string;
  /** Split lentils that keep their shape: top, side. */
  split?: Colours;
  /** Leaves cooked in it. */
  leaf?: string;
  /** Cubes of vegetables: top, side. */
  veg?: Colours;
  /** How many leaves of coriander; 0 for none. */
  herb?: number;
}
/** Lentils cooked soft: a lighter middle, cumin, coriander. c: ground, light, mark. */
const soup = (r: Rand, c: Colours, o: Soup): Surface => (x, y, R) => {
  let s = P(c[1], blob(r, x - R * 0.1, y - R * 0.04, R * 0.76, R * 0.64, 0.13, 11, r() * 3));
  if (o.cream) {
    const p: Pt[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * TAU * 1.35 + 1,
        g = R * (0.6 - (0.42 * i) / 14);
      p.push([x + cos(a) * g, y + sin(a) * g * 0.92]);
    }
    s += S(o.cream, 2.6, curve(p, 1 / 6, true));
  }
  if (o.split) {
    const p = spread(r, tiny ? 14 : 30, x, y, R * 0.86, R * 0.82, 0, 0.7).map((q) => [q[0], q[1], r() * TAU]);
    s += P(o.split[1], p.map((q) => oval(q[0], q[1] + 1.3, 3.1, 2.3, q[2])).join('')) + P(o.split[0], p.map((q) => oval(q[0], q[1], 3.1, 2.3, q[2])).join(''));
  }
  if (o.leaf) s += P(o.leaf, spread(r, 9, x, y, R * 0.78).map((p) => drop(p[0], p[1], r.a(4, 6), r.a(2, 3), r() * TAU)).join(''));
  if (o.veg) s += dice(r, 6, x, y, R * 0.8, R * 0.74, 0, 7, o.veg, 1);
  s += S(c[2], 1.8, flecks(r, tiny ? 8 : 11, x, y, R * 0.78, R * 0.74, 1.7));
  return s + (o.herb === 0 ? '' : herbs(r, o.herb || 3, x, y, R * 0.5));
};
interface Curry {
  /** How many peas. */
  peas?: number;
  /** Strips of capsicum. */
  strips?: boolean;
  /** Cubes: top, side. Lumps: top, side, dents. `n`: how many of either, `lz`: how large a lump is in shares of the bowl. */
  cube?: Colours;
  lump?: Colours;
  n?: number;
  lz?: number;
  egg?: boolean;
  cream?: string;
  herb?: number;
}
/** A gravy with pieces of something in it. c: ground, light, mark. */
const curry = (r: Rand, c: Colours, o: Curry): Surface => (x, y, R) => {
  let s = P(c[1], blob(r, x - R * 0.06, y - R * 0.04, R * 0.84, R * 0.76, 0.1, 11, r() * 3)) + S(c[2], 1.6, flecks(r, 8, x, y, R * 0.8, R * 0.78, 1.4));
  if (o.peas) s += peasOn(r, tiny ? 8 : o.peas, x, y, R * 0.8, R * 0.76, 0);
  if (o.strips) s += rows(spread(r, 7, x, y, R * 0.8), 1, BEAN, (p) => {
    const T = place(p[0], p[1], r() * TAU);
    return [strip(T, 6, 2.6, 4, 2), strip(T, 6, 2.6, 4)];
  });
  if (o.cube) {
    const z = R * 0.37;
    s += rows(spread(r, o.n || 6, x, y, R * 0.74, R * 0.68, 0, 0.2), 3, [c[2], o.cube[1], o.cube[0]], (p) => {
      const q = top4(r, p[0], p[1], z * r.a(0.92, 1.08));
      return [swept(down(q, 2, 1.4), 4, 2), swept(q, z * 0.3, 1.8), poly(q, 2.2)];
    });
  }
  if (o.lump) {
    const z = R * (o.lz || 0.24),
      large = z > R * 0.3;
    s += rows(spread(r, o.n || 8, x, y, R * (large ? 0.76 : 0.72), R * (large ? 0.68 : 0.66), 0, 0.2), 3, [c[2], o.lump[1], o.lump[0], [o.lump[2], 2]], (p) => {
      const t = r() * TAU,
        q = ringPts(r, p[0], p[1], z, z * 0.76, 0.09, 8, t);
      return [curve(down(q, 4, 1.4)), curve(down(q, 2.6)), curve(q), spread(r, 4, p[0], p[1], z * 0.74, z * 0.52, t).map(pin).join('')];
    });
  }
  if (o.egg) s += eggs(r, x, y, R * 0.94, { n: 2 });
  if (o.cream) {
    const p: Pt[] = [];
    for (let i = 0; i <= 8; i++) p.push([x - R * 0.6 + R * 0.15 * i, y + sin(i * 1.5) * R * 0.2 - R * 0.05]);
    s += S(o.cream, 2.2, curve(p, 0.2, true));
  }
  return s + (o.herb === 0 ? '' : herbs(r, o.herb || 3, x, y, R * 0.7));
};
/** Curd. A spoon has been through it: one soft swirl, wide at the start and thin at its end. */
const curd = (r: Rand): Surface => (x, y, R) => {
  const n = 14,
    a: Pt[] = [],
    b: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      t = k * TAU * 1.4 + 2.5,
      g = R * (0.7 - 0.55 * k),
      w = R * 0.07 * sin(PI * min(1, k * 0.92 + 0.08));
    a.push([x + cos(t) * (g + w), y + sin(t) * (g + w) * 0.93]);
    b.unshift([x + cos(t) * (g - w), y + sin(t) * (g - w) * 0.93]);
  }
  return P('#FBF7ED', blob(r, x - 0.5, y - 1.4, R * 0.95, R * 0.92, 0.03, 11)) + P('#DED5C1', curve(a.concat(b), 0.16));
};
interface Porridge {
  /** Vermicelli and not grains. */
  threads?: boolean;
  /** How large a grain is; `flake`: it is a flat one. */
  g?: number;
  flake?: boolean;
  /** What is in it: a colour, how many, how large, and whether they are leaves. */
  bits?: readonly (readonly [colour: string, many: number, size: number, leaves?: boolean])[];
}
/** Wheat, oats or lentils cooked with milk or water: the grains just show. c: ground, light, dark grain, light grain. */
const porridge = (r: Rand, c: Colours, o: Porridge): Surface => (x, y, R) => {
  let s = P(c[1], blob(r, x - R * 0.05, y - R * 0.05, R * 0.88, R * 0.82, 0.07, 11, r() * 3)),
    a = '',
    b = '';
  if (o.threads) {
    spread(r, tiny ? 14 : 32, x, y, R * 0.78, R * 0.74, 0, 0.6).forEach((p, i) => {
      const T = place(p[0], p[1], r() * TAU),
        l = r.a(6, 11),
        d = bow(T(-l, 0), T(0, r.a(-11, 11)), T(l, 0));
      if (i % 3) a += d;
      else b += d;
    });
    return s + S(c[2], 1.9, b) + S(c[3], 1.7, a);
  }
  spread(r, tiny ? 30 : round((R * R) / 22), x, y, R * 0.89, R * 0.86, 0, 0.8).forEach((p, i) => {
    const w = (o.g || 2.1) * r.a(0.85, 1.25),
      d = oval(p[0], p[1], w * (o.flake ? 1.5 : 1), w * 0.66 * (o.flake ? 1.6 : 1), r() * TAU);
    if (i % 2) a += d;
    else b += d;
  });
  s += P(c[2], b) + P(c[3], a);
  for (const [colour, many, size, leaves] of o.bits ?? []) {
    const p = spread(r, many, x, y, R * 0.8, R * 0.76, 0, 0.7);
    s += leaves ? P(colour, p.map((q) => sprig(r, q[0], q[1], size)).join('')) : pins(colour, size * 1.8, p);
  }
  return s;
};
/** Pieces of rolled dough in spiced lentils. */
const dhokli = (r: Rand): Surface => (x, y, R) =>
  P('#E2A941', blob(r, x - R * 0.06, y - R * 0.05, R * 0.86, R * 0.78, 0.1, 11)) +
  rows(spread(r, 9, x, y - 1, R * 0.76, R * 0.72, 0, 0.22), 4, ['#9E6419', '#D7B277', '#EACB95', ['#C79A5C', 1.3]], (p) => {
    const T = place(p[0], p[1], r.a(-0.5, 0.5)),
      z = R * 0.26,
      d = [T(0, -z), T(z * 0.98, 0), T(0, z), T(-z * 0.98, 0)];
    return [poly(down(d, 3.4, 1), 3), poly(down(d, 1.6), 3), poly(d, 3), line(T(-z * 0.4, 0), T(z * 0.3, z * 0.1))];
  }) + S('#7A3F16', 1.8, flecks(r, 10, x, y, R * 0.82, R * 0.78, 1.7)) + herbs(r, 4, x, y, R * 0.7, undefined, 5.4);
/** Cooked down to a paste and stirred. c: ground, light, dark stroke, light stroke. */
const paste = (r: Rand, c: Colours, add?: Topping): Surface => (x, y, R) => {
  const swirl = (n: number, lo: number, hi: number) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const t = r() * TAU,
        g = R * r.a(0.2, 0.84),
        w = r.a(lo, hi) / (g / R + 0.4),
        at = (a: number, k: number): Pt => [x + cos(t + a) * g * k, y + sin(t + a) * g * k * 0.92];
      d += bow(at(0, 1), at(w / 2, r.a(1.02, 1.12) / cos(min(1, w / 2))), at(w, r.a(0.92, 1.04)));
    }
    return d;
  };
  return (
    P(c[1], blob(r, x - 1, y - 1, R * 0.92, R * 0.88, 0.07, 11)) + S(c[2], 2.6, swirl(tiny ? 5 : 9, 0.4, 0.8)) + S(c[3], 1.7, swirl(tiny ? 4 : 8, 0.3, 0.7)) +
    (tiny ? '' : pins(c[2], 1.7, spread(r, 22, x, y, R * 0.84, R * 0.8, 0, 0.9)) + pins(c[3], 1.6, spread(r, 16, x, y, R * 0.8, R * 0.76, 0, 0.9))) +
    (add ? add(r, x, y, R * 0.76, R * 0.7, 0) : '')
  );
};
/** The mark on one bean: a seam, an eye, a spot of light. */
type Mark = (x: number, y: number, t: number, l: number, w: number) => string;
interface Pulse {
  /** Half the length and half the width of one, in shares of the bowl. */
  l: number;
  w: number;
  /** How far it is bent, or whether it has a beak, as a chickpea has. */
  b?: number;
  beak?: boolean;
  /** Side, top, mark. */
  c: Colours;
  /** The mark is a line of this width. */
  stroke?: number;
  mark: Mark;
  herb?: number;
}
/** Beans in their bowl: the ones underneath darker, a mark on those on top. */
const pulse = (r: Rand, o: Pulse): Surface => (x, y, R) => {
  const l = R * o.l,
    w = R * o.w,
    k = tiny ? 1.7 : 1,
    shape = (p: Circle, h: number) => (o.b ? bean(p[0], p[1] + h, l, w, o.b * w, p[2]) : o.beak ? drop(p[0], p[1] + h, l * 1.12, w * 0.98, p[2], 1.12) : oval(p[0], p[1] + h, l, w, p[2])),
    // The third number is the turn of each.
    many = (n: number) => spread(r, round((R * R) / (l * w * n * k)), x, y - 1, R - l * 0.62, R - l * 0.68, 0, 0.5).map((p): Circle => [p[0], p[1], r() * TAU]);
  return P(o.c[0], many(2.6).map((p) => shape(p, 1)).join('')) + rows(many(1.75), tiny ? 2 : 4, [o.c[0], o.c[1], o.stroke ? [o.c[2], o.stroke] : o.c[2]], (p) => [shape(p, l * 0.3), shape(p, 0), o.mark(p[0], p[1], p[2], l, w)]) + (o.herb ? herbs(r, o.herb, x, y, R * 0.6) : '');
};
const eye: Mark = (x, y, t, l, w) => {
  const p = place(x, y, t)(0, -w * 0.5);
  return oval(p[0], p[1], l * 0.28, w * 0.34, t);
};
const seam: Mark = (x, y, t, l, w) => {
  const T = place(x, y, t);
  return bow(T(-l * 0.3, -w * 0.4), T(0, -w * 0.16), T(l * 0.3, -w * 0.4));
};
const spot: Mark = (x, y) => pin([x - 1.1, y - 1]);

// ---------- the foods: which drawing, in which colours ----------
const PANEER = ['#F9ECCD', '#CFB27A'],
  TOFU = ['#F3EAD3', '#C5B58F'],
  SOYA = ['#B07A45', '#7A4D26', '#8E5F33'],
  GRILL = ['#DB8238', '#A5541E', '#6B3417', '#EBA159'],
  RED = ['#A8431F', '#C65C2C', '#7C2C12'],
  ORANGE = ['#BF6424', '#DA8438', '#8E4214'],
  GREEN = ['#4A6326', '#64823A', '#31441A'],
  CREAMY = ['#D6BE8A', '#E8D6A9', '#A98C52'],
  BROWN = ['#7E4722', '#9A5E30', '#552B12'],
  YELLOW = ['#C98E27', '#DDAB45', '#7A4A1C'],
  COCONUT = ['#D8C07A', '#EAD9A3', '#A58A3E'],
  CHICKEN = ['#D9A05A', '#9E6227', '#B97B38'],
  FISH = ['#F0DDB8', '#B9925A', '#D2B27E'];
const DAL = { plain: ['#CE9328', '#E3B248', '#7A4A1C'], pale: ['#D6AC4C', '#E8C873', '#8A5A24'], hot: ['#BE7422', '#D8933A', '#6E3512'], brown: ['#5F3320', '#7B482E', '#C79A6A'], rust: ['#9A5522', '#B9713A', '#5C2C10'] };
const CRUMB = {
  paneer: ['#BF9A50', '#E2C684', '#F0DCA8', '#FBF0D2'],
  tofu: ['#B4862E', '#DDB252', '#EAC76E', '#F6E0A2'],
  soya: ['#55311B', '#7C4C2B', '#9A683D', '#BA8856'],
  egg: ['#BD811C', '#E5AE3C', '#F2C55A', '#FBE08F'],
};
/** Tomato and coriander. */
const bits: Topping = (r, x, y, rx, ry, rot) => P('#B8452A', spread(r, tiny ? 5 : 9, x, y, rx, ry, rot).map((p) => cut(top4(r, p[0], p[1], 4.8))).join('')) + herbs(r, 4, x, y, rx * 0.9, ry * 0.9, 4.5);
const coconut: Topping = (r, x, y, rx, ry, rot) => S('#FBF6E6', 1.7, flecks(r, tiny ? 9 : 22, x, y, rx, ry, 2.2, rot)) + pins(SEED, 2.6, spread(r, 8, x, y, rx, ry, rot));
const seedsOn = (r: Rand, n: number, x: number, y: number, rx: number, ry: number, c: Colours, z: number) => {
  const p = spread(r, n, x, y, rx, ry, 0, 0.7);
  return pins(c[1], z * 2, down(p, 1.6)) + pins(c[0], z * 2, p);
};

/** What kind of thing it is on the plate: this decides where it goes and how much room it takes. */
type Sort = 'glass' | 'bread' | 'long' | 'fold' | 'bowl' | 'heap' | 'pieces' | 'fruit' | 'slices' | 'bits';
interface Food {
  k: Sort;
  /** Its size at 100 g, as a radius: the size grows with the root of the grams. */
  s: number;
  d: Draw;
  /** The size of one, for what comes in pieces that are always as large: a roti, a chilla, a glass. */
  one?: number;
  /** A thing made of a few large pieces: where each of them lies, in shares of the size, for n of them turned by t. */
  at?: (n: number, t: number, g: number) => readonly Circle[];
}
const along = (t: number, u: number, z: number): Circle[] => [[-cos(t) * u, -sin(t) * u, z], [cos(t) * u, sin(t) * u, z]],
  four = (a: number, b: number, z: number): Circle[] => [[-a, -b, z], [a, -b, z], [-a, b, z], [a, b, z]];
const fishAt = (_n: number, t: number) => along(t, 0.55, 0.62).map((q): Circle => [q[0], q[1] - 0.2, q[2]]).concat(along(t, 0.55, 0.62).map((q): Circle => [q[0], q[1] + 0.22, q[2]]));
const skewersAt = (_n: number, t: number): Circle[] => [[0, 0, 0.74], ...along(t, 0.72, 0.58)];
const slabsAt = (): Circle[] => [[-0.48, -0.5, 0.5], [0.5, -0.44, 0.5], [-0.5, 0.18, 0.5], [0.5, 0.24, 0.5], [0, 0.8, 0.5]];

/** The room of n counted pieces: that of the layouts made by hand, or each piece by itself. `z`: how large a single one would be. */
const roomOf = (n: number, z: number): Circle[] => {
  const l = laid(n, {}, z);
  return l.at.map((p): Circle => [p[0], p[1], l.z * 1.04]);
};

/** A drawing with what makes it this food: its colours, what is strewn over it. */
const like = <M>(draw: Shape<M>, m: NoInfer<M> & Lie): Draw => (r, x, y, R, o) => draw(r, x, y, R, { ...o, ...m });
const inBowl = (ground: string, fill: (r: Rand) => Surface): Draw => (r, x, y, R) => bowl(x, y, R, ground, fill(r));
const soupB = (c: Colours, m: Soup = {}) => inBowl(c[0], (r) => soup(r, c, m));
const curryB = (c: Colours, m: Curry) => inBowl(c[0], (r) => curry(r, c, m));
const porridgeB = (c: Colours, m: Porridge) => inBowl(c[0], (r) => porridge(r, c, m));
const pulseB = (ground: string, m: Pulse) => inBowl(ground, (r) => pulse(r, m));

let table: Map<string, Food> | null = null;
/** Every food of the dishes, by the name it has in src/data/plan.json. Put together when the first picture is asked for. */
function foods(): Map<string, Food> {
  if (table) return table;
  const F = new Map<string, Food>();
  const put = (names: string, k: Sort, s: number, d: Draw, more: Partial<Food> = {}) => names.split('|').forEach((n) => F.set(n, { k, s, d, ...more }));
  // breads and thin pancakes
  const bread = (name: string, c: Bread, one: number, m: Round = {}) => put(name, 'bread', 0, like(breads, { c, ...m }), { one });
  bread('roti', WHEAT, 48);
  bread('paushtik roti', GRAIN, 47, { th: 3 });
  bread('makki ki roti', CORN, 47, { th: 4, w: 0.035 });
  bread('methi thepla', METHI, 47);
  bread('khakhra', CRISP, 46, { th: 1.6 });
  bread('plain dosa', CRISP, 52, { th: 2 });
  bread('jowar dosa', LACE, 48, { th: 2, w: 0.03 });
  bread('rava dosa', RAVA, 52, { th: 2, w: 0.03 });
  // rice and grains
  put('boiled rice', 'heap', 36, like(rice, {}));
  put('jeera pulao', 'heap', 36, like(rice, { c: ['#BFA977', '#E6D6AE', '#F6ECCF', '#CDB988'], add: (r, x, y, rx, ry, rot) => S('#6E4522', 1.9, flecks(r, 16, x, y, rx, ry, 2, rot)) + herbs(r, 2, x, y, rx * 0.5) }));
  put('lemon rice', 'heap', 36, like(rice, { c: ['#B78F2C', '#EACA5C', '#F7E08B', '#D2AC40'], add: (r, x, y, rx, ry, rot) => pins(SEED, 2.8, spread(r, 12, x, y, rx, ry, rot)) + P('#4F7030', spread(r, 5, x, y, rx, ry, rot).map((p) => drop(p[0], p[1], 5.4, 2.4, r() * TAU)).join('')) }));
  put('vegetable pulao', 'heap', 34, like(rice, { c: ['#C2A766', '#E9D8A6', '#F7EDCB', '#D2BB80'], add: (r, x, y, rx, ry, rot) => dice(r, 9, x, y, rx, ry, rot, 5.6, CARROT, 1) + peasOn(r, 9, x, y, rx, ry, rot, 3.2) }));
  put('chana dal pulao', 'heap', 36, like(rice, {
    c: ['#BB9A56', '#E4CC92', '#F4E5BE', '#CDB175'],
    add: (r, x, y, rx, ry, rot) => {
      const p = spread(r, 26, x, y, rx, ry, rot, 0.6);
      return P('#A8711C', p.map((q) => oval(q[0], q[1] + 1.4, 3.6, 2.7, 0.4)).join('')) + P('#DFA43A', p.map((q) => oval(q[0], q[1], 3.6, 2.7, 0.4)).join('')) + S('#6E4522', 1.8, flecks(r, 10, x, y, rx, ry, 1.8, rot)) + herbs(r, 3, x, y, rx * 0.7);
    },
  }));
  put('quinoa khichdi', 'bowl', 24, porridgeB(['#B98C3A', '#D3AC58', '#A67A2B', '#EFDCA4'], { g: 2.2, bits: [['#E28A3A', 8, 3], ['#7F9F43', 9, 3.1], [HERB, 3, 5, true]] }));
  put('poshtik khichdi', 'bowl', 24, porridgeB(['#C99B3E', '#DFBB62', '#C08E30', '#F0D991'], { g: 2.6, bits: [['#7F9F43', 10, 3.1], ['#C5522F', 8, 2.8], [HERB, 4, 5, true]] }));
  put('dalia khichdi', 'bowl', 25, porridgeB(['#B98B45', '#D2A762', '#A2742F', '#EACB8F'], { g: 2.5, bits: [['#7F9F43', 9, 3], ['#E28A3A', 8, 2.8], [HERB, 3, 5, true]] }));
  put('dal dhokli', 'bowl', 24, inBowl('#CC8F2A', dhokli));
  // lentils
  put('plain dal|plain toor dal', 'bowl', 25, soupB(DAL.plain));
  put('yellow split pea dal', 'bowl', 25, soupB(DAL.plain, { split: ['#F0C861', '#B67E1F'], herb: 2 }));
  put('moong dal|dhuli moong dal', 'bowl', 25, soupB(DAL.pale, { split: ['#F2DA94', '#C2953A'], herb: 2 }));
  put('khatti dal', 'bowl', 25, soupB(DAL.hot, { leaf: '#4F7030', herb: 1 }));
  put('chana dal', 'bowl', 25, soupB(['#C08224', '#D59A38', '#6E3F16'], { split: ['#EDB74A', '#9E6618'], herb: 2 }));
  put('dal makhani|moti mahal dal', 'bowl', 25, soupB(DAL.brown, { cream: '#F1E3CB', herb: 1 }));
  put('veg dhansak dal', 'bowl', 25, soupB(DAL.rust, { veg: ['#E09A3C', '#8E4A18'], herb: 2 }));
  put('arhar dal with palak', 'bowl', 25, soupB(DAL.plain, { leaf: '#4B6A2C', herb: 1 }));
  // beans in a bowl
  put('boiled chickpeas', 'bowl', 25, pulseB('#825C2B', { beak: true, l: 0.155, w: 0.15, c: ['#A5773A', '#E4C283', '#BC8D4A'], stroke: 1.5, mark: seam }));
  put('boiled white beans', 'bowl', 25, pulseB('#8E7B51', { l: 0.185, w: 0.115, b: 0.5, c: ['#B3A075', '#F3EAD2', '#D2C299'], stroke: 1.4, mark: seam }));
  put('boiled butter beans', 'bowl', 25, pulseB('#8C784A', { l: 0.24, w: 0.165, b: 0.42, c: ['#AE9A6A', '#F0E3C1', '#D3C190'], stroke: 1.7, mark: seam }));
  put('boiled lobia', 'bowl', 25, pulseB('#7D6336', { l: 0.155, w: 0.105, b: 0.42, c: ['#9C7C48', '#EBD8AF', '#3D2A1E'], mark: eye }));
  put('boiled val', 'bowl', 25, pulseB('#80602F', { l: 0.165, w: 0.118, b: 0.2, c: ['#86612F', '#D0A76C', '#F3E8CB'], stroke: 1.8, mark: seam }));
  put('boiled urad', 'bowl', 25, pulseB('#3A3530', { l: 0.105, w: 0.076, c: ['#211E1B', '#504A42', '#CFC7B6'], stroke: 1.5, mark: spot }));
  put('boiled matki', 'bowl', 25, pulseB('#5E3D1E', { l: 0.102, w: 0.074, c: ['#5F3D1C', '#A9773F', '#D6AB72'], stroke: 1.5, mark: spot }));
  put('boiled whole moong', 'bowl', 25, pulseB('#4B5423', { l: 0.102, w: 0.077, c: ['#454E1F', '#8A9743', '#C2CB80'], stroke: 1.5, mark: spot }));
  put('sprouted dry peas', 'bowl', 25, pulseB('#7B7E3C', { l: 0.145, w: 0.138, c: ['#767C3A', '#C5C979', '#EAEAB6'], stroke: 2.2, mark: spot }));
  put('boiled soybeans', 'bowl', 27, pulseB('#7E6230', { l: 0.14, w: 0.12, c: ['#977A40', '#E3CC93', '#F8ECC8'], stroke: 2, mark: spot }));
  const inGravy = (g: Colours, m: Pulse) => inBowl(g[0], (r) => (x, y, R) => P(g[1], blob(r, x, y, R * 0.92, R * 0.86, 0.06, 11)) + pulse(r, m)(x, y, R * 0.94));
  put('plain rajma', 'bowl', 25, inGravy(['#8A3B22', '#A34C2C'], { c: ['#561812', '#912E23', '#C96F62'], l: 0.185, w: 0.115, b: 0.4, stroke: 1.8, mark: spot, herb: 2 }));
  put('soyabean curry', 'bowl', 27, inGravy(['#A2602A', '#BE7838'], { c: ['#8A5A24', '#E2C489', '#F6E8C0'], l: 0.145, w: 0.12, stroke: 1.9, mark: spot, herb: 2 }));
  // curries
  put('matar paneer', 'bowl', 25, curryB(ORANGE, { cube: PANEER, peas: 13, herb: 2 }));
  put('paneer curry|paneer lababdar', 'bowl', 26, curryB(ORANGE, { cube: PANEER, cream: '#F6E3C4' }));
  put('kadhai paneer', 'bowl', 25, curryB(RED, { cube: PANEER, strips: true }));
  put('palak paneer', 'bowl', 25, curryB(GREEN, { cube: PANEER, n: 7, herb: 0 }));
  put('methi malai paneer', 'bowl', 28, inBowl(CREAMY[0], (r) => (x, y, R) => curry(r, CREAMY, { cube: PANEER, herb: 0 })(x, y, R) + P('#4F6B2C', spread(r, 12, x, y, R * 0.8).map((p) => drop(p[0], p[1], r.a(3.4, 5), 2, r() * TAU)).join(''))));
  put('veg paneer stew', 'bowl', 26, inBowl(COCONUT[0], (r) => (x, y, R) => curry(r, COCONUT, { cube: PANEER, n: 5, herb: 0 })(x, y, R) + dice(r, 8, x, y, R * 0.76, R * 0.72, 0, 7, CARROT, 1) + peasOn(r, 9, x, y, R * 0.76, R * 0.72, 0)));
  put('soya chunks korma', 'bowl', 26, curryB(CREAMY, { lump: SOYA, lz: 0.22 }));
  put('egg curry', 'bowl', 25, curryB(ORANGE, { egg: true }));
  put('butter chicken|tomato chicken|creamy chicken', 'bowl', 25, curryB(ORANGE, { lump: CHICKEN, n: 6, lz: 0.32, cream: '#F6E3C4', herb: 2 }));
  put('chicken curry|handi chicken|shahi chicken masala|mutton yakhni', 'bowl', 25, curryB(BROWN, { lump: CHICKEN, n: 6, lz: 0.32 }));
  put('palak mutton', 'bowl', 25, curryB(GREEN, { lump: ['#A9713F', '#6E4320', '#8A5730'], n: 6, lz: 0.31, herb: 0 }));
  put('chicken yakhni', 'bowl', 24, curryB(CREAMY, { lump: CHICKEN, n: 6, lz: 0.31 }));
  put('fish curry|Bengal fish curry', 'bowl', 25, curryB(YELLOW, { lump: FISH, n: 4, lz: 0.4 }));
  put('fish in coconut milk', 'bowl', 24, curryB(COCONUT, { lump: FISH, n: 4, lz: 0.4 }));
  put('keema matar', 'bowl', 25, inBowl(BROWN[0], (r) => (x, y, R) => crumbs(r, x, y, R * 0.82, { c: ['#4F2B16', '#744324', '#915B33', '#AE7545'] }) + peasOn(r, 13, x, y, R * 0.76, R * 0.72, 0)));
  put('dry soya chunks', 'bowl', 52, curryB(BROWN, { lump: SOYA, n: 10, lz: 0.22 }));
  // paneer and tofu as they are; what a dish makes of them is in cooked()
  put('paneer', 'pieces', 34, (r, x, y, R, o) => cubes(r, x, y, R, { ...o, c: PANEER, z: max(14, R * 0.44) }));
  put('paneer tikka', 'pieces', 30, like(skewers, { c: GRILL }), { at: skewersAt });
  put('firm tofu', 'pieces', 30, (r, x, y, R, o) => cubes(r, x, y, R, { ...o, c: TOFU, z: max(14, R * 0.4) }));
  // curd and porridge
  put('low-fat hung curd', 'bowl', 25, inBowl('#E6DFCE', curd));
  put('sweet dalia|meetha daliya', 'bowl', 27, porridgeB(['#B88442', '#CFA05C', '#A06F30', '#E9C88F'], { g: 2.6 }));
  put('rava daliya', 'bowl', 26, porridgeB(['#CDB079', '#E0C893', '#BD9D61', '#F3E5C0'], { g: 1.8 }));
  put('dal suji daliya', 'bowl', 27, porridgeB(['#CDA44A', '#E2C06C', '#BC8F36', '#F3DFA4'], { g: 1.9 }));
  put('dalia moong dal', 'bowl', 38, porridgeB(['#BE9440', '#D7B25F', '#A87C2C', '#F0D997'], { g: 2.7, bits: [[HERB, 3, 4.6, true]] }));
  put('sprouted moong daliya|namkeen daliya', 'bowl', 25, porridgeB(['#B98F49', '#D2AC67', '#A27832', '#ECD198'], { g: 2.5, bits: [['#8A9743', 11, 3], [HERB, 3, 4.8, true]] }));
  put('seviyan porridge', 'bowl', 27, porridgeB(['#D9C59B', '#EDDDB8', '#CDB27C', '#F9EED3'], { threads: true }));
  put('oatmeal porridge', 'bowl', 25, porridgeB(['#C9B188', '#DECAA3', '#BFA374', '#F1E3C5'], { flake: true }));
  put('poha with curd', 'bowl', 27, porridgeB(['#DDD4C0', '#F3ECDC', '#CFC3A8', '#FDFAF1'], { flake: true, bits: [[SEED, 9, 1.4], [HERB, 4, 4.8, true]] }));
  // breakfast from the pan and the steamer
  const PANC: Pancake = { edge: '#A87B22', base: '#E0B04A', toast: '#CC9233', char: '#96601F', crisp: '#C98F34', fleck: '#6A8638' },
    OMEL: Pancake = { edge: '#C08A22', base: '#F3C75A', toast: '#E4AF42', char: '#C1862B', crisp: '#DDA63C', fleck: '#6A8638' };
  put('paneer chilla', 'fold', 31, like(folds, { n: 2, c: { ...PANC, base: '#E4B95A' }, crumb: true }));
  put('besan chilla', 'fold', 27, like(folds, { c: PANC }), { one: 48 });
  put('moong dal chilla', 'fold', 40, like(folds, { n: 2, c: { edge: '#8E7A2A', base: '#CDB457', toast: '#B09339', char: '#7F5E20', crisp: '#B2933B', fleck: '#5E7A35' } }));
  put('plain omelette', 'fold', 46, like(folds, { n: 1, c: OMEL, th: 5 }));
  put('corn omelette', 'fold', 31, (r, x, y, R, o) => folds(r, x, y, R, { ...o, n: 2, c: OMEL, th: 5 }) + pins('#FBE39A', 5, spread(r, 10, x, y, R * 0.56)));
  put('uttapam', 'pieces', 43, (r, x, y, R) => round1(r, x, y, R, { edge: '#B98A47', base: '#EDD6A2', light: '#F4E3B9', toast: '#D6AC66', char: '#B17C3E' }, false, { th: 5 }) + P('#C2492C', spread(r, 11, x, y, R * 0.8).map((p) => poly(top4(r, p[0], p[1], 6.6), 1.4)).join('')) + S('#E3C5D2', 2.2, flecks(r, 9, x, y, R * 0.8, R * 0.76, 3.2)) + herbs(r, 8, x, y, R * 0.76));
  put('paneer masala dosa', 'long', 32, dosa);
  put('idli', 'pieces', 40, like(idlis, { c: ['#F2EAD7', '#C2B594', '#FCF7EB'] }), { at: (n) => (n > 6 || n < 3 ? roomOf(n, 0.88) : n > 4 ? [[-0.4, 0, 0.62], [0.4, 0, 0.62], [0, -0.5, 0.5], [0, 0.5, 0.5]] : four(0.44, 0.4, 0.5)) });
  put('rava idli', 'pieces', 42, like(idlis, { c: ['#EDDDB4', '#BDA26C', '#F6EACA', '#4A3322', '#6A8638'] }), { at: (n) => (n > 6 || n < 3 ? roomOf(n, 0.88) : n > 3 ? four(0.44, 0.4, 0.5) : [[-0.45, -0.28, 0.52], [0.47, -0.32, 0.52], [0.04, 0.44, 0.52]]) });
  put('khaman dhokla', 'pieces', 34, (r, x, y, R, o) => squares(r, x, y, R, { ...o, n: o.grams > 200 ? 6 : 4, c: ['#EBC24E', '#C08F2B', '#D3A336', SEED, HERB] }), { at: (_n, t, g) => (g > 200 ? along(t, 0.4, 0.72) : four(0.36, 0.38, 0.62)) });
  put('besan suji dhokla', 'pieces', 38, like(squares, { n: 4, c: ['#EFD98F', '#C2A24C', '#D9BE6C', SEED, HERB] }), { at: () => four(0.36, 0.38, 0.62) });
  put('handvo', 'pieces', 40, like(squares, { n: 2, c: ['#C98A3A', '#8E6A2C', '#A86C28', '#F4E6C2', HERB] }));
  const POHA = ['#AF8A38', '#DDBB62', '#EACF82', '#F8E8B6'],
    MOONG = ['#93A34B', '#5E6B2C'],
    CHANA = ['#C98E45', '#8A5A24'];
  put('sprouted moong poha', 'heap', 33, like(flakes, { c: POHA, add: (r, x, y, rx, ry) => seedsOn(r, 13, x, y, rx, ry, MOONG, 3.4) + S('#F5EFD8', 1.8, flecks(r, 8, x, y, rx, ry, 3)) + herbs(r, 4, x, y, rx * 0.8) }));
  put('poha and roasted chana', 'heap', 47, like(flakes, { c: POHA, add: (r, x, y, rx, ry) => seedsOn(r, 12, x, y, rx, ry, CHANA, 3.7) + herbs(r, 4, x, y, rx * 0.8) }));
  put('channa murmura', 'heap', 50, like(flakes, { c: ['#B5A270', '#E6D9B4', '#F1E7CB', '#FCF7E8'], add: (r, x, y, rx, ry) => seedsOn(r, 15, x, y, rx, ry, CHANA, 3.7) + herbs(r, 3, x, y, rx * 0.8) }));
  const SUJI = ['#BFA266', '#E6D19B', '#D2B677', '#F8EDCB'];
  put('vegetable upma|rava upma', 'heap', 35, like(granules, { c: SUJI, add: (r, x, y, rx, ry, rot) => dice(r, 10, x, y, rx, ry, rot, 5.4, CARROT, 1) + peasOn(r, 10, x, y, rx, ry, rot, 3.2) + pins(SEED, 2.5, spread(r, 10, x, y, rx, ry)) }));
  put('sprouts upma', 'heap', 36, like(granules, { c: SUJI, add: (r, x, y, rx, ry) => seedsOn(r, 15, x, y, rx, ry, MOONG, 3.3) + S('#FBF7E6', 1.8, flecks(r, 9, x, y, rx, ry, 3)) + herbs(r, 3, x, y, rx * 0.8) }));
  // sprouts, roasted soya, nuts
  const GREENSP = ['#6B7533', '#A8AE68', '#96A64D', '#C2CC84'];
  put('stir-fried moong sprouts', 'heap', 30, like(sprouts, { c: GREENSP }));
  put('sprouted moong salad', 'heap', 32, (r, x, y, R, o) => sprouts(r, x, y, R, { ...o, c: GREENSP }) + P('#C2492C', spread(r, 9, x, y, R * 0.84, R * 0.66).map((p) => poly(top4(r, p[0], p[1], 6.4), 1.4)).join('')) + herbs(r, 5, x, y, R * 0.7));
  put('stir-fried sprouted lentils', 'heap', 29, like(sprouts, { c: ['#7C4B22', '#B98A52', '#BB7A3C', '#DDA768'] }));
  put('roasted soya', 'bits', 48, like(balls, { z: 4.3, c: ['#9C7136', '#D9AC68', '#F0D09A'] }));
  put('almonds', 'bits', 68, (r, x, y, R, o) => nuts(r, x, y, R, { l: 8.2, w: 2.2, c: ['#B0703F', '#74421F', '#C98E5C'], one: almond, many: min(NUTS, max(6, round(o.grams / (tiny ? 2.4 : 1.2)))) }));
  put('pumpkin seeds', 'bits', 47, (r, x, y, R, o) => nuts(r, x, y, R, { l: 5, c: ['#97AB6B', '#5C7135', '#C9D6A2'], one: pumpkinSeed, many: tiny ? 14 : min(NUTS, round(o.grams * 1.35)) }));
  put('walnuts', 'bits', 80, (r, x, y, R, o) => nuts(r, x, y, R, { l: 10.6, c: ['#CFA36B', '#8F6737', '#A07848'], one: walnut, many: o.grams > 14 ? 6 : 3 }));
  put('roasted peanuts', 'bits', 48, peanuts);
  // cooked vegetables
  put('cooked spinach|bathua bhujia', 'heap', 31, like(greens, {}));
  put('cooked chaulai', 'heap', 31, like(greens, { stems: '#9A4654' }));
  put('cooked sarson leaves', 'heap', 31, like(greens, { c: MUSTARD, stems: '#A5B25F' }));
  const SAAG = ['#435620', '#5A722D', '#44591F', '#86A04E'],
    BHARTA = ['#4E3122', '#74503A', '#553626', '#A5795A'];
  put('sarson ka saag', 'bowl', 27, inBowl(SAAG[0], (r) => paste(r, SAAG)));
  put('palak mushroom', 'heap', 33, like(greens, { add: (r, x, y, rx, ry, rot) => mushrooms(r, 5, x, y, rx, ry, rot, 8.4) }));
  put('gajar methi', 'heap', 31, like(greens, { add: (r, x, y, rx, ry, rot) => dice(r, tiny ? 8 : 14, x, y, rx * 1.15, ry * 1.15, rot, 8, CARROT) }));
  put('aloo methi|palak aloo', 'heap', 36, like(greens, { add: (r, x, y, rx, ry, rot) => dice(r, 7, x, y, rx * 1.2, ry * 1.2, rot, 11, POTATO) }));
  const sauced = (g: Colours, more: Draw): Draw => (r, x, y, R, o) => mound(r, x, y, R * 1.06, R * 0.88, o.rot || 0, g, 0.06) + more(r, x, y, R, o);
  put('mushroom matar|matar mushroom', 'heap', 34, sauced(['#7C4420', '#A5622F'], (r, x, y, R) => peasOn(r, tiny ? 12 : 24, x, y, R * 0.94, R * 0.74, 0, 3.9) + mushrooms(r, 6, x, y, R * 0.84, R * 0.64, 0, 9)));
  put('matar sabzi', 'heap', 31, sauced(['#8A4A1E', '#B8692F'], (r, x, y, R) => peasOn(r, tiny ? 18 : 40, x, y, R * 0.94, R * 0.75, 0, 4.3) + herbs(r, 3, x, y, R * 0.7)));
  put('aloo matar', 'heap', 31, sauced(['#8A4A1E', '#BE7434'], (r, x, y, R) => dice(r, 7, x, y, R * 0.92, R * 0.7, 0, 12, POTATO) + peasOn(r, 16, x, y, R * 0.92, R * 0.72, 0, 4.2) + herbs(r, 2, x, y, R * 0.6)));
  put('cooked broccoli|broccoli sabzi', 'heap', 33, like(florets, { c: ['#3E5F28', '#5C8135', '#71953F', '#BFD08F', '#8FA75C', '#8FB058'] }));
  put('cooked cauliflower', 'heap', 33, like(florets, { c: ['#C9B686', '#EBDEBD', '#F6EED7', '#D5DCAA', '#A9B57B', '#DCCBA0'] }));
  put('gobhi musallam', 'heap', 35, (r, x, y, R, o) => florets(r, x, y, R, { ...o, c: ['#9C5A25', '#D9994E', '#E6B068', '#DDBB7A', '#A67A38', '#B87434'] }) + herbs(r, 3, x, y, R * 0.6));
  put('coconut gobhi sabzi', 'heap', 33, (r, x, y, R, o) => florets(r, x, y, R, { ...o, c: ['#BE9C48', '#EBD083', '#F3DFA0', '#D3D498', '#A8A860', '#D2B260'] }) + S('#FFFBF0', 1.5, flecks(r, 14, x, y, R * 0.8, R * 0.6, 2)));
  put('aloo gobhi', 'heap', 36, (r, x, y, R, o) => florets(r, x, y, R, { ...o, n: 5, c: ['#AE8533', '#E6C56E', '#F0D791', '#D0D08E', '#A3A252', '#C9A248'] }) + dice(r, 5, x, y + 2, R * 0.9, R * 0.66, 0, 11, POTATO) + herbs(r, 3, x, y, R * 0.6));
  put('cooked bhindi|bhindi sabzi', 'heap', 31, like(okra, {}));
  put('bharwa bhindi', 'heap', 37, like(okra, { masala: true }));
  put('cooked french beans', 'heap', 31, like(cutBeans, {}));
  put('cooked lobia phali', 'heap', 31, like(cutBeans, { c: ['#3F5A28', '#587833', '#86A353'], w: 4.2, l: 11 }));
  put('beans foogath|beans thoran', 'heap', 33, like(cutBeans, { l: 5, den: 34, add: coconut }));
  put('cooked drumstick', 'heap', 32, drumsticks);
  put('cooked pumpkin', 'heap', 31, (r, x, y, R, o) => cubes(r, x, y, R, { ...o, c: ['#E6963A', '#B4611E'], z: max(13, R * 0.38) }));
  put('cooked petha', 'heap', 31, (r, x, y, R, o) => cubes(r, x, y, R, { ...o, c: ['#E3E8C6', '#A9B582'], z: max(13, R * 0.38) }));
  put('cooked lauki', 'heap', 33, (r, x, y, R, o) => slices(r, x, y, R, { ...o, n: tiny ? 5 : 7, grid: 3, z: R * 0.35, c: ['#B9CC82', '#83994F'], face: gourdFace, h: 5 }));
  put('cooked tori|cooked tori squash', 'heap', 33, (r, x, y, R, o) => slices(r, x, y, R, { ...o, n: tiny ? 6 : 8, grid: 3, z: R * 0.34, c: ['#7C9A48', '#546E2C'], face: gourdFace, h: 4 }));
  put('cooked cabbage', 'heap', 31, like(strips, { c: [['#9AA863', '#C3D08C'], ['#A8B273', '#E3E8C2'], ['#8A9C52', '#A9BF6C']], e: '#F4F6E0', w: 2.7, l: 11, den: 34, bend: 0.8, h: 2 }));
  put('raw papaya thoran', 'heap', 35, like(strips, { c: [['#A8A35F', '#E6E3B4'], ['#A8A35F', '#D5D898']], w: 1.7, l: 9.5, den: 24, bend: 0.8, h: 1.8, add: coconut }));
  put('cooked capsicum', 'heap', 33, like(strips, { c: [['#43632A', '#6C9139'], ['#43632A', '#7FA446']], e: '#BDD486', w: 4.6, l: 8.6, den: 62, bend: 0.55, h: 3.2 }));
  put('green peas', 'heap', 31, like(balls, { z: 4.9, c: ['#4F6E27', '#86A646', '#B2CB78'] }));
  put('baingan bharta', 'bowl', 28, inBowl(BHARTA[0], (r) => paste(r, BHARTA, bits)));
  put('boiled karela', 'heap', 32, karela);
  put('bharwa karela', 'heap', 41, like(stuffed, { n: 2, long: true, c: ['#7E9A46', '#4D672B', '#A9BE72'] }));
  put('bharwa tinde', 'heap', 35, like(stuffed, { n: 3, c: ['#B3C67C', '#7C9148', '#D5E0AA'] }));
  put('bharwa capsicum', 'heap', 37, like(stuffed, { n: 2, c: ['#6D963C', '#456827', '#9DBF66'] }));
  put('stuffed tomatoes', 'heap', 37, like(stuffed, { n: 2, c: ['#D2502F', '#93301A', '#EB8162'] }));
  put('kamal kakdi sabzi', 'heap', 36, (r, x, y, R, o) => slices(r, x, y, R, { ...o, n: 5, grid: 3, z: R * 0.42, c: ['#B5793C', '#7A4A1E'], face: lotusFace, h: 4 }) + herbs(r, 2, x, y, R * 0.6));
  put('vegetable jalfrezi', 'heap', 33, like(strips, { sauce: ['#7C3417', '#B25527'], c: [BEAN, LONGCARROT, PALE, REDP], w: 2.7, l: 7.4, n: 24, bend: 0.3 }));
  put('avial', 'heap', 35, like(strips, { sauce: ['#BFA562', '#E9DAA8'], c: [BEAN, LONGCARROT, GOURD], w: 2.7, l: 7.4, n: 22, bend: 0.3, add: coconut }));
  put('vegetable coconut curry', 'bowl', 28, inBowl(COCONUT[0], (r) => (x, y, R) =>
    P(COCONUT[1], blob(r, x - 1, y - 1, R * 0.88, R * 0.8, 0.07, 11)) +
    rows(spread(r, tiny ? 9 : 15, x, y, R * 0.72, R * 0.68, 0, 0.4), 2, [...BEAN, ...LONGCARROT, '#BFA562', '#F6EBCB'], (p, i) => {
      const T = place(p[0], p[1], r() * TAU),
        l = r.a(4.6, 7),
        q = ['', '', '', '', '', ''];
      q[(i % 3) * 2] = strip(T, l, 2.5, 1.5, 2.2);
      q[(i % 3) * 2 + 1] = strip(T, l, 2.5, 1.5);
      return q;
    }) + P('#4F7030', spread(r, 3, x, y, R * 0.6).map((p) => drop(p[0], p[1], 5.6, 2.3, r() * TAU)).join(''))));
  // raw, cut into rounds
  put('tomato', 'slices', 31, (r, x, y, R, o) => slices(r, x, y, R, { ...o, n: o.grams > 100 ? 4 : 3, z: R * 0.54, c: ['#C2402A', '#8E2A18'], face: tomatoFace }));
  put('cucumber', 'slices', 31, (r, x, y, R, o) => slices(r, x, y, R, { ...o, n: o.grams > 100 ? 6 : 5, z: R * 0.44, c: ['#54793A', '#385626'], face: cucumberFace }));
  put('capsicum', 'slices', 32, capsicum);
  // fruit
  const twoHalves: Food['at'] = (_n, t) => along(t, 0.62, 0.66);
  put('papaya', 'fruit', 32, papaya, { at: twoHalves });
  put('guava', 'fruit', 37, guavas, { at: (n) => (n > 2 ? roomOf(2 * n, 1.08) : n > 1 ? four(0.52, 0.5, 0.56) : [[-0.42, -0.26, 0.66], [0.48, 0.3, 0.66]]) });
  put('pear', 'fruit', 36, (r, x, y, R, o) => pomes(r, x, y, R, { ...o, n: o.grams > 160 ? 2 : 1, pear: true, c: ['#B1B650', '#7A8030', '#F6ECCB', '#E6D8A8'] }));
  put('apple', 'fruit', 34, like(pomes, { c: ['#B5382E', '#7C211B', '#F8ECCB', '#E8D8A6'] }), { at: (n) => (n > 2 ? roomOf(n, 0.78) : [[0, 0, 0.96]]) });
  put('banana', 'fruit', 40, bananas, { at: (n, t) => (n > 2 ? [[0, 0, 0.84]] : [[0, 0.1, 0.46], ...along(t, 0.72, 0.4)]) });
  put('orange', 'fruit', 35, oranges, { at: (n) => (n > 2 ? roomOf(2 * n, 1.08) : n > 1 ? four(0.53, 0.48, 0.56) : [[-0.38, -0.28, 0.68], [0.44, 0.3, 0.68]]) });
  put('pineapple', 'fruit', 34, pineapple, { at: () => [[-0.42, -0.4, 0.6], [0.46, -0.24, 0.6], [-0.04, 0.46, 0.6]] });
  put('watermelon', 'fruit', 27, watermelon, { at: () => [[-0.36, 0.1, 0.62], [0.3, 0.24, 0.72], [-0.1, -0.3, 0.6]] });
  put('muskmelon', 'fruit', 29, melon, { at: (_n, t) => [[0, -0.42, 0.62], [0, 0.46, 0.62], ...along(t, 0.66, 0.56)] });
  put('mango', 'fruit', 33, mango, { at: (_n, _t, g) => (g > 160 ? [[-0.42, -0.32, 0.7], [0.4, 0.34, 0.7]] : along(-0.35, 0.42, 0.68)) });
  put('grapes', 'fruit', 33, grapes);
  put('pomegranate', 'fruit', 36, pomegranate, { at: () => [[-0.2, -0.14, 0.82], [0.44, 0.44, 0.52]] });
  // eggs, chicken, fish
  const eggsAt = (n: number): Circle[] => (n > 4 ? roomOf(2 * n, 0.96) : [[0, 0, 0.96]]);
  put('boiled egg', 'pieces', 33, like(eggs, {}), { at: eggsAt });
  put('egg white', 'pieces', 38, like(eggs, { white: true }), { at: eggsAt });
  put('egg bhurji|anda bhujia', 'heap', 29, like(crumbs, { c: CRUMB.egg, z: 1.2, add: bits }));
  put('palak mushroom egg bhurji', 'heap', 28, like(crumbs, { c: CRUMB.egg, z: 1.2, add: (r, x, y, rx, ry, rot) => P('#4F6E30', spread(r, 13, x, y, rx, ry, rot).map((p) => drop(p[0], p[1], r.a(5, 7), r.a(2.6, 3.6), r() * TAU)).join('')) + mushrooms(r, 4, x, y, rx, ry, rot, 7.4) }));
  put('roasted chicken breast', 'pieces', 31, like(carved, { c: ['#F1DFBE', '#B9793A', '#DCC193'] }));
  put('roast chicken', 'pieces', 30, like(legs, { c: ['#C9833A', '#8A4D1B', '#6E3814', '#DDA05A'] }));
  put('tandoori chicken', 'pieces', 30, like(legs, { c: ['#C4502A', '#852D13', '#5E1F10', '#DB7747'] }));
  put('grilled fish', 'pieces', 30, like(fillet, { c: ['#F3E8D2', '#C39A5D', '#A8753A', '#D9C5A0'] }), { at: fishAt });
  put('basa fish', 'pieces', 30, like(fillet, { plain: true, c: ['#F7F0E1', '#CDB184', '#A8753A', '#DDCDB0'] }), { at: fishAt });
  put('tuna', 'pieces', 28, like(crumbs, { c: ['#A87A5A', '#D3A888', '#E3BFA2', '#F0D6BF'], z: 1.3 }));
  put('tandoori fish', 'pieces', 30, like(chunks, { c: ['#D0662F', '#8D3A14', '#5E2610', '#E28E55'] }));
  put('hariyali fish tikka', 'pieces', 30, like(chunks, { c: ['#8BA04A', '#56692A', '#3C4A1C', '#B1C377'] }));
  put('lemon chicken', 'heap', 30, (r, x, y, R, o) => chunks(r, x, y, R, { ...o, plain: true, c: ['#E3AE54', '#A97625', '#8A5A1C', '#F0CB83'] }) + herbs(r, 5, x, y, R * 0.7));
  put('afghani chicken', 'heap', 30, (r, x, y, R, o) => chunks(r, x, y, R, { ...o, c: ['#EBD3A2', '#B08D52', '#8F5C2A', '#F7E8C6'] }) + herbs(r, 3, x, y, R * 0.5));
  return (table = F);
}

// ---------- drinks: what is in the glass ----------
const MILK = ['#FAF6EA', '#E3DCCA', '#FFFFFF'],
  SHAKE = ['#F0DFC0', '#DAC399', '#FBF2DE'],
  THIN = ['#EDE1C8', '#D3C19D', '#FBF6E8'];
/** The fruit that is blended with the whey, by the first word of the dish's name. */
const JUICE = new Map([
  ['papaya', ['#F3BC8A', '#DE9A62', '#FBDDBE']],
  ['mango', ['#F6CB6E', '#DFA944', '#FCE4AC']],
  ['banana', ['#F5E6B8', '#DFCB92', '#FFF8E0']],
  ['apple', ['#F0E2B9', '#D8C690', '#FCF5DC']],
  ['pineapple', ['#F5DE92', '#DEC067', '#FCF0C4']],
  ['guava', ['#F3CFBC', '#DDAC95', '#FBE6DA']],
]);
const WHEY = 'whey protein',
  isMilk = (food: string) => food === 'toned milk' || food === 'buttermilk';
const cup = (c: Colours, one: number): Food => ({ k: 'glass', s: 0, one, d: (r, x, y, R) => glass(r, x, y, R, c) });

// ---------- from a dish to its picture ----------
/** A food nobody has drawn yet: a heap of something cooked. */
const PLAIN: Food = { k: 'heap', s: 33, d: like(granules, { c: ['#A48C66', '#D9C7A2', '#C2AB82', '#EBDFC3'] }) };
/** How a food is drawn. The paneer, tofu or soya of a dish is what the dish's name says is made of it. */
function drawing(food: string, name: string): Food {
  const n = name.toLowerCase().split(' with ')[0],
    base = food === 'firm tofu' ? 'tofu' : food === 'paneer' ? 'paneer' : food === 'dry soya chunks' ? 'soya' : '';
  if (!base || !(n.startsWith(base) || n.startsWith('tawa ' + base))) return foods().get(food) ?? PLAIN;
  const by = <T>(soya: T, paneer: T, tofu: T) => (base === 'soya' ? soya : base === 'paneer' ? paneer : tofu),
    sauce = (c: Colours, m: Curry = {}): Food => ({ k: 'bowl', s: by(54, 35, 27), d: curryB(c, { ...by<Curry>({ lump: SOYA, n: 10, lz: 0.22 }, { cube: PANEER, n: 7 }, { cube: TOFU, n: 7 }), ...m }) });
  if (/bhurji|keema/.test(n)) return { k: 'heap', s: by(60, 40, 31), d: like(crumbs, { c: CRUMB[base], add: /keema/.test(n) ? (r, x, y, rx, ry) => herbs(r, 5, x, y, rx, ry) : bits }) };
  if (/tikka/.test(n) && base === 'soya') return { k: 'pieces', s: 60, d: like(chunks, { n: 9, k: 0.32, c: ['#BF6E31', '#7F4118', '#532710', '#D9945A'] }) };
  if (/tikka/.test(n)) return { k: 'pieces', s: base === 'paneer' ? 41 : 32, at: skewersAt, d: like(skewers, { c: GRILL }) };
  if (/kebab/.test(n)) return { k: 'pieces', s: 41, d: like(cakes, { c: ['#CE9A4E', '#8F5F25', '#7A4B1B', '#DEB06A'] }) };
  if (/tawa/.test(n)) return { k: 'pieces', s: 42, at: slabsAt, d: slabs };
  if (/palak/.test(n)) return sauce(GREEN, { herb: 0 });
  if (/sabzi/.test(n)) return { k: 'heap', s: 42, d: (r, x, y, R, o) => strips(r, x, y, R, { ...o, sauce: ['#8E4A1C', '#C07032'], c: [BEAN, REDP], w: 2.8, l: 7, n: 18, bend: 0.4 }) + cubes(r, x, y, R * 0.92, { c: PANEER, z: max(12, R * 0.34), n: 8, h: 4.6 }) };
  if (/masala/.test(n)) return sauce(RED);
  return sauce(by(BROWN, ORANGE, YELLOW));
}
/** A food of a dish: its name in the plan ('' for one the plan does not have), its grams, and how many they are where it is counted. */
interface Item {
  food: string;
  g: number;
  n: number;
}
/** A save can hold any number: one that is no amount is 0 and not drawn, and a million rotis are 24, or the phone would draw for minutes. */
function itemOf(id: number | string, grams: number): Item {
  const key = String(id),
    f = Object.prototype.hasOwnProperty.call(PLAN_FOODS, key) ? PLAN_FOODS[key] : undefined,
    g = grams > 0 ? min(max(grams, 5), 5000) : 0;
  return { food: f?.l ?? '', g, n: f?.u ? min(24, max(1, round(g / f.u[0]))) : 0 };
}
/** Something on the plate: how it is drawn, how much of it there is, and where it ends up. */
interface Thing extends Food, Item {
  x: number;
  y: number;
  R: number;
  t: number;
  rot: number;
}
/** What stands on the plate. Whey is stirred into the milk or buttermilk, in one tall glass that has the colour of its fruit. */
function parts(d: Pick<MenuDish, 'name' | 'meal'>): Thing[] {
  const items = (d.meal.items ?? []).map(([id, g]) => itemOf(id, g)),
    out: Thing[] = [],
    // Written out, so that all things are of one kind to the browser: arrange() reads them thousands of times.
    add = ({ k, s, d, one, at }: Food, { food, g, n }: Item) => out.push({ k, s, d, one, at, food, g, n, x: 0, y: 0, R: 0, t: 0, rot: 0 });
  const whey = items.find((i) => i.food === WHEY && i.g),
    milk = items.find((i) => isMilk(i.food) && i.g);
  if (whey) {
    const fruit = /smoothie|lassi/i.test(d.name) ? JUICE.get(d.name.toLowerCase().split(' ')[0]) ?? SHAKE : null;
    add(cup(fruit ?? (milk ? SHAKE : THIN), 38), whey);
  }
  items.forEach((it, i) => {
    if (!it.g || it.food === WHEY || (whey && it === milk)) return;
    // Two idlis are drawn as four. It is a fault of an approved picture (a plain omelette with idli): without this line they are two.
    if (it.food === 'idli' && it.n === 2) it.n = 4;
    add(isMilk(it.food) ? cup(MILK, 27) : drawing(it.food, i ? '' : d.name), it);
  });
  return out;
}
/** Whether it is the tall glass of a shake, which leads on its plate. */
const tall = (p: Thing) => p.food === WHEY;
/** How large a thing is before the plate is shared out. */
function sizeOf(p: Thing): number {
  if (p.one) return p.one;
  const s = p.s * sqrt(p.g / 100);
  return p.k === 'bowl' ? max(27, min(p.g > 380 ? 58 : 52, s)) : s;
}
/** The room a thing takes, as circles round its middle. */
function room(p: Thing, R: number): readonly Circle[] {
  if (p.k === 'glass') return [[0, 0, R], [0, R * 1.3, R * 0.9], [0, R * 2.6, R * 0.86]];
  if (p.k === 'bread') return along(p.t, R * GAP(p.n) * (p.n - 1) * 0.5, R);
  if (p.k === 'long') return [[-1.2, 0.5], [-0.4, 0.46], [0.4, 0.46], [1.2, 0.5]].map((q): Circle => [cos(p.t) * q[0] * R, sin(p.t) * q[0] * R, q[1] * R]);
  if (p.k === 'fold') return along(p.t, R * 0.4 * (min(p.n || 2, 8) - 1) * 0.5, R * 0.84);
  if (p.k === 'bowl') return [[0, 0, R], [0, R * 0.42, R * 0.8]];
  if (p.at) return p.at(p.n, p.t, p.g).map((q): Circle => [q[0] * R, q[1] * R, q[2] * R]);
  if (p.k === 'heap' || p.k === 'slices') return [[-R * 0.2, 0, R * 0.86], [R * 0.2, 0, R * 0.86]];
  return [[0, 0, R * 0.96]];
}
/** How much of its circles a thing really covers. */
const COVER: Record<Sort, number> = { bread: 0.62, glass: 0.72, fold: 0.62, bowl: 0.72, heap: 0.62, slices: 0.62, long: 0.95, fruit: 0.95, pieces: 0.95, bits: 0.95 };
/** Which of n things takes the first place on the plate: breads and rice, then the main food and a bowl, the rest in front of them. */
function rank(p: Thing, main: Thing, n: number): number {
  if (p.k === 'long' || p.k === 'bread' || (p.k === 'heap' && /rice|pulao/.test(p.food))) return 0;
  if (p === main) return p.k === 'fold' || p.k === 'heap' || (n > 2 && p.k === 'pieces') ? 0.5 : 1;
  return p.k === 'bowl' ? 1.2 : p.k === 'glass' ? 1.3 : p.k === 'heap' ? 2 : p.k === 'pieces' ? 2.2 : p.k === 'fruit' ? 2.4 : p.k === 'slices' ? 2.6 : 3;
}
/** Where things begin, for one of them, for two and so on: the main food left and high, a bowl right and high, the rest along the bottom. */
const SPOTS: readonly (readonly Pt[])[] = [[[120, 108]], [[80, 98], [164, 136]], [[78, 92], [164, 88], [124, 174]], [[76, 84], [160, 78], [172, 158], [86, 170]]];
/** The same beside the tall glass of a shake. */
const BESIDE: readonly (readonly Pt[])[] = [[[120, 74]], [[88, 62], [164, 146]], [[90, 60], [168, 110], [146, 178]]];
/** Where everything goes: a sensible place to begin with, then a little pushing until nothing lies on anything else. */
function arrange(r: Rand, list: Thing[]): Thing[] {
  const n = list.length;
  if (!n) return list;
  const mirror = r() > 0.5 ? -1 : 1,
    shake = list.some(tall),
    main = list[0],
    from = shake ? BESIDE : SPOTS,
    spots = from[min(n, from.length) - 1];
  if (!shake) list.sort((a, b) => rank(a, main, n) - rank(b, main, n));
  list.forEach((p, i) => {
    const s = spots[min(i, spots.length - 1)];
    p.x = PX + (s[0] - PX) * mirror + r.a(-3, 3);
    p.y = s[1] + r.a(-3, 3);
    p.n = p.n || (p.k === 'bread' ? 1 : 0);
    p.t = p.k === 'bread' ? (mirror > 0 ? 0.42 : PI - 0.42) + r.a(-0.2, 0.2) : p.k === 'fold' ? (mirror > 0 ? -0.5 : PI + 0.5) + r.a(-0.15, 0.15) : -0.32 * mirror + r.a(-0.1, 0.1);
    p.rot = -0.25 * mirror + r.a(-0.12, 0.12);
    if (p.k === 'glass' && !tall(p)) p.y = min(p.y, 72);
    if (p.k === 'long') {
      p.x = PX;
      p.y = 74;
    }
    p.R = sizeOf(p);
  });
  // Share out the plate: everything grows or shrinks together, so amounts keep their proportions.
  let area = 0;
  for (const p of list) for (const c of room(p, p.R)) area += c[2] * c[2] * COVER[p.k];
  const k = sqrt(((n === 1 ? 0.72 : n === 2 ? 1.02 : 1.06) * 90 * 90) / area);
  // Never larger than the plate itself.
  for (const p of list) p.R = min(100, p.R * (p.k === 'glass' ? max(0.9, min(1.12, k)) : max(0.62, min(p.k === 'bread' ? 1.22 : p.k === 'bits' ? 1.3 : 1.5, k))));
  let rooms: (readonly Circle[])[] = [],
    move = 0;
  for (let step = 0; step < 90; step++) {
    if (step % 30 === 0) {
      if (step && move < 7) break;
      if (step) for (const p of list) p.R *= 0.95;
      rooms = list.map((p) => room(p, p.R));
    }
    move = 0;
    for (let i = 0; i < n; i++) {
      const a = list[i],
        ra = rooms[i];
      for (let j = i + 1; j < n; j++) {
        const b = list[j],
          // What lies flat can slip a little under its neighbour.
          soft = a.k === 'glass' || b.k === 'glass' ? 0.96 : (a.k === 'bread' || b.k === 'bread' ? 0.84 : 0.92) - (n === 2 ? 0.08 : 0);
        for (const c of ra)
          for (const d of rooms[j]) {
            const dx = b.x + d[0] - a.x - c[0],
              dy = b.y + d[1] - a.y - c[1],
              l = dist(dx, dy) || 0.1,
              o = (c[2] + d[2]) * soft - l;
            if (o <= 0) continue;
            const m = (o * 0.22) / l;
            move += o;
            a.x -= dx * m;
            a.y -= dy * m;
            b.x += dx * m;
            b.y += dy * m;
          }
      }
      const edge = a.k === 'bread' || a.k === 'long' ? 104 : a.k === 'glass' ? 110 : 99;
      for (const c of ra) {
        const dx = a.x + c[0] - PX,
          dy = a.y + c[1] - PY - 1,
          l = dist(dx, dy),
          o = l + c[2] - edge;
        if (o > 0 && l > 0.1) {
          move += o;
          a.x -= (dx / l) * o * 0.3;
          a.y -= (dy / l) * o * 0.3;
        }
      }
    }
    if (move < 0.6) break;
  }
  return list;
}

const svg = (box: string, s: string) => `<svg viewBox="${box}" overflow="visible" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${s}</svg>`;
/** The whole plate, with the edge it stands on. */
const TABLE = '22 12 436 448';

/** The plate with nothing on it. */
export const emptyPlate = (): string => svg(TABLE, PLATE);

/** The dish on its plate. `small`: for a list, with fewer marks. The same name and amounts always give the same string. */
export function dishArt(d: Pick<MenuDish, 'name' | 'meal'>, small?: boolean): string {
  tiny = !!small;
  const r = seeded(d.name),
    level = (p: Thing) => (p.k === 'bread' || p.k === 'long' ? 0 : p.k === 'fold' ? 1 : 2),
    front = (p: Thing) => p.y + p.R * (p.k === 'glass' ? 3 : 0.4),
    list = arrange(r, parts(d));
  let s = PLATE;
  for (const p of list) if (p.k === 'glass') s += glassShade(p.x, p.y, p.R);
  // Flat things first, then from the back of the table to the front.
  for (const p of list.sort((a, b) => level(a) - level(b) || front(a) - front(b))) s += p.d(r, p.x, p.y, p.R, { n: p.n || undefined, grams: p.g, t: p.t, rot: p.rot });
  return svg(TABLE, s);
}

/**
 * One food by itself, without the plate, for the list of what goes in: as large as it is on a plate, looked at from nearer.
 * `dish` is the dish's name for its first food: it says how paneer, tofu and soya are cooked.
 */
export function foodArt(id: number | string, grams: number, dish = ''): string {
  tiny = true;
  const { food, g } = itemOf(id, grams),
    r = seeded(food + dish);
  if (food === WHEY || isMilk(food)) return svg('52 44 296 296', glassShade(100, 62, 30) + glass(r, 100, 62, 30, food === WHEY ? SHAKE : MILK));
  const { k, s, d, one } = drawing(food, dish),
    R = one ?? (k === 'bits' ? s * sqrt(min(g || 30, 40) / 100) : k === 'bowl' ? 42 : k === 'long' ? 50 : 40),
    // How far to look: half the width of the picture.
    e = k === 'bits' ? R * 1.06 + 4 : k === 'long' ? 90 : k === 'bread' ? 62 : k === 'fold' || food === 'papaya' ? 58 : k === 'bowl' ? 53 : 50;
  return svg(`${Q(100 - e)} ${Q(100 - e + (k === 'bowl' ? 6 : 3))} ${Q(2 * e)} ${Q(2 * e)}`, d(r, 100, 100, R, { n: one ? 2 : undefined, grams: g || 150 }));
}
