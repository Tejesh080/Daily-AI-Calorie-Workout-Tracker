// The same exercises for her. Her arms and legs are as long as his, so a movement written in angles is hers as it stands. Her shoulders are
// narrower and her hands smaller: what he grips as wide as his shoulders she grips as wide as hers, and she hangs that much closer to the bar.
import { LONG, dist, her, mid, pose, rad, sub, type Key, type V3 } from './bones';
import type { Motion } from './play';

/** How much nearer to the middle her shoulders are. */
const NARROW = 0.35;
/** The handles of these are a part of the machine, or their hands lie where the thing is. */
const FIXED = new Set(['legpress', 'legext', 'legcurl', 'abductor']);
const LINE = new Set(['pushup', 'highpushup', 'burpee', 'climber']);
/** Between two poses their arms would be a little too short. */
const EASY = new Set(['swing', 'sumo']);
const HANGS = new Set(['pullup', 'fullpullup', 'chinup', 'knee']);
const closer = ([x, y, z]: V3): V3 => [x - NARROW * Math.max(0, Math.min(1, (x - 0.6) / 1.25)), y, z];
const moved = (k: Key, d: V3): Key => ({ ...k, hips: [k.hips[0] + d[1], k.hips[1] + d[2]], foot: { ...k.foot, y: k.foot.y + d[1], z: k.foot.z + d[2] } });
/** The straight line from the heels to the shoulders, so much lower. */
function tipped(k: Key, by: number): Key {
  const long = (LONG.thigh + LONG.shin) * 0.998,
    up = rad(90 - k.lean) - by;
  return { ...k, lean: 90 - (up * 180) / Math.PI, hips: [k.foot.y - long * Math.cos(up), k.foot.z + long * Math.sin(up)] };
}
/** What a pose of his needs to be hers, added to its numbers: for all poses, or for each one. Her back is flatter than his and her seat fuller, so
    where she lies or leans she lies a little lower with her shoulders; a tied knot of hair keeps her head a little further up. */
interface Fix { hips?: [number, number]; lean?: number; look?: number; grip?: V3; foot?: V3; back?: V3; on?: [number, number]; arm?: V3; raised?: V3; tip?: number; elbow?: V3 }
const LIES: Fix = { lean: -5.5, hips: [0, 0.08], look: 33 },
  FLOOR: Fix = { lean: -5, hips: [0, 0.09], look: 30 },
  SITS: Fix = { lean: -2, hips: [0.15, 0], look: 13 },
  UP: Fix = { lean: -2.6, look: 30 };
