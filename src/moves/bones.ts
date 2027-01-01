// How the 3D man bends. An exercise says where his hips, feet and hands are and how his back leans (a Key); here his 26 bones are worked out
// from that, for one half of him: the other half is its mirror image, or bends by a Key of its own (`other`). Pure sums, no page and no
// graphics, so the form of an exercise can be tested with numbers (tests/man.test.ts, tests/moveform.test.ts).
// In decimetres, as the model stands: x to the side, y to his back, z up.

export type V3 = [number, number, number];
export type Q4 = [number, number, number, number]; // a turn as a quaternion, w last

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const nor = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const dist = (a: V3, b: V3) => len(sub(a, b));
export const mid = (a: V3, b: V3, t = 0.5): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rad = (d: number) => (d * Math.PI) / 180;
/** What of `a` does not go along `u`. */
const off = (a: V3, u: V3): V3 => sub(a, mul(u, dot(a, u)));

export const qmul = (a: Q4, b: Q4): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const back = (q: Q4): Q4 => [-q[0], -q[1], -q[2], q[3]];
const unit = (q: Q4): Q4 => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }; // prettier-ignore
/** A turn around an axis, in radians. */
export const turn = (ax: V3, d: number): Q4 => [...mul(ax, Math.sin(d / 2)), Math.cos(d / 2)];
export const rotate = (q: Q4, v: V3): V3 => {
  const u: V3 = [q[0], q[1], q[2]],
    t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
};
/** The shortest turn from one direction to another. */
export const swing = (a: V3, b: V3): Q4 => {
  const w = 1 + dot(a, b);
  return w < 1e-6 ? turn(nor(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Math.PI) : unit([...cross(a, b), w]);
};
const slerp = (a: Q4, b: Q4, t: number): Q4 => {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
    k = d < 0 ? -1 : 1,
    o = Math.acos(Math.min(1, Math.abs(d))),
    x = o > 1e-3 ? Math.sin((1 - t) * o) / Math.sin(o) : 1 - t,
    y = (o > 1e-3 ? Math.sin(t * o) / Math.sin(o) : t) * k;
  return unit([0, 1, 2, 3].map((i) => a[i] * x + b[i] * y) as Q4);
};
type Frame = [V3, V3, V3];
/** Three directions that stand square on each other: along `u`, then as near to `n` as can be. */
const frame = (u: V3, n: V3): Frame => {
  const a = nor(u),
    b = nor(off(n, a));
  return [a, b, cross(a, b)];
};
/** The turn that takes one frame into another. */
const between = (A: Frame, B: Frame): Q4 => {
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[0][j] * B[0][i] + A[1][j] * B[1][i] + A[2][j] * B[2][i])),
    t = m[0][0] + m[1][1] + m[2][2];
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4];
  }
  const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2,
    j = (i + 1) % 3,
    k = (i + 2) % 3,
    s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2,
    q: Q4 = [0, 0, 0, (m[k][j] - m[j][k]) / s];
  q[i] = s / 4;
  q[j] = (m[j][i] + m[i][j]) / s;
  q[k] = (m[k][i] + m[i][k]) / s;
  return q;
};

/** A bone: turned by q, and what stood at r stands at p now. */
export interface Bone { q: Q4; r: V3; p: V3 }
export const BONES = 26;
const on = (b: Bone, v: V3): V3 => add(rotate(b.q, sub(v, b.r)), b.p);
/** The next bone of a chain, turned around an axis at the joint `r`. */
const next = (b: Bone, r: V3, ax: V3, d: number): Bone => ({ q: qmul(b.q, turn(ax, d)), r, p: on(b, r) });

