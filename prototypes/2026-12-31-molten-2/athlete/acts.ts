// What the athlete does here that is not an exercise of the app: stand, sit, walk and run. A pose is written as in src/moves/motions.ts.
import type { Foot, Key, V3 } from '../../../src/moves/bones';
import type { Motion } from '../../../src/moves/play';
import { chairAt } from '../../../src/moves/props';

/** An exercise of the app, or a movement that is worked out for every moment and never stands still. */
export interface Act extends Motion {
  at?: (ms: number) => Key;
  /** How long one round of it takes, ms. */
  long?: number;
  still?: true;
}
const easy: Pick<Key, 'fingers'> = { fingers: [30, 34] };
const foot = (x: number, y: number, out = 8): Foot => ({ x, y, z: 0.85, out, heel: 0 });

/** A smooth line through values of one round, each [moment 0 to 1, value]. */
function round(list: [number, number][], u: number): number {
  const n = list.length,
    at = (i: number) => list[((i % n) + n) % n][1],
    when = (i: number) => list[((i % n) + n) % n][0] + Math.floor(i / n);
  u -= Math.floor(u);
  let i = n - 1;
  while (i > 0 && list[i][0] > u) i--;
  if (list[0][0] > u) i = -1;
  const h = when(i + 1) - when(i),
    t = (u - when(i)) / h,
    a = ((at(i + 1) - at(i - 1)) / (when(i + 1) - when(i - 1))) * h,
    b = ((at(i + 2) - at(i)) / (when(i + 2) - when(i))) * h;
  return (2 * t ** 3 - 3 * t ** 2 + 1) * at(i) + (t ** 3 - 2 * t ** 2 + t) * a + (3 * t ** 2 - 2 * t ** 3) * at(i + 1) + (t ** 3 - t ** 2) * b;
}
const FRONT: V3 = [0, -1, 0];

type Path = { y: [number, number][]; z: [number, number][]; heel: [number, number][] };
/** One foot on its way round: on the floor from the front to the back, then through the air to the front. */
const step = (p: Path, u: number, x: number): Foot => ({ x, y: round(p.y, u), z: round(p.z, u), heel: round(p.heel, u), out: 5, bend: 0.75 });
const WALK: Path = {
  y: [[0, -2.55], [0.3, 0.2], [0.55, 2.55], [0.66, 2.9], [0.82, 0.4], [0.94, -2.2]],
  z: [[0, 1.0], [0.08, 0.86], [0.3, 0.85], [0.45, 0.88], [0.55, 1.35], [0.66, 1.95], [0.82, 1.35], [0.94, 1.18]],
  heel: [[0, -18], [0.09, 0], [0.32, 0], [0.45, 8], [0.56, 36], [0.66, 48], [0.82, 14], [0.94, -14]],
}; // prettier-ignore
const RUN: Path = {
  y: [[0, -1.75], [0.12, 0.2], [0.27, 2.75], [0.38, 4.1], [0.52, 3.3], [0.68, -0.5], [0.82, -3.3], [0.93, -2.9]],
  z: [[0, 0.95], [0.12, 0.85], [0.27, 1.7], [0.38, 3.9], [0.52, 5.3], [0.68, 4.1], [0.82, 2.7], [0.93, 1.6]],
  heel: [[0, 0], [0.12, 4], [0.27, 52], [0.38, 92], [0.52, 108], [0.68, 66], [0.82, 14], [0.93, -2]],
}; // prettier-ignore

export const OWN: Record<string, Act> = {
  /** Stands and breathes. */
  stand: {
    props: [], keys: [], beat: [], hard: -1, yaw: -24, long: 4200,
    at: (ms) => {
      const b = 0.5 - 0.5 * Math.cos((ms / 4200) * 2 * Math.PI);
      return {
        hips: [0.05, 8.8 - 0.015 * b], lean: -0.6 * b, curl: 0.8 * b, look: -0.5 * b, foot: foot(1.2, 0.3, 10), grip: [0, 0, 0],
        elbow: [0.35, 1, 0], thumb: [-0.35, -1, 0], arm: [11 + 0.7 * b, 3, 13], lift: 1.6 * b, ...easy,
        other: { foot: foot(1.35, 0.72, 16), arm: [10 + 0.7 * b, -1, 9] },
      };
    },
  },
  sit: {
    props: [chairAt(0.55)], keys: [], beat: [], hard: -1, yaw: -46, pitch: 7, long: 4600,
    at: (ms) => {
      const b = 0.5 - 0.5 * Math.cos((ms / 4600) * 2 * Math.PI);
      return {
        hips: [0.55, 5.42], lean: 2, curl: 13 + 1.4 * b, look: -2 - 1.5 * b, foot: foot(1.3, -3.3, 8), knee: [0.12, -1, 0.8], lift: 1.5 * b, back: -6,
        grip: [1.35, -2.05, 6.3], flat: 1, palm: [-0.1, -0.86, -0.32], thumb: [-1, -0.2, 0.1], elbow: [0.9, 0.8, -0.1], fingers: [12, 16],
      };
    },
  },
  walk: {
    props: [], keys: [], beat: [], hard: -1, yaw: -62, pitch: 6, long: 1120,
    at: (ms) => {
      const u = ms / 1120,
        half = (v: number): Partial<Key> => ({ foot: step(WALK, v, 1.0), arm: [8, -23 * Math.cos(2 * Math.PI * v), 20 - 9 * Math.cos(2 * Math.PI * v)] });
      return { hips: [0, 8.52 + 0.1 * Math.cos(4 * Math.PI * (u - 0.3))], lean: 3, curl: 0, look: -2, grip: [0, 0, 0], elbow: [0.2, 1, 0], thumb: FRONT, ...easy, ...half(u), other: half(u + 0.5) } as Key;
    },
  },
  run: {
    props: [], keys: [], beat: [], hard: -1, yaw: -62, pitch: 6, long: 720,
    at: (ms) => {
      const u = ms / 720,
        half = (v: number): Partial<Key> => ({ foot: step(RUN, v, 0.85), arm: [13, 6 - 42 * Math.cos(2 * Math.PI * (v + 0.06)), 98 - 14 * Math.cos(2 * Math.PI * v)] });
      return { hips: [0.15, 8.42 + 0.26 * Math.cos(4 * Math.PI * (u - 0.4))], lean: 11, curl: 0, look: -9, grip: [0, 0, 0], elbow: [0.25, 1, 0], thumb: [-0.2, -0.2, 1], fingers: [52, 58], ...half(u), other: half(u + 0.5) } as Key;
    },
  },
}; // prettier-ignore
/** Used by the height screen: the crown of his head, in decimetres, when he stands. */
export const CROWN = { m: 17.35, f: 17.2 };
