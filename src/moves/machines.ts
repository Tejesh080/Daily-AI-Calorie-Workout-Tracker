// The machines, each only as much as the body touches and what moves: a seat, a pad, the arm that turns, never a whole gym.
import { add, her, mid, mul, nor, rad, sub, type Half, type V3 } from './bones';
import { line, slab, twice, type Prop, type Put } from './props';

const post = (a: V3, b: V3, r = 0.24) => line(a, b, r, 'post');
/** A seat with a back: `z` its top, `y` where the back begins, tipped back by `back` degrees from standing. */
export const seat =
  (z: number, y: number, back = 8, high = 3.4): Prop =>
  () => {
    const u = rad(90 - back),
      along: V3 = [0, Math.cos(u), Math.sin(u)],
      behind: V3 = [0, Math.sin(u), -Math.cos(u)];
    return [
      slab([0, y - 1.9, z - 0.3], [1.6, 1.9, 0.3]),
      ...(high ? [slab(add(add([0, y + 0.1, z + 0.5], mul(along, high)), mul(behind, 0.3)), [1.45, high, 0.3], 90 - back)] : []),
      post([0, y - 0.4, z - 0.5], [0, y - 0.4, 0.2], 0.34),
      post([0, y - 0.4, 0.24], [0, y - 4.4, 0.24]),
      post([-1.9, y - 4.4, 0.24], [1.9, y - 4.4, 0.24]),
      post([-2.2, y + 0.9, 0.24], [2.2, y + 0.9, 0.24]),
      ...(high ? [post([0, y + 0.9, 0.24], add(add([0, y + 0.1, z + 0.5], mul(along, high * 1.3)), mul(behind, 0.75)))] : []),
    ];
  };
/** The arm of a machine: from where it turns to the handle in his hand, on both sides. `down` is how the handle stands. */
export const levers =
  (from: V3, over = false): Prop =>
  (_, l) => {
    const g = l.pts.grip,
      t = mul(l.thumb, 0.7),
      top: V3 = over ? [g[0], g[1], from[2]] : g;
    return [line(sub(g, t), add(g, t), 0.17, 'cord'), post(from, top, 0.2), ...(over ? [post(top, g, 0.16), post(from, [0, from[1], from[2]], 0.26)] : [post(from, [from[0], from[1], 0.2], 0.2)])].flatMap(twice);
  };
/** The roll that turns about his knees, before or behind his shins. `side` 1 is before them. */
export const shinRoll =
  (side: 1 | -1): Prop =>
  (_, l) => {
    const { knee, ankle } = l.pts,
      u = nor(sub(ankle, knee)),
      off: V3 = nor([0, u[2], -u[1]]), // before a shin that hangs down: towards -y
      at = add(add(knee, mul(u, 3.35)), mul(off, side * (her ? (side > 0 ? 0.86 : 0.77) : 0.95))),
      arm: V3 = [2.5, knee[1], knee[2]];
    return [{ mesh: 'roller', at: [0, at[1], at[2]], size: [2.1, 1, 1] }, ...twice(post(arm, [2.5, at[1], at[2]], 0.18)), ...twice(line([2.5, at[1], at[2]], [2, at[1], at[2]], 0.14)), ...twice(post([2.5, knee[1], knee[2]], [2.5, knee[1], 0.2], 0.2))];
  };