/** The joints of the two people as their models stand. She has his arms and legs in length, narrower shoulders and smaller hands. */
const HIS = {
  hips: [0, 0.05, 8.85], spine: [0, 0.2, 10], chest: [0, 0.25, 11.6], neck: [0, 0.5, 14.4], head: [0, 0.05, 15.6],
  clav: [0.25, 0.25, 13.95], sh: [1.85, 0.45, 13.75], el: [2.68, 0.45, 11.2], wr: [3.5, -0.16, 9.15],
  hip: [0.95, 0.05, 8.85], knee: [1.2, -0.05, 4.95], ankle: [1.48, 0.42, 0.85], toe: [1.8, -1, 0.25],
} satisfies Record<string, V3>; // prettier-ignore
const HER: Record<keyof typeof HIS, V3> = {
  hips: [0, 0.05, 8.85], spine: [0, 0.2, 10], chest: [0, 0.25, 11.6], neck: [0, 0.5, 14.4], head: [0, 0.25, 15.45],
  clav: [0.22, 0.28, 13.88], sh: [1.5, 0.5, 13.7], el: [2.33, 0.5, 11.15], wr: [3.15, -0.11, 9.1],
  hip: [0.94, 0.05, 8.85], knee: [1.18, -0.05, 4.95], ankle: [1.42, 0.42, 0.85], toe: [1.708, -0.929, 0.25],
}; // prettier-ignore
/** Both joints of each finger, and the three of the thumb. */
const HIS_FINGERS: [V3, V3][] = [
  [[4.2, -0.72, 8.15], [4.34, -0.85, 7.72]], [[4, -0.57, 8.15], [4.08, -0.6, 7.65]],
  [[3.78, -0.4, 8.12], [3.8, -0.47, 7.65]], [[3.53, -0.24, 8.1], [3.51, -0.33, 7.68]],
]; // prettier-ignore
const HIS_THUMB: V3[] = [[3.85, -0.5, 8.85], [4.2, -0.95, 8.62], [4.42, -1.2, 8.57]]; // prettier-ignore
const X: V3 = [1, 0, 0],
  Y: V3 = [0, 1, 0],
  Z: V3 = [0, 0, 1];
/** The hand as it hangs: which way it points, which way the thumb lies, and the way the palm looks. */
const POINTS = nor(sub([3.9, -0.5, 8.15], HIS.wr as V3)),
  THUMBS = nor(off([0.8, -0.6, 0], POINTS)),
  PALM = cross(POINTS, THUMBS);
/** How large her hands are beside his. */
const HAND = 0.88;
const hers = (p: V3): V3 => add(HER.wr, mul(sub(p, HIS.wr as V3), HAND));
export let REST: Record<keyof typeof HIS, V3> = HIS as Record<keyof typeof HIS, V3>,
  her = false;
let FINGERS = HIS_FINGERS,
  THUMB = HIS_THUMB;
/** Who does the exercises from now on. */
export function be(woman: boolean) {
  her = woman;
  REST = woman ? HER : (HIS as Record<keyof typeof HIS, V3>);
  FINGERS = woman ? HIS_FINGERS.map(([a, b]): [V3, V3] => [hers(a), hers(b)]) : HIS_FINGERS;
  THUMB = woman ? HIS_THUMB.map(hers) : HIS_THUMB;
  [DEEP, OUT] = woman ? [0.86 * HAND, 0.4 * HAND + 0.03] : [0.86, 0.4];
}
export const LONG = { thigh: dist(HIS.knee as V3, HIS.hip as V3), shin: dist(HIS.ankle as V3, HIS.knee as V3), arm: dist(HIS.el as V3, HIS.sh as V3), fore: dist(HIS.wr as V3, HIS.el as V3) };
/** How far the middle of what he holds is from the wrist: along the hand, and out of the palm. */
let DEEP = 0.86,
  OUT = 0.4;

export interface Foot {
  /** Where the ankle is. Standing on the floor: z 0.85. */
  x: number; y: number; z: number;
  /** Toes turned out, and the heel lifted, in degrees; how much of that the toes bend back (1: they stay flat). */
  out?: number; heel?: number; bend?: number;
} // prettier-ignore
/** One pose, in numbers. Angles in degrees. */
export interface Key {
  /** Where the hips are: back, and up. */
  hips: [number, number];
  /** The body leans forward (90: face down, -90: on his back); the back rounds; the head looks down. */
  lean: number; curl?: number; look?: number;
  foot: Foot;
  /** Which way the knee and the elbow point. */
  knee?: V3; elbow: V3;
  /** The middle of what the hand holds, or, with `flat`, where the palm lies on the floor. */
  grip: V3; flat?: 1;
  /** Or the arm by its angles: raised to the side, raised to the front (0 hangs, 90 level, 180 up), and how far the elbow bends. A curl or a raise
      then moves in a true arc. The leg the same. The world's down, not the body's: on his back an arm that points up is 180 too. */
  arm?: V3; leg?: V3;
  /** Which way the thumb points; which way the hand does, if not simply on from the arm; how far it bends at the wrist. */
  thumb: V3; palm?: V3; wrist?: V3;
  /** The shoulder goes up and back, in degrees; how far the fingers close. */
  lift?: number; back?: number; fingers?: [number, number];
  /** The bar lies on his upper back or chest, at this place of it (back, up): the hands follow. */
  on?: [number, number];
  /** What the other half does differently. */
  other?: Partial<Key>;
} // prettier-ignore
export interface Half {
  bones: Bone[];
  /** Which way his thumb points: what he holds lies along it. */
  thumb: V3;
  pts: Record<'hip' | 'knee' | 'ankle' | 'toe' | 'shoulder' | 'elbow' | 'wrist' | 'grip' | 'hips' | 'chest' | 'neck' | 'head', V3>;
}