const FIX: Record<string, Fix | Fix[]> = {
  bench: [LIES, { ...LIES, grip: [0, -0.25, -0.3], elbow: [0.78, -0.75, -0.45] }], closegrip: [LIES, { ...LIES, grip: [0, -0.1, -0.24] }], dbbench: [LIES, { ...LIES, grip: [0, -0.2, -0.25] }], dbfly: LIES,
  incline: [{ lean: -5, hips: [0, 0.03], look: 20 }, { lean: -5, hips: [0, 0.03], look: 20, grip: [0, -0.1, -0.35] }],
  dbfloor: [FLOOR, { ...FLOOR, grip: [0, 0, -0.35] }], crunch: FLOOR, legraise: FLOOR, deadbug: FLOOR, bridge: [FLOOR, UP], onebridge: [FLOOR, UP],
  chestpress: SITS, pecdeck: SITS, legext: SITS, ohp: { lean: -2, hips: [0.03, 0], look: 14, grip: [0, 0.2, 0] }, wallsit: { hips: [0.14, 0], look: 15 },
  hipthrust: [{ lean: -5, grip: [0, 0, -0.25] }, { lean: -2.5, grip: [0, 0, -0.27] }], superman: [{ hips: [0, -0.2], lean: -2.5 }, { hips: [0, -0.2] }], plank: { tip: 1.6, arm: [0, 0, -3] },
  kneepushup: { hips: [0, -0.3] }, birddog: { hips: [0, -0.13] }, cablecrunch: { hips: [0, -0.13], foot: [0, 0, -0.13] }, bandrow: { foot: [0, 0, -0.1] }, row: [{}, { grip: [0, 0.08, 0.2] }],
  squat: { on: [-0.21, -0.21] }, frontsquat: { on: [0.18, -0.18] }, ohext: [{ grip: [0, 0.35, 0] }, { grip: [0.2, 0, 0] }], bss: { back: [0, 0, -0.12] },
  lateral: [{ arm: [2.8, 0, 0] }, {}], curl: [{ arm: [3.5, 0, 0] }, { arm: [1.5, 0, 0] }], hammer: [{ arm: [2, 0, 0] }, {}], dbrow: [{}, { grip: [0.25, 0, 0] }], dbrdl: [{ grip: [0, -0.25, 0] }, {}, {}],
  sideplank: { arm: [2.3, 0, 0], raised: [-2.3, 0, 0] },
}; // prettier-ignore
const ROLL: Record<string, [number, number]> = { sideplank: [74.3, 0.74] };
const plus = <T extends number[]>(a: T, b?: number[]): T => (b ? (a.map((v, i) => v + b[i]) as T) : a);
const foot = (f: Key['foot'], d?: V3) => (d ? { ...f, x: f.x + d[0], y: f.y + d[1], z: f.z + d[2] } : f);
function fixed(k: Key, f: Fix = {}): Key {
  const one: Key = { ...k, hips: plus(k.hips, f.hips), lean: k.lean + (f.lean ?? 0), look: (k.look ?? 0) + (f.look ?? 0), grip: plus(k.grip, f.grip), foot: foot(k.foot, f.foot) };
  if (f.elbow) one.elbow = f.elbow;
  if (f.on) one.on = plus(k.on!, f.on);
  if (f.arm) one.arm = plus(k.arm!, f.arm);
  if (k.other && (f.back || f.raised || f.foot)) one.other = { ...k.other, ...(k.other.foot ? { foot: foot(k.other.foot, f.back ?? f.foot) } : {}), ...(f.raised ? { arm: plus(k.other.arm!, f.raised) } : {}) };
  return f.tip ? tipped(one, rad(f.tip)) : one;
}
function fit(name: string, his: Key, i = 0): Key {
  const f = FIX[name],
    k = fixed(his, Array.isArray(f) ? f[Math.min(i, f.length - 1)] : f);
  let one: Key = { ...k };
  if (!FIXED.has(name)) {
    if (!k.arm) one.grip = closer(k.grip);
    if (k.other?.grip) one.other = { ...k.other, grip: closer(k.other.grip) };
  }
  // she hangs from the bar: as far below it as her arms reach
  if (HANGS.has(name)) for (let i = 0; i < 6; i++) { const d = sub(one.grip, pose(one).pts.grip); if (dist(d, [0, 0, 0]) < 0.004) break; one = moved(one, [0, d[1], d[2]]); }
  // hands on the floor and one straight line to the heels: the whole line tips until the hands lie flat
  else if (k.flat && !k.arm && LINE.has(name) && k.knee?.[2] === -1 && k.lean < 90) for (let i = 0; i < 6; i++) { const d = pose(one).pts.grip[2] - one.grip[2]; if (d < 0.02) break; one = tipped(one, d / 13.4); }
  // what is free she holds where her arms end
  else if (!k.arm && (!k.flat || k.grip[2] > 9) && !k.on && !FIXED.has(name)) { const p = pose(one).pts; if (dist(p.grip, one.grip) > 0.02) one.grip = p.grip; if (EASY.has(name)) one.grip = mid(one.grip, p.shoulder, 0.012); }
  return one;
}
export function hers(all: Record<string, Motion>): Record<string, Motion> {
  if (!her) return all;
  return Object.fromEntries(Object.entries(all).map(([n, m]) => [n, { ...m, ...(ROLL[n] ? { roll: ROLL[n] } : {}), keys: m.keys.map((k, i) => fit(n, k, i)), ...(m.take ? { take: { ...m.take, from: fit(n, m.take.from), via: fit(n, m.take.via) } } : {}) }]));
}