/** The slope of the leg press: he lies in the seat and pushes the board up along two rails. */
export const press: Prop = (_, l) => {
  const u: V3 = [0, -Math.SQRT1_2, Math.SQRT1_2],
    toes: V3 = [0, Math.SQRT1_2, Math.SQRT1_2],
    a = l.pts.ankle,
    at = add(add([0, a[1], a[2]], mul(u, 0.98)), mul(toes, 0.55)),
    low: V3 = [2.9, 0.4, 0.9];
  return [
    slab(at, [2.75, 1.9, 0.12], -135, 'board'),
    ...twice(line(low, add(low, mul(u, 13)), 0.17)),
    ...twice({ mesh: 'load', at: add([3, at[1], at[2]], mul(u, 0.5)) }),
    ...twice(post(add(low, mul(u, 12.6)), [2.9, low[1] - 12.6 * Math.SQRT1_2, 0.2])),
    ...twice(post([2.9, low[1] - 12.6 * Math.SQRT1_2, 0.24], [2.9, 1, 0.24])),
  ];
};
/** The seat of the leg press, lying back by 52 degrees. */
export const pressSeat: Prop = () => {
  const b: V3 = [0, Math.sin(rad(52)), Math.cos(rad(52))],
    behind: V3 = [0, Math.cos(rad(52)), -Math.sin(rad(52))];
  return [slab(add(add([0, 2.1, 2.5], mul(b, 3)), mul(behind, 1.42)), [1.7, 3.5, 0.32], 38), slab([0, 1.1, 1.35], [1.7, 1.3, 0.3], -22), post([0, 5.4, 3.2], [0, 5.4, 0.2]), post([-2.9, 5.4, 0.24], [2.9, 5.4, 0.24]), post([0, 1.4, 1], [0, 1.4, 0.2])];
};
/** The hack squat: his back lies on a sled that runs on two rails, his feet on a board. */
export const hack =
  (lean: number): Prop =>
  (k, l) => {
    const w: V3 = [0, Math.sin(rad(lean)), Math.cos(rad(lean))],
      behind: V3 = [0, Math.cos(rad(lean)), -Math.sin(rad(lean))],
      hips: V3 = [0, k.hips[0], k.hips[1]],
      back = add(add(hips, mul(w, 2.5)), mul(behind, her ? 1.49 : 1.85)),
      a = l.pts.ankle,
      rail = add([2.5, hips[1], hips[2]], mul(behind, 2.4)),
      down = (rail[2] - 0.4) / w[2],
      foot = rad(-(k.foot.heel ?? 0));
    return [
      slab(back, [1.65, 3.4, 0.3], 90 - lean),
      ...twice(slab(add(add([1.5, hips[1], hips[2]], mul(w, her ? 5.6 : 5.75)), mul(behind, 0.2)), [0.55, 0.85, 0.32], -lean)),
      ...twice(line(sub(rail, mul(w, down)), add(rail, mul(w, 15.5 - down)), 0.17)),
      ...twice({ mesh: 'load', at: add([2.6, rail[1], rail[2]], mul(w, 0.6)) }),
      slab([0, a[1] - 0.45 - 0.9 * Math.sin(foot), a[2] - 0.95], [2.9, 2, 0.14], -(foot * 180) / Math.PI, 'board'),
      post([0, a[1] - 0.6, a[2] - 1.1], [0, a[1] - 0.6, 0.2], 0.3),
      ...twice(post([2.5, a[1] - 0.6, 0.24], [2.5, a[1] + 11, 0.24])),
    ];
  };
