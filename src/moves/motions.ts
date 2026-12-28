// The exercises, each as a few poses in numbers and the time between them. How to read a pose: Key in src/moves/bones.ts. Decimetres and degrees.
// The rules an exercise has to keep stand in tests/moveform.test.ts; look at one with `node scripts/moves/look.mjs squat bench`.
import { LONG, carried, rad, type Foot, type Key, type V3 } from './bones';
import type { Prop } from './props';

/** To which pose, in how many ms, how long he stays there, and through which pose on the way. */
export type Beat = [to: number, ms: number, wait: number, via?: number];
export interface Motion {
  /** He begins in the first one. */
  keys: Key[];
  /** One rep. It ends in the first pose. */
  beat: Beat[];
  props: Prop[];
  /** From where he is looked at: 0 is his front, 90 his left side. From above, in degrees. */
  yaw: number;
  pitch?: number;
  /** The beat in which he works against the weight: his muscles shine brightest then. */
  hard: number;
  /** The whole of him tips over to his left side, in degrees (side plank). */
  roll?: number;
}

type Path = number | number[] | Path[] | { [k: string]: Path } | undefined;
/** Between two poses, or through a third one half way. */
function blend<T>(a: T, b: T, t: number, m?: T): T {
  if (typeof a === 'number') {
    const y = (b ?? a) as number,
      z = m as number | undefined;
    return (z == null ? a + (y - a) * t : a * (1 - t) * (1 - 2 * t) + 4 * z * t * (1 - t) + y * t * (2 * t - 1)) as T;
  }
  if (Array.isArray(a)) return a.map((v, i) => blend(v, (b as Path[] | undefined)?.[i], t, (m as Path[] | undefined)?.[i])) as T;
  if (!a || typeof a !== 'object') return a;
  const out: Record<string, unknown> = {},
    B = (b ?? {}) as Record<string, unknown>,
    M = (m ?? {}) as Record<string, unknown>;
  for (const k of new Set([...Object.keys(a), ...Object.keys(B)])) out[k] = blend((a as Record<string, unknown>)[k] ?? B[k], B[k], t, M[k]);
  return out as T;
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
export const repMs = (m: Motion) => m.beat.reduce((s, [, ms, wait]) => s + ms + wait, 0);
/** His pose at a moment of a rep. Asked past its end it begins the next one. */
export function keyAt(m: Motion, ms: number): Key {
  let t = ms % repMs(m),
    from = 0,
    k = m.keys[0];
  for (const [to, long, wait, via] of m.beat) {
    if (t < long) {
      k = blend(m.keys[from], m.keys[to], ease(t / long), via == null ? undefined : m.keys[via]);
      break;
    }
    t -= long;
    k = m.keys[to];
    if (t < wait) break;
    t -= wait;
    from = to;
  }
  if (!k.on) return k;
  const [y, z] = carried(k);
  return { ...k, grip: [k.grip[0], y, z] };
}
/** How brightly the working muscles shine at a moment: 1 while he works against the weight, less on the way back. */
export function effort(m: Motion, ms: number): number {
  let t = ms % repMs(m),
    was = 0.6;
  for (const [i, [, long, wait]] of m.beat.entries()) {
    const now = i === m.hard ? 1 : 0.6;
    if (t < long + wait) return was + (now - was) * Math.min(1, t / 300);
    t -= long + wait;
    was = now;
  }
  return was;
}

// ---------- what many of them share ----------
const IN: V3 = [-1, 0, 0]; // thumbs towards each other
const stand = (x: number, out = 4): Foot => ({ x, y: 0.42, z: 0.85, out, heel: 0 });

/** One straight line from his heels to his shoulders, which rises by so many degrees from where his ankles are. */
const straight = (up: number, foot: Foot): Pick<Key, 'hips' | 'lean' | 'foot' | 'knee'> => {
  const long = (LONG.thigh + LONG.shin) * 0.998;
  return { hips: [foot.y - long * Math.cos(rad(up)), foot.z + long * Math.sin(rad(up))], lean: 90 - up, foot, knee: [0, 0, -1] };
};
const toes: Foot = { x: 1.15, y: 10.25, z: 1.62, heel: 80, out: 0, bend: 0.97 };
// On his back on a bench: buttocks and shoulder blades on the pad, which is 4.4 high.
const lying = { hips: [0, 5.17] as [number, number], lean: -81, curl: 0, look: -34, foot: { x: 2.35, y: -3.75, z: 0.85, out: 14, heel: 0 }, knee: [0.35, -1, 0.9] as V3, elbow: [0.9, -0.55, -0.35] as V3, thumb: IN, back: -14 };
// Hanging from the bar, which is 19.7 high, with the feet behind him.
const hanging = { knee: [0.05, -1, -0.35] as V3, thumb: IN, foot: { x: 0.95, y: 3.6, z: 5.8, out: 0, heel: 62, bend: 0 } };

export const MOTION: Record<string, Motion> = {
  bench: {
    props: ['bench', 'rack', 'bar'], yaw: 52, pitch: 13, hard: 1,
    keys: [
      { ...lying, grip: [3.45, 5, 11.62] },
      { ...lying, grip: [3.45, 3.55, 7.72] },
    ],
    beat: [[1, 1700, 250], [0, 1200, 450]],
  },
  fullpullup: {
    props: ['pullbar'], yaw: 146, pitch: 2, hard: 0,
    keys: [
      { ...hanging, hips: [0.25, 8.35], lean: 0, look: -6, grip: [3.05, -0.1, 19.7], elbow: [1, 0.1, -0.2], lift: 26, back: 0, foot: { ...hanging.foot, y: 3.7, z: 5.9 } },
      { ...hanging, hips: [0.55, 13.55], lean: -8, look: -10, grip: [3.05, -0.1, 19.7], elbow: [0.75, 0.25, -1], lift: 2, back: 12, foot: { ...hanging.foot, y: 3.9, z: 10.95 } },
    ],
    beat: [[1, 1300, 350], [0, 1900, 450]],
  },
  squat: {
    props: ['bar'], yaw: -42, hard: 1,
    keys: [
      { hips: [0.12, 8.72], lean: 7, look: -6, foot: stand(1.75, 14), on: [1.5, 14.12], grip: [3.25, 0, 0], elbow: [0.35, 0.9, -1], thumb: IN, wrist: [0, -0.3, 0.6], lift: 4, back: -8 },
      { hips: [2.2, 4.45], lean: 39, look: -26, foot: stand(1.75, 14), on: [1.5, 14.12], grip: [3.25, 0, 0], elbow: [0.35, 0.9, -0.8], thumb: IN, wrist: [0, -0.3, 0.6], lift: 4, back: -8 },
    ],
    beat: [[1, 1900, 250], [0, 1200, 450]],
  },
  pushup: {
    props: [], yaw: -58, pitch: 9, hard: 1,
    keys: [
      { ...straight(15.6, toes), look: -24, grip: [2.7, -2.35, 0.06], flat: 1, palm: [0.12, -1, 0], thumb: IN, elbow: [0.7, 1, -0.1], lift: 0, back: -6 },
      { ...straight(6, toes), look: -28, grip: [2.7, -2.35, 0.06], flat: 1, palm: [0.12, -1, 0], thumb: IN, elbow: [0.75, 1, 0.35], lift: 0, back: 6 },
    ],
    beat: [[1, 1700, 200], [0, 1100, 450]],
  },
  deadlift: {
    props: ['bar'], yaw: -50, hard: 0,
    keys: [
      { hips: [2.7, 4.75], lean: 53, look: -30, foot: stand(1.45), grip: [2.45, -0.3, 2.25], elbow: [0.25, 1, 0], thumb: IN, lift: 0, back: 6 },
      { hips: [0.05, 8.83], lean: 0, look: 0, foot: stand(1.45), grip: [2.45, -1.12, 8.15], elbow: [0.25, 1, 0], thumb: IN, lift: 0, back: 0 },
      { hips: [2.75, 7.05], lean: 47, look: -24, foot: stand(1.45), grip: [2.45, -0.95, 5.35], elbow: [0.25, 1, 0], thumb: IN, lift: 0, back: 4 },
    ],
    beat: [[1, 1500, 400, 2], [0, 1900, 450, 2]],
  },
}; // prettier-ignore
