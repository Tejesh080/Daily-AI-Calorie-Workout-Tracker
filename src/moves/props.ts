// What the 3D man holds, lies on and hangs from: turned, bent and rounded in code, in the metal, rubber and leather of his studio, with a thin
// line of the app's lime. Only what the body touches and what moves is there, never a whole gym. Decimetres; the places are those of a real one.
import { add, cross, dot, len, mid, mul, nor, rotate, sub, swing, turn, type Half, type Key, type Q4, type V3 } from './bones';
import type { Motion } from './motions';

/** Seven numbers a point: place, direction, stuff. Stuff: 0 rubber, 1 steel, 2 lime, 3 leather, 4 dark paint. */
export interface Mesh { v: number[]; f: number[] }
const RUBBER = 0,
  STEEL = 1,
  LIME = 2,
  LEATHER = 3,
  PAINT = 4;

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
/** The top of the pad of a bench. */
export const PAD = 4.4;
const foot = (y: number, w: number) => join(pipe(round([[-w, y, 0.22], [w, y, 0.22]], 0), 0.2, PAINT), both(box([0.22, 0.27, 0.13], 0.1, RUBBER, [w, y, 0.13]))); // prettier-ignore
const bench = () =>
  join(
    box([1.42, 5.55, 0.36], 0.22, LEATHER, [0, 3.95, PAD - 0.36]),
    box([1.1, 5.2, 0.08], 0.05, PAINT, [0, 3.95, PAD - 0.8]),
    pipe([[0, -0.7, PAD - 0.95], [0, 8.6, PAD - 0.95]], 0.24, PAINT),
    pipe([[0, 0, PAD - 0.9], [0, 0, 0.3]], 0.24, PAINT),
    pipe([[0, 7.9, PAD - 0.9], [0, 7.9, 0.3]], 0.24, PAINT),
    foot(0, 1.7),
    foot(7.9, 2.2),
  ); // prettier-ignore
/** The two posts that hold the bar over a bench: a little behind his shoulders. */
const rack = () =>
  join(
    both(pipe([[5.4, 8.1, 0.2], [5.4, 8.1, 11.6]], 0.26, PAINT)),
    both(pipe(round([[5.4, 8.1, 10.4], [5.4, 6.5, 10.4], [5.4, 6.5, 11]], 0.25), 0.12, STEEL)),
    pipe([[-5.4, 8.1, 1.2], [5.4, 8.1, 1.2]], 0.2, PAINT),
    both(pipe([[5.4, 6.2, 0.22], [5.4, 9.8, 0.22]], 0.22, PAINT)),
  ); // prettier-ignore
/** The height of the bar he hangs from. */
export const HIGH = 19.7;
const pullbar = () =>
  join(
    pipe([[-6.4, -0.1, HIGH], [6.4, -0.1, HIGH]], 0.16, STEEL),
    both(pipe(round([[6.4, -0.1, HIGH], [6.4, -0.1, 0.25]], 0), 0.3, PAINT)),
    both(put(lathe([[6, 0.16, STEEL], [6, 0.3, STEEL], [6.15, 0.34, STEEL], [6.4, 0.34, STEEL]], 40), [0, -0.1, HIGH])),
    both(pipe([[6.4, -2.6, 0.22], [6.4, 2.6, 0.22]], 0.24, PAINT)),
  ); // prettier-ignore
/** One decimetre of something round, thick or thin as wanted: a cable, a band. */
const rod = () => put(lathe([[0, 0, STEEL], [0, 1, STEEL], [1, 1, STEEL], [1, 0, STEEL]], 24), [0, 0, 0], turn([0, 1, 0], -Math.PI / 2));

const MAKE = { barbell, dumbbell, bench, rack, pullbar, rod };
export type MeshName = keyof typeof MAKE;
/** Made when it is asked for the first time. */
export const MESHES = Object.fromEntries(Object.keys(MAKE).map((k) => [k, k])) as Record<MeshName, MeshName>;
const made = new Map<MeshName, Mesh>();
export const meshOf = (k: MeshName) => made.get(k) ?? (made.set(k, MAKE[k]()), made.get(k)!);

/** What an exercise can have around him. */
export type Prop = 'bar' | 'bells' | 'bench' | 'rack' | 'pullbar';
/** One thing in one moment: which, where, turned how, how large, and `side` -1 for the mirror image of it on his other side. */
export interface Put { mesh: MeshName; at: V3; turn?: Q4; size?: V3; side?: -1 }
/** Balls that stand for a thing where only its size counts: its shadow. Seen from where it stands. */
export const BLOBS: Record<MeshName, [x: number, y: number, z: number, r: number][]> = {
  barbell: [[7.2, 0, 0, 1.7], [-7.2, 0, 0, 1.7]],
  dumbbell: [[0, 0, 0, 1.2]],
  bench: [[0, 0, 4, 1.5], [0, 2, 4, 1.6], [0, 4, 4, 1.6], [0, 6, 4, 1.6], [0, 8.4, 4, 1.4]],
  rack: [[5.4, 8.1, 0.4, 0.5], [-5.4, 8.1, 0.4, 0.5]],
  pullbar: [[6.4, 0, 0.3, 0.8], [-6.4, 0, 0.3, 0.8]],
  rod: [],
}; // prettier-ignore

/** The balls that have to be in the picture, where those of the shadow are not enough. Of the bar to hang from only the top: its posts may leave
    the picture below, so that he fills it. */
export const REACH: Partial<typeof BLOBS> = {
  barbell: [[8.5, 0, 0, 0.3], [-8.5, 0, 0, 0.3], [7, 0, 0, 2.3], [-7, 0, 0, 2.3]],
  pullbar: [[6.5, 0, HIGH, 0.4], [-6.5, 0, HIGH, 0.4]],
}; // prettier-ignore

/** From one point to another, `r` thick. */
export const line = (a: V3, b: V3, r: number, flat = 1): Put => {
  const d = sub(b, a);
  return { mesh: 'rod', at: a, turn: swing([0, 0, 1], nor(d)), size: [r, r * flat, len(d)] };
};
/** The hands' line from one to the other: a bar goes through both. */
export function putsOf(m: Motion, k: Key, l: Half, r: Half): Put[] {
  const out: Put[] = [];
  for (const p of m.props) {
    if (p === 'bar') out.push({ mesh: 'barbell', at: k.on ? [0, k.grip[1], k.grip[2]] : [0, l.pts.grip[1], l.pts.grip[2]] });
    else if (p === 'bells') out.push({ mesh: 'dumbbell', at: l.pts.grip }, { mesh: 'dumbbell', at: r.pts.grip, side: -1 });
    else out.push({ mesh: p, at: [0, 0, 0] });
  }
  return out;
}
