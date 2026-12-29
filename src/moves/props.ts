// What the 3D man holds, lies on and hangs from: turned, bent and rounded in code, in the metal, rubber and leather of his studio, with a thin
// line of the app's lime. Only what the body touches and what moves is there, never a whole gym. Decimetres; the places are those of a real one.
import { add, cross, dot, len, mid, mul, nor, rotate, sub, swing, turn, type Half, type Key, type Q4, type V3 } from './bones';
import type { Motion } from './play';

/** Seven numbers a point: place, direction, stuff. Stuff: 0 rubber, 1 steel, 2 lime, 3 leather, 4 dark paint, 5 a rubber band, light so that it is seen in front of him. */
export interface Mesh { v: number[]; f: number[] }
const RUBBER = 0,
  STEEL = 1,
  LIME = 2,
  LEATHER = 3,
  PAINT = 4,
  LATEX = 5;

/** Turned on a lathe around the x axis: [x, radius, stuff]. */
function lathe(line: [number, number, number][], seg = 64): Mesh {
  const v: number[] = [],
    f: number[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, r, m] = line[i],
      [b, s] = line[i + 1],
      l = Math.hypot(b - a, s - r) || 1,
      k = v.length / 7;
    for (let j = 0; j <= seg; j++) {
      const c = Math.cos((j / seg) * 2 * Math.PI),
        e = Math.sin((j / seg) * 2 * Math.PI),
        n = [(r - s) / l, ((b - a) / l) * c, ((b - a) / l) * e];
      v.push(a, r * c, r * e, ...n, m, b, s * c, s * e, ...n, m);
    }
    for (let j = 0; j < seg; j++) { const q = k + j * 2; f.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } // prettier-ignore
  }
  return { v, f };
}
/** A box with round edges, `h` half its size. */
function box(h: V3, r: number, m: number, at: V3 = [0, 0, 0]): Mesh {
  const v: number[] = [],
    f: number[] = [],
    ts = [-1, -0.62, -0.3, 0, 0, 0.3, 0.62, 1],
    core = h.map((x) => Math.max(0, x - r));
  for (const a of [0, 1, 2])
    for (const s of [1, -1]) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3],
        k = v.length / 7;
      ts.forEach((x, i) =>
        ts.forEach((y, j) => {
          const d: V3 = [0, 0, 0];
          d[a] = s;
          d[b] = x;
          d[c] = y;
          const n = nor(d),
            p = n.map((q, w) => q * r + at[w]);
          p[a] += s * core[a];
          p[b] += (i < 4 ? -1 : 1) * core[b];
          p[c] += (j < 4 ? -1 : 1) * core[c];
          v.push(...p, ...n, m);
        }),
      );
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const q = k + i * 8 + j; f.push(q, q + 8, q + 1, q + 1, q + 8, q + 9); } // prettier-ignore
    }
  return { v, f };
}
/** A pipe through these points, its corners as round as the points make them. */
function pipe(line: V3[], r: number, m: number, seg = 14): Mesh {
  const v: number[] = [],
    f: number[] = [];
  let side: V3 = Math.abs(nor(sub(line[1], line[0]))[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  line.forEach((p, i) => {
    const u = nor(sub(line[Math.min(i + 1, line.length - 1)], line[Math.max(i - 1, 0)]));
    side = nor(sub(side, mul(u, dot(side, u))));
    const up = cross(u, side);
    for (let j = 0; j <= seg; j++) {
      const w = (j / seg) * 2 * Math.PI,
        n = add(mul(side, Math.cos(w)), mul(up, Math.sin(w)));
      v.push(...add(p, mul(n, r)), ...n, m);
    }
    if (i) for (let j = 0; j < seg; j++) { const q = (i - 1) * (seg + 1) + j; f.push(q, q + 1, q + seg + 1, q + seg + 1, q + 1, q + seg + 2); } // prettier-ignore
  });
  for (const [e, w] of [[0, 1], [line.length - 1, line.length - 2]]) {
    const n = nor(sub(line[e], line[w])),
      k = v.length / 7;
    v.push(...line[e], ...n, m);
    for (let j = 0; j <= seg; j++) { const q = (e * (seg + 1) + j) * 7; v.push(v[q], v[q + 1], v[q + 2], ...n, m); if (j) f.push(k, k + j, k + j + 1); } // prettier-ignore
  } // prettier-ignore
  return { v, f };
}
/** The corners of a line made round. */
function round(line: V3[], r: number): V3[] {
  const out: V3[] = [line[0]];
  for (let i = 1; i + 1 < line.length; i++) {
    const p = line[i],
      a = sub(line[i - 1], p),
      b = sub(line[i + 1], p),
      k = Math.min(r, len(a) / 2, len(b) / 2),
      from = add(p, mul(nor(a), k)),
      to = add(p, mul(nor(b), k));
    for (let j = 0; j <= 8; j++) out.push(mid(mid(from, p, j / 8), mid(p, to, j / 8), j / 8));
  }
  out.push(line[line.length - 1]);
  return out;
}
function join(...l: Mesh[]): Mesh {
  const v: number[] = [],
    f: number[] = [];
  for (const m of l) {
    const k = v.length / 7;
    for (const x of m.v) v.push(x);
    for (const i of m.f) f.push(i + k);
  }
  return { v, f };
}
/** The same thing turned and put somewhere. */
function put(m: Mesh, at: V3, q: Q4 = [0, 0, 0, 1]): Mesh {
  const v = [...m.v];
  for (let i = 0; i < v.length; i += 7) {
    const p = add(rotate(q, [v[i], v[i + 1], v[i + 2]]), at),
      n = rotate(q, [v[i + 3], v[i + 4], v[i + 5]]);
    for (const j of [0, 1, 2]) [v[i + j], v[i + 3 + j]] = [p[j], n[j]];
  }
  return { v, f: m.f };
}
const mirror = (m: Mesh): Mesh => ({ v: m.v.map((x, i) => (i % 7 === 0 || i % 7 === 3 ? -x : x)), f: m.f });
const both = (m: Mesh) => join(m, mirror(m));

// ---------- the things ----------
const plate = (x: number, w: number, r: number): [number, number, number][] =>
  [[x, 0.27, 0], [x, 0.55, 0], [x + 0.05, 0.62, 0], [x + 0.05, r * 0.62, 0], [x, r * 0.68, 0], [x, r * 0.93, LIME], [x, r * 0.955, 0], [x + 0.05, r, 0], [x + w - 0.05, r, 0], [x + w, r * 0.955, 0], [x + w, r * 0.68, 0], [x + w - 0.05, r * 0.62, 0], [x + w - 0.05, 0.62, 0], [x + w, 0.55, 0], [x + w, 0.27, 0]]; // prettier-ignore
const barbell = () =>
  both(
    join(
      lathe([[0, 0.14, STEEL], [6.5, 0.14, STEEL], [6.5, 0.34, STEEL], [6.6, 0.36, STEEL], [6.75, 0.36, STEEL], [6.8, 0.26, STEEL], [8.5, 0.26, STEEL], [8.58, 0.22, STEEL], [8.58, 0, STEEL]]),
      lathe(plate(6.82, 0.42, 2.25), 80),
      lathe(plate(7.27, 0.34, 1.75), 80),
      lathe([[7.63, 0.26, STEEL], [7.63, 0.42, STEEL], [7.95, 0.42, STEEL], [7.95, 0.26, STEEL]]),
    ),
  ); // prettier-ignore
const dumbbell = () => {
  const head: [number, number, number][] = [[0.7, 0.15, 0], [0.7, 0.62, 0], [0.8, 0.74, 0], [1.52, 0.74, 0], [1.62, 0.62, 0], [1.62, 0.2, STEEL], [1.58, 0, STEEL]]; // prettier-ignore
  return both(join(lathe([[0, 0.17, STEEL], [0.3, 0.17, STEEL], [0.72, 0.15, STEEL]]), lathe(head)));
};
/** A kettlebell hanging from the middle of its handle, which lies along x. */
const kettle = () =>
  join(
    put(lathe([[-1.98, 0, 0], [-1.98, 0.62, 0], [-1.86, 0.78, 0], [-1.6, 0.93, 0], [-1.25, 0.98, 0], [-0.9, 0.9, 0], [-0.66, 0.68, 0], [-0.55, 0.42, 0], [-0.55, 0, 0]], 48), [0, 0, 0], turn([0, 1, 0], -Math.PI / 2)),
    both(pipe(round([[0, 0, 0], [0.62, 0, 0], [0.55, 0, -0.95]], 0.3), 0.17, STEEL)),
    put(lathe([[-0.02, 0.985, LIME], [0.05, 0.985, LIME]], 48), [0, 0, -1.25], turn([0, 1, 0], -Math.PI / 2)),
  ); // prettier-ignore
/** The soft roll around a bar that lies on the hips. */
const sleeve = () => lathe([[-2, 0.15, 0], [-2, 0.38, 0], [2, 0.38, 0], [2, 0.15, 0]], 32);
/** A pair of plates on a peg that points outwards. */
const load = () => join(lathe([[0, 0.24, STEEL], [1.3, 0.24, STEEL], [1.36, 0.2, STEEL], [1.36, 0, STEEL]], 32), lathe(plate(0.1, 0.42, 2.25), 80), lathe(plate(0.55, 0.42, 2.25), 80));
/** The top of the pad of a bench, the seat of a chair, the top of a box. */
export const PAD = 4.4,
  SEAT = 4.5,
  BOX = 4;
const foot = (y: number, w: number) => join(pipe([[-w, y, 0.22], [w, y, 0.22]], 0.2, PAINT), both(box([0.22, 0.27, 0.13], 0.1, RUBBER, [w, y, 0.13]))); // prettier-ignore
/** What a bench stands on. */
const stand = (z = PAD) =>
  join(
    pipe([[0, -0.7, z - 0.95], [0, 8.6, z - 0.95]], 0.24, PAINT),
    pipe([[0, 0, z - 0.9], [0, 0, 0.3]], 0.24, PAINT),
    pipe([[0, 7.9, z - 0.9], [0, 7.9, 0.3]], 0.24, PAINT),
    foot(0, 1.7),
    foot(7.9, 2.2),
  ); // prettier-ignore
const bench = () => join(box([1.42, 5.55, 0.36], 0.22, LEATHER, [0, 3.95, PAD - 0.36]), box([1.1, 5.2, 0.08], 0.05, PAINT, [0, 3.95, PAD - 0.8]), stand());
/** Where the bar lies on the hooks over a bench: his eyes are under it (y), and he reaches it with his elbows still a little bent (z). */
export const HOOK = { y: 7.9, z: 9.75 };
/** The two posts with those hooks. */
const rack = () =>
  join(
    both(pipe([[5.4, HOOK.y + 0.6, 0.2], [5.4, HOOK.y + 0.6, HOOK.z + 1.1]], 0.26, PAINT)),
    both(pipe(round([[5.4, HOOK.y + 0.6, HOOK.z - 0.26], [5.4, HOOK.y - 0.4, HOOK.z - 0.26], [5.4, HOOK.y - 0.4, HOOK.z + 0.2]], 0.2), 0.12, STEEL)),
    pipe([[-5.4, HOOK.y + 0.6, 1.2], [5.4, HOOK.y + 0.6, 1.2]], 0.2, PAINT),
    both(pipe([[5.4, HOOK.y - 1.3, 0.22], [5.4, HOOK.y + 2.3, 0.22]], 0.22, PAINT)),
  ); // prettier-ignore
/** The height of the bar he hangs from. */
export const HIGH = 19.7;
const pullbar = () =>
  join(
    pipe([[-6.4, -0.1, HIGH], [6.4, -0.1, HIGH]], 0.16, STEEL),
    both(pipe([[6.4, -0.1, HIGH], [6.4, -0.1, 0.25]], 0.3, PAINT)),
    both(put(lathe([[6, 0.16, STEEL], [6, 0.3, STEEL], [6.15, 0.34, STEEL], [6.4, 0.34, STEEL]], 40), [0, -0.1, HIGH])),
    both(pipe([[6.4, -2.6, 0.22], [6.4, 2.6, 0.22]], 0.24, PAINT)),
  ); // prettier-ignore
/** A plain chair that stands with its back to +y. */
const chair = () =>
  join(
    box([2.05, 2, 0.2], 0.14, LEATHER, [0, 0, SEAT - 0.2]),
    both(join(pipe([[1.8, -1.75, SEAT - 0.4], [1.8, -1.85, 0.05]], 0.17, STEEL), pipe(round([[1.8, 2.1, 0.05], [1.8, 1.8, SEAT - 0.3], [1.8, 2.3, 9]], 0.6), 0.17, STEEL))),
    box([1.95, 0.16, 1], 0.12, LEATHER, [0, 2.2, 7.9]),
  ); // prettier-ignore
const step = () => join(box([2.7, 2, BOX / 2 - 0.1], 0.16, PAINT, [0, 0, BOX / 2 - 0.1]), box([2.6, 1.9, 0.1], 0.06, RUBBER, [0, 0, BOX - 0.1])); // prettier-ignore
/** One decimetre of something round, thick or thin as wanted. */
const rod = (m: number) => () => put(lathe([[0, 0, m], [0, 1, m], [1, 1, m], [1, 0, m]], 24), [0, 0, 0], turn([0, 1, 0], -Math.PI / 2)); // prettier-ignore
/** The wheel a cable runs over, across x. */
const wheel = () => join(lathe([[-0.16, 0.14, STEEL], [-0.16, 0.56, STEEL], [0, 0.46, 0], [0.16, 0.56, STEEL], [0.16, 0.14, STEEL]], 40), both(box([0.05, 0.3, 0.75], 0.03, PAINT, [0.26, 0, 0.3])));
/** A roll that lies along x, two decimetres long. */
const roller = () => lathe([[-1, 0, 3], [-1, 0.34, 3], [-0.92, 0.42, 3], [0.92, 0.42, 3], [1, 0.34, 3], [1, 0, 3]], 32);

const MAKE = { barbell, dumbbell, kettle, sleeve, load, bench, rack, pullbar, chair, step, wheel, roller, steel: rod(STEEL), cord: rod(RUBBER), band: rod(LATEX), post: rod(PAINT) };
/** A thing by its name, or a board of any size: `pad`, `plate`, with half its width, length and height. */
export type MeshName = keyof typeof MAKE | `${'pad' | 'board'} ${number} ${number} ${number}`;
const made = new Map<MeshName, Mesh>();
const make = (k: MeshName): Mesh => {
  if (k in MAKE) return MAKE[k as keyof typeof MAKE]();
  const [stuff, ...h] = k.split(' ');
  return box(h.map(Number) as V3, Math.min(0.2, ...h.map(Number)) * 0.95, stuff === 'pad' ? LEATHER : PAINT);
};
/** Made when it is asked for the first time. */
export const meshOf = (k: MeshName) => made.get(k) ?? (made.set(k, make(k)), made.get(k)!);

/** One thing in one moment: which, where, turned how, how large, and `side` -1 for the mirror image of it on his other side. */
export interface Put { mesh: MeshName; at: V3; turn?: Q4; size?: V3; side?: -1 }
/** What an exercise can have around him: a thing by its name, or what a pose makes of it. */
export type Prop = 'bar' | 'bells' | 'one bell' | 'bell' | 'kettle' | 'sleeve' | 'bench' | 'rack' | 'pullbar' | ((k: Key, l: Half, r: Half) => Put[]);
type Blob = [x: number, y: number, z: number, r: number];
/** Balls that stand for a thing where only its size counts: its shadow. Seen from where it stands. */
export const BLOBS: Partial<Record<MeshName, Blob[]>> = {
  barbell: [[7.2, 0, 0, 1.7], [-7.2, 0, 0, 1.7]],
  dumbbell: [[0, 0, 0, 1.2]],
  kettle: [[0, 0, -1.2, 0.9]],
  bench: [[0, 0, 4, 1.5], [0, 2, 4, 1.6], [0, 4, 4, 1.6], [0, 6, 4, 1.6], [0, 8.4, 4, 1.4]],
  chair: [[0, 0, 4, 1.8]],
  step: [[-1.2, -0.6, 1.4, 1.9], [1.2, -0.6, 1.4, 1.9], [-1.2, 0.6, 1.4, 1.9], [1.2, 0.6, 1.4, 1.9]],
}; // prettier-ignore
/** The balls that have to be in the picture, where those of the shadow are not enough. Of the bar to hang from only the top: its posts may leave
    the picture below, so that he fills it. */
export const REACH: typeof BLOBS = {
  barbell: [[8.5, 0, 0, 0.3], [-8.5, 0, 0, 0.3], [7, 0, 0, 2.3], [-7, 0, 0, 2.3]],
  dumbbell: [[0.95, 0, 0, 0.8], [-0.95, 0, 0, 0.8]],
  load: [[0.6, 0, 0, 2.3]],
  pullbar: [[6.5, 0, HIGH, 0.4], [-6.5, 0, HIGH, 0.4]],
  chair: [[1.6, 0, 0.4, 0.5], [-1.6, 0, 0.4, 0.5], [1.6, 2.2, 8.6, 0.6], [-1.6, 2.2, 8.6, 0.6]],
  step: [[2.4, -1.7, 0.3, 0.4], [-2.4, -1.7, 0.3, 0.4], [2.4, 1.7, 0.3, 0.4], [-2.4, 1.7, 0.3, 0.4]],
}; // prettier-ignore

/** From one point to another, `r` thick: a cable or bar of steel, a band, a painted post. */
export const line = (a: V3, b: V3, r: number, mesh: 'steel' | 'cord' | 'post' | 'band' = 'steel', flat = 1): Put => {
  const d = sub(b, a);
  return { mesh, at: a, turn: swing([0, 0, 1], nor(d)), size: [r, r * flat, len(d)] };
};
const X: V3 = [1, 0, 0];
export const other = ([x, y, z]: V3): V3 => [-x, y, z];
/** The same on both of his sides. */
export const twice = (p: Put): Put[] => [p, { ...p, side: -1 }];
/** A board or pad, tipped back by so many degrees (0 lies flat, 90 stands). */
export const slab = (at: V3, h: V3, tip = 0, stuff: 'pad' | 'board' = 'pad'): Put => ({ mesh: `${stuff} ${h[0]} ${h[1]} ${h[2]}`, at, turn: turn(X, (tip * Math.PI) / 180) });

/** A bench whose back stands `up` degrees, with its hinge at y 0.4. */
export const sloped =
  (up: number): Prop =>
  () => {
    const u = (up * Math.PI) / 180,
      along: V3 = [0, Math.cos(u), Math.sin(u)],
      under: V3 = [0, Math.sin(u), -Math.cos(u)],
      hinge: V3 = [0, 0.75, PAD];
    return [
      slab([0, -0.85, PAD - 0.36], [1.42, 1.5, 0.36]),
      slab(add(add(hinge, mul(along, 4.3)), mul(under, 0.36)), [1.42, 4.2, 0.36], up),
      line([0, -2, PAD - 0.95], [0, 5.2, 0.4], 0.24, 'post'),
      line(add(add(hinge, mul(along, 3.4)), mul(under, 0.75)), [0, 4.2, 1], 0.2, 'post'),
      line([0, -1.6, PAD - 0.9], [0, -1.6, 0.2], 0.24, 'post'),
      line([-1.7, -1.6, 0.22], [1.7, -1.6, 0.22], 0.2, 'post'),
      line([-2.2, 5.2, 0.22], [2.2, 5.2, 0.22], 0.2, 'post'),
    ];
  };
export const crossBench: Prop = () => [{ mesh: 'bench', at: [4, 4.9, -0.45], turn: turn([0, 0, 1], Math.PI / 2) }];
/** A chair, with its back to him or away from him. */
export const chairAt =
  (y: number, faces: 1 | -1 = 1, x = 0): Prop =>
  () => [{ mesh: 'chair', at: [x, y, 0], ...(faces < 0 && { turn: turn([0, 0, 1], Math.PI) }) }];
export const boxAt =
  (y: number, x = 0): Prop =>
  () => [{ mesh: 'step', at: [x, y, 0] }];

const ROPE = 3;
/** A cable from a wheel at `from` to what he holds. The weights rise as he pulls; `rest` is how long the cable is before. */
export const cable =
  (from: V3, to: 'bar' | 'rope' | 'grip', rest: number, post = -1): Prop =>
  (_, l, r) => {
    const a = l.pts.grip,
      b = other(r.pts.grip),
      m = mid(a, b),
      pull = nor(sub(from, m)),
      out: Put[] = [],
      // The two ends of the rope stay as long as they are, however far his hands go apart.
      knot = add(m, mul(pull, to === 'bar' ? 0.45 : to === 'rope' ? Math.sqrt(Math.max(0.5, ROPE ** 2 - len(sub(a, m)) ** 2)) : 1.15));
    if (to === 'bar') out.push(line([a[0] + 1.2, a[1], a[2]], [b[0] - 1.2, b[1], b[2]], 0.15), line(m, knot, 0.1));
    else if (to === 'rope') for (const h of [a, b]) { const u = nor(sub(h, knot)); out.push(line(knot, add(h, mul(u, 0.75)), 0.15, 'cord'), line(add(h, mul(u, 0.6)), add(h, mul(u, 0.95)), 0.27, 'cord')); } // prettier-ignore
    else for (const h of [a, b]) out.push(line([h[0], h[1], h[2] - 0.6], [h[0], h[1], h[2] + 0.6], 0.16), line([h[0], h[1], h[2] + 0.6], knot, 0.08), line([h[0], h[1], h[2] - 0.6], knot, 0.08)); // prettier-ignore
    return [...out, ...tower(from, len(sub(from, knot)) - rest, post), line(knot, from, 0.05)];
  };
/** The post with the wheel and the weights, `up` decimetres of which are lifted. */
function tower(from: V3, up: number, post: number): Put[] {
  const y = from[1] + post,
    lift = Math.max(0, Math.min(up, 7));
  return [
    { mesh: 'wheel', at: from },
    line([from[0], from[1], from[2] + 0.75], [from[0], y, from[2] + 0.75], 0.24, 'post'),
    line([from[0], y, 0.2], [from[0], y, from[2] + 0.95], 0.3, 'post'),
    line([from[0] - 2, y, 0.24], [from[0] + 2, y, 0.24], 0.24, 'post'),
    ...[-0.75, 0.75].map((x) => line([from[0] + x, y - 0.75, 0.3], [from[0] + x, y - 0.75, Math.min(from[2], 13)], 0.07)),
    slab([from[0], y - 0.75, 1.5], [1.15, 0.42, 1.2], 0, 'board'),
    slab([from[0], y - 0.75, 3.35 + lift], [1.15, 0.42, 0.55], 0, 'board'),
  ];
}
/** A handle for each hand, on a cable of its own from a wheel at his side. */
export const twoCables =
  (from: V3, rest: number): Prop =>
  (_, l, r) =>
    [l, r].flatMap((h, i) => {
      const g = h.pts.grip,
        t = h.thumb,
        pull = nor(sub(from, g)),
        k = add(g, mul(pull, 0.9)),
        puts = [line(sub(g, mul(t, 0.6)), add(g, mul(t, 0.6)), 0.16), line(sub(g, mul(t, 0.6)), k, 0.07, 'cord'), line(add(g, mul(t, 0.6)), k, 0.07, 'cord'), line(k, from, 0.05), ...tower(from, len(sub(from, k)) - rest, 1)];
      return i ? puts.map((p): Put => ({ ...p, side: -1 })) : puts;
    });
/** A band between two points for each of his sides. */
export const band =
  (from: (l: Half) => V3, to: (l: Half) => V3): Prop =>
  (_, l, r) => [line(from(l), to(l), 0.13, 'band', 0.45), { ...line(from(r), to(r), 0.13, 'band', 0.45), side: -1 }];

/** A band from hand to hand. Once his arms are out to the sides it lies against his chest and bends round it, never through him. */
export const acrossBand: Prop = (_, l, r) => {
  const a = l.pts.grip,
    b = other(r.pts.grip),
    front = l.pts.chest[1] - 1.5;
  if (a[1] <= front) return [line(a, b, 0.13, 'band', 0.45)];
  const [c, d] = [0.95, -0.95].map((x): V3 => [x, front, (a[2] + b[2]) / 2]);
  return [line(a, c, 0.13, 'band', 0.45), line(c, d, 0.13, 'band', 0.45), line(d, b, 0.13, 'band', 0.45)];
};

/** What he holds, lies on and hangs from in this pose. */
export function putsOf(m: Pick<Motion, 'props'>, k: Key, l: Half, r: Half): Put[] {
  const a = l.pts.grip,
    b = other(r.pts.grip),
    hold = (h: Half): Q4 => swing(X, h.thumb);
  return m.props.flatMap((p): Put[] => {
    if (typeof p === 'function') return p(k, l, r);
    if (p === 'bar') return [{ mesh: 'barbell', at: k.on ? [0, k.grip[1], k.grip[2]] : [0, a[1], a[2]] }];
    if (p === 'sleeve') return [{ mesh: 'sleeve', at: [0, a[1], a[2]] }];
    if (p === 'bells') return [{ mesh: 'dumbbell', at: a, turn: hold(l) }, { mesh: 'dumbbell', at: r.pts.grip, turn: hold(r), side: -1 }];
    if (p === 'one bell') return [{ mesh: 'dumbbell', at: a, turn: hold(l) }];
    // One dumbbell in both hands: it hangs under them by its upper end.
    if (p === 'bell') return [{ mesh: 'dumbbell', at: [0, mid(a, b)[1], mid(a, b)[2] - 0.75], turn: turn([0, 1, 0], Math.PI / 2) }];
    if (p === 'kettle') return [{ mesh: 'kettle', at: mid(a, b), turn: swing([0, 0, -1], nor(sub(mid(a, b), mid(l.pts.shoulder, other(r.pts.shoulder))))) }];
    return [{ mesh: p, at: [0, 0, 0] }];
  });
}