/** Pads on the outside of the knees, on arms that turn under the seat. */
export const kneePads: Prop = (_, l) => {
  const k = l.pts.knee,
    h = l.pts.hip,
    u = nor(sub(k, h)),
    out: V3 = nor([-u[1], u[0], 0]),
    at = add(add(h, mul(u, 3.3)), mul(out, her ? 0.79 : 1.05)),
    deg = (Math.atan2(u[0], -u[1]) * 180) / Math.PI;
  return [{ mesh: 'pad 0.26 1.15 0.7', at, turn: [0, 0, Math.sin(rad(deg) / 2), Math.cos(rad(deg) / 2)] } satisfies Put, post(add(at, mul(out, 0.3)), [at[0] + out[0] * 0.3, at[1] + out[1] * 0.3, 2.6], 0.16), post([at[0] + out[0] * 0.3, at[1] + out[1] * 0.3, 2.6], [0.4, -0.2, 2.6], 0.2)].flatMap(twice);
};
/** The pad on the thighs of the seated calf raise, with the plates on its arm. */
export const thighPad: Prop = (_, l) => {
  const k = l.pts.knee,
    y = k[1] + 0.75,
    z = k[2] + (her ? 0.77 : 1.02);
  return [{ mesh: 'roller', at: [0, y, z], size: [2, 1.1, 0.9] }, post([0, y, z], [0, y - 3.6, z + 0.5], 0.2), post([0, y - 3.6, z + 0.5], [0, y - 3.6, 0.2], 0.26), ...twice(post([0, y - 1.9, z + 0.3], [1, y - 1.9, z + 0.3], 0.16)), ...twice({ mesh: 'load', at: [0.9, y - 1.9, z + 0.3], size: [1, 0.62, 0.62] })];
};
/** The two pads for the thighs and the board for the feet of the back extension. */
export const hipPads = (foot: V3, hip: V3, heel: number): Prop => () => {
  const tip = rad(heel);
  const u = nor(sub(hip, foot)),
    down: V3 = [0, u[2], -u[1]],
    at = add(add(foot, mul(u, 6.45)), mul(down, -1.22));
  const deg = (Math.atan2(u[2], -u[1]) * 180) / Math.PI;
  return [
    ...twice(slab([1, at[1], at[2]], [0.82, 1.15, 0.36], -deg)),
    post([0, at[1] - 0.2, at[2] - 0.35], [0, at[1] + 0.2, 0.2], 0.28),
    post([0, at[1] + 0.2, 0.24], [0, foot[1] + 0.9, 0.24]),
    ...[at[1] + 0.2, foot[1] + 0.9].map((y) => post([-2.1, y, 0.24], [2.1, y, 0.24])),
    slab(add(foot, [0, -0.5 * Math.cos(tip) + 0.95 * Math.sin(tip), -0.5 * Math.sin(tip) - 0.95 * Math.cos(tip)]), [2.1, 1.7, 0.12], heel, 'board'),
    post([0, foot[1] + 0.3, foot[2] - 0.9], [0, foot[1] + 0.3, 0.2]),
    { mesh: 'roller', at: add(foot, [0, 0.72, 1.35]), size: [2, 1, 1] },
    ...twice(post([2, foot[1] + 0.72, foot[2] + 1.35], [2, foot[1] + 0.9, 0.3], 0.18)),
  ];
};
/** The pads over the thighs of the pulldown. */
export const thighRolls =
  (y: number, z: number): Prop =>
  () => ((z) => [{ mesh: 'roller', at: [0, y, z], size: [2.1, 1, 1] } satisfies Put, post([0, y, z], [0, y - 1.5, z], 0.2), post([0, y - 1.5, z], [0, y - 1.5, 0.2], 0.26)])(her ? z - 0.28 : z);
/** The bench of the cable row, with a board for each foot. */
export const rowSeat: Prop = (_, l) => {
  const a = l.pts.ankle;
  return [slab([0, 1.1, 2.9], [1.5, 2.4, 0.32]), post([0, 1.1, 2.6], [0, 1.1, 0.2], 0.3), post([0, 2.6, 0.24], [0, a[1] - 1.2, 0.24]), post([-1.9, 2.6, 0.24], [1.9, 2.6, 0.24]), ...twice(slab([1.45, a[1] - 0.95, a[2] + 0.35], [0.85, 1.5, 0.12], -78, 'board')), post([-1.9, a[1] - 1.2, a[2] - 0.6], [1.9, a[1] - 1.2, a[2] - 0.6], 0.2), post([0, a[1] - 1.2, a[2] - 0.6], [0, a[1] - 1.2, 0.2])];
};
/** A long wall behind him. */
export const wall =
  (y: number): Prop =>
  () => [{ mesh: 'board 5 0.12 7.4', at: [0, y, 7.4] }];
/** The step under the front of his feet. */
export const ledge =
  (y: number, z: number, w = 2.6): Prop =>
  () => [slab([0, y, z / 2], [w, 1.1, z / 2], 0, 'board')];
/** Under the foot: where a band goes around it. */
export const sole = (h: Half): V3 => mid(h.pts.ankle, h.pts.toe, 0.75);
/** Something to hold beside the seat. */
export const holds =
  (at: V3, along: V3 = [0, 1, 0]): Prop =>
  () => {
    const u = mul(nor(along), 0.75);
    return [line(sub(at, u), add(at, u), 0.17, 'cord'), post(add(at, u), [at[0], at[1] + u[1], 0.2], 0.16)].flatMap(twice);
  };
