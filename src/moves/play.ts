// How an exercise runs: poses in numbers and the time between them. The exercises themselves are in src/moves/motions.ts.
import { carried, type Key } from './bones';
import type { Prop } from './props';

/** To which pose, in how many ms, how long he stays there, and through which pose on the way. */
export type Beat = [to: number, ms: number, wait: number, via?: number];
export interface Motion {
  /** He begins in the first one. */
  keys: Key[];
  /** One rep. It ends in the first pose. */
  beat: Beat[];
  props: Prop[];
  /** From where he is looked at: 0 is his front, 90 his right side, -90 his left. From above, in degrees. */
  yaw: number;
  pitch?: number;
  /** The beat in which he works against the weight: his muscles shine brightest then. -1: all the time. */
  hard: number;
  /** The whole of him tips over to his left side, in degrees, and is lifted by so much (side plank). */
  roll?: [number, number];
  /** What has to be in the picture besides him and what he holds: balls, x y z and how large. */
  room?: [number, number, number, number][];
  /** Where he takes the weight from before his first rep and puts it after the last: that pose, the one half way, and the ms between it and the first. */
  take?: { from: Key; via: Key; ms: number; wait: number };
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
/** How long he needs for so many reps, with taking the weight and putting it back. */
export const setMs = (m: Motion, reps: number) => repMs(m) * reps + (m.take ? 2 * (m.take.ms + m.take.wait) : 0);
/** Where in a rep he is at a moment of a set of so many; less than 0 while he takes the weight or puts it back. */
export function repAt(m: Motion, ms: number, reps: number): number {
  const t = ms - (m.take ? m.take.ms + m.take.wait : 0),
    all = repMs(m);
  return t < 0 || t >= all * reps ? Math.min(-1, t < 0 ? t : all * reps - t) : t % all;
}
/** His pose at a moment of a set. */
export function setAt(m: Motion, ms: number, reps: number): Key {
  const t = repAt(m, ms, reps);
  if (t >= 0 || !m.take) return keyAt(m, Math.max(0, t));
  const { from, via, ms: long } = m.take,
    // the same way there and back; he waits with the weight in his hands before the first rep, and with it put down after the last
    far = ms < setMs(m, reps) / 2 ? 1 - ms / long : (ms - setMs(m, reps) + long + m.take.wait) / long;
  return blend(m.keys[0], from, ease(Math.max(0, Math.min(1, far))), via);
}
const REST = 0.75;
/** How brightly the working muscles shine at a moment: 1 while he works against the weight, less on the way back. */
export function effort(m: Motion, ms: number): number {
  if (m.hard < 0) return 1;
  if (ms < 0) return REST;
  let t = ms % repMs(m),
    was = REST;
  for (const [i, [, long, wait]] of m.beat.entries()) {
    const now = i === m.hard ? 1 : REST;
    if (t < long + wait) return was + (now - was) * Math.min(1, t / 300);
    t -= long + wait;
    was = now;
  }
  return was;
}