/** Two bones of a fixed length from a to b, bent towards `pole`. */
function reach(a: V3, b: V3, l1: number, l2: number, pole: V3) {
  const d = sub(b, a),
    D = Math.min(len(d), (l1 + l2) * 0.9995),
    u = nor(d),
    x = (l1 * l1 - l2 * l2 + D * D) / (2 * D),
    p = nor(off(pole, u));
  return { mid: add(add(a, mul(u, x)), mul(p, Math.sqrt(Math.max(0, l1 * l1 - x * x)))), end: add(a, mul(u, D)), n: cross(u, p) };
}

/** Which way a limb goes that is raised so far to the side and to the front. */
const way = (side: number, front: number): V3 => [Math.sin(rad(side)), -Math.sin(rad(front)) * Math.cos(rad(side)), -Math.cos(rad(side)) * Math.cos(rad(front))];
/** Two bones from a by their angles, the joint between them pointing to `pole`. */
function limb(a: V3, [side, front, bent]: V3, l1: number, l2: number, pole: V3) {
  const u = way(side, front),
    p = nor(off(pole, u)),
    m = add(a, mul(u, l1));
  return { mid: m, end: add(m, mul(add(mul(u, Math.cos(rad(bent))), mul(p, -Math.sin(rad(bent)))), l2)), n: cross(u, p) };
}

/** Where a bar lies that he carries on his back, in this pose. */
export function carried(k: Key): [number, number] {
  const b = trunk(k)[2],
    p = on(b, [0, ...k.on!]);
  return [p[1], p[2]];
}
function trunk(k: Key): Bone[] {
  const hips: Bone = { q: turn(X, rad(k.lean)), r: REST.hips as V3, p: [0, k.hips[0], k.hips[1]] },
    spine = next(hips, REST.spine as V3, X, rad((k.curl ?? 0) / 2)),
    chest = next(spine, REST.chest as V3, X, rad((k.curl ?? 0) / 2)),
    neck = next(chest, REST.neck as V3, X, rad((k.look ?? 0) / 2));
  return [hips, spine, chest, neck, next(neck, REST.head as V3, X, rad((k.look ?? 0) / 2))];
}

/** The bones of his left half in a pose. The order is the one of the file (ORDER in scripts/muscles_3d/move/pack.py). */
export function pose(k: Key): Half {
  const b = trunk(k),
    [hips, , chest, neck, head] = b;
  // the leg
  const f = k.foot,
    out = rad(f.out ?? 0),
    hip = on(hips, REST.hip as V3),
    pole: V3 = k.knee ? nor(k.knee) : [Math.sin(out + 0.2), -Math.cos(out + 0.2), 0],
    l = k.leg ? limb(hip, k.leg, LONG.thigh, LONG.shin, pole) : reach(hip, [f.x, f.y, f.z], LONG.thigh, LONG.shin, pole),
    leg = (r1: V3, r2: V3, p1: V3, p2: V3): Bone => ({ q: between(frame(sub(r2, r1), cross(sub(r2, r1), [0.2, -1, 0])), frame(sub(p2, p1), l.n)), r: r1, p: p1 }),
    foot: Bone = { q: qmul(turn(Z, out), turn(X, rad(f.heel ?? 0))), r: REST.ankle as V3, p: l.end };
  // the arm: where the wrist must be hangs on how the hand lies, and that on the forearm
  let clav = next(chest, REST.clav as V3, Y, -rad(k.lift ?? 0));
  if (k.back) clav = { ...clav, q: qmul(clav.q, turn(Z, rad(k.back))) };
  const sh = on(clav, REST.sh as V3),
    thumb = nor(k.thumb);
  const free = k.arm && limb(sh, k.arm, LONG.arm, LONG.fore, k.elbow);
  let h = k.palm ? nor(k.palm) : free ? nor(sub(free.end, free.mid)) : nor(sub(k.grip, sh)),
    a: V3 = X,
    palm: V3 = X,
    arm = free ?? { mid: sh, end: sh, n: X };
  for (let i = 0; i < 8; i++) {
    a = nor(off(thumb, h));
    palm = cross(h, a);
    if (!free) arm = reach(sh, k.flat ? add(k.grip, [0, 0, her ? 0.22 : 0.3]) : sub(sub(k.grip, mul(h, DEEP)), mul(palm, OUT)), LONG.arm, LONG.fore, k.elbow);
    if (!k.palm) h = nor(add(h, nor(add(nor(sub(arm.end, arm.mid)), k.wrist ?? [0, 0, 0]))));
  }
  const u0 = sub(REST.el as V3, REST.sh as V3),
    v0 = sub(REST.wr as V3, REST.el as V3),
    qArm = between(frame(u0, cross(u0, Y)), frame(sub(arm.mid, sh), arm.n)),
    easy = qmul(swing(nor(rotate(clav.q, u0)), nor(sub(arm.mid, sh))), clav.q),
    qFore = between(frame(v0, cross(v0, Y)), frame(sub(arm.end, arm.mid), arm.n)),
    qHand = between([POINTS, THUMBS, PALM], [h, a, palm]),
    // the forearm twists along its length, so that the wrist does not wring
    way = nor(sub(arm.end, arm.mid)),
    rel = qmul(qHand, back(qFore));
  let twist = 2 * Math.atan2(rel[0] * way[0] + rel[1] * way[1] + rel[2] * way[2], rel[3]);
  if (twist > Math.PI) twist -= 2 * Math.PI;
  if (twist < -Math.PI) twist += 2 * Math.PI;
  const hand: Bone = { q: qHand, r: REST.wr as V3, p: arm.end };
  b.push(
    clav,
    { q: slerp(easy, qArm, 0.45), r: REST.sh as V3, p: sh },
    { q: qArm, r: REST.sh as V3, p: sh },
    { q: qFore, r: REST.el as V3, p: arm.mid },
    { q: qmul(turn(way, twist * 0.8), qFore), r: REST.el as V3, p: arm.mid },
    hand,
  );
  const across = nor(cross(POINTS, PALM)),
    close = k.fingers ?? (k.flat ? [4, 4] : [82, 88]);
  FINGERS.forEach(([p, r], i) => {
    const one = next(hand, p, across, rad(close[0] + (k.flat ? 0 : i * 2)));
    b.push(one, next(one, r, across, rad(close[1])));
  });
  let t1 = next(hand, THUMB[0], POINTS, k.flat ? rad(-18) : -rad(48));
  if (!k.flat) t1 = { ...t1, q: qmul(t1.q, turn(PALM, -0.25)) };
  const t2 = next(t1, THUMB[1], POINTS, k.flat ? 0 : -rad(42));
  b.push(t1, t2, next(t2, THUMB[2], POINTS, k.flat ? 0 : -rad(40)));
  b.push(leg(REST.hip as V3, REST.knee as V3, hip, l.mid), leg(REST.knee as V3, REST.ankle as V3, l.mid, l.end), foot, next(foot, REST.toe as V3, X, -rad(f.heel ?? 0) * (f.bend ?? 1)));
  return {
    bones: b,
    thumb: a,
    pts: {
      hip, knee: l.mid, ankle: l.end, toe: on(foot, REST.toe as V3), shoulder: sh, elbow: arm.mid, wrist: arm.end,
      grip: k.flat ? sub(arm.end, [0, 0, 0.3]) : add(add(arm.end, mul(h, DEEP)), mul(palm, OUT)),
      hips: hips.p, chest: on(chest, REST.chest as V3), neck: on(neck, REST.neck as V3), head: on(head, [0, -0.1, 16.4]),
    },
  }; // prettier-ignore
}

/** The bones as the graphics chip takes them: eight numbers each, a turn and a way (dual quaternions, so that a bent joint keeps its thickness). */
export function duals(b: Bone[], to: Float32Array): Float32Array {
  b.forEach(({ q, r, p }, i) => {
    const t = sub(p, rotate(q, r)),
      d = qmul([...t, 0], q);
    for (let j = 0; j < 4; j++) {
      to[i * 8 + j] = q[j];
      to[i * 8 + 4 + j] = d[j] / 2;
    }
  });
  return to;
}

/** The tests of the movements run once for each of the two: WHO=her npx vitest run tests/moveform.test.ts */
if ((globalThis as { process?: { env?: Record<string, string> } }).process?.env?.WHO === 'her') be(true);
