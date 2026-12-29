// The exercises, each as a few poses in numbers and the time between them. How to read a pose: Key in src/moves/bones.ts. Decimetres and degrees.
// The rules an exercise has to keep stand in tests/moveform.test.ts; look at one with `node scripts/moves/look.mjs squat bench`.
import { be } from './bones';
import { hers } from './hers';
import { LONG, rad, type Foot, type Key, type V3 } from './bones';
import { hack, hipPads, holds, kneePads, ledge, levers, press, pressSeat, rowSeat, seat, shinRoll, sole, thighPad, thighRolls, wall } from './machines';
import type { Beat, Motion } from './play';
import { BOX, HIGH, HOOK, PAD, acrossBand, band, boxAt, cable, chairAt, crossBench, line, slab, sloped, twoCables, type Prop } from './props';

// ---------- what many of them share ----------
type Pose = Omit<Key, 'grip' | 'elbow' | 'thumb'>;
type Hands = Pick<Key, 'elbow' | 'thumb'> & Partial<Key>;
/** A whole pose: the body, and the hands. */
const key = (p: Pose, h: Hands): Key => ({ grip: [0, 0, 0], curl: 0, lift: 0, back: 0, ...p, ...h });
const IN: V3 = [-1, 0, 0]; // thumbs towards each other
const OUT: V3 = [1, 0, 0];
const FRONT: V3 = [0, -1, 0];
const BACK: V3 = [0, 1, 0];
const UP: V3 = [0, 0, 1];
const open: Partial<Key> = { fingers: [16, 20] }; // a hand that holds nothing
const stand = (x: number, out = 4, y = 0.42): Foot => ({ x, y, z: 0.85, out, heel: 0 });
const tall = (x = 1.4, out = 4): Pose => ({ hips: [0.05, 8.83], lean: 0, look: 0, foot: stand(x, out) });
/** Up on the front of the foot, or below it (less than 0): the toes stay on something `high`. Where the ball of the foot is: y. */
const tiptoe = (x: number, y: number, heel: number, high = 0, out = 4): Foot => {
  const [s, c] = [Math.sin(rad(heel)), Math.cos(rad(heel))];
  return { x, y: y + 1.42 * c - 0.6 * s, z: high + 0.25 + 1.42 * s + 0.6 * c, out, heel, bend: 1 };
};
/** A leg that stands on nothing, by its angles: to the side, to the front (90 level), and how far the knee bends; the foot points by `point`. */
const free = (side: number, front: number, bent: number, point = 0): Pick<Key, 'leg' | 'foot' | 'knee'> => ({
  leg: [side, front, bent],
  foot: { x: 0, y: 0, z: 0, out: side, heel: bent - front + point, bend: 0 },
  knee: [0.05, -Math.cos(rad(front)), Math.sin(rad(front))],
});
/** Hands that go with the chest: where they would be if he stood. */
const at = (p: Pose, x: number, y: number, z: number, h: Hands): Key => key(p, { ...h, on: [y, z], grip: [x, 0, 0] });
/** Clasped before the chest, for the balance. */
const clasped = (p: Pose): Key => at(p, 0.5, -2.2, 12.5, { elbow: [0.9, 0.3, -0.8], thumb: [-0.2, 0.5, 1], fingers: [55, 60] });
/** Beside the ears. */
const ears = (p: Pose): Key => at(p, 1.7, -0.1, 15.5, { elbow: [1, 0.2, -0.1], thumb: [0, 0.6, -1], fingers: [30, 35] });
/** One straight line from his heels to his shoulders, which rises by so many degrees from where his ankles are. */
const straight = (up: number, foot: Foot): Pose => {
  const long = (LONG.thigh + LONG.shin) * 0.998;
  return { hips: [foot.y - long * Math.cos(rad(up)), foot.z + long * Math.sin(rad(up))], lean: 90 - up, foot, knee: [0, 0, -1] };
};
const toes: Foot = { x: 1.15, y: 10.25, z: 1.62, heel: 80, out: 0, bend: 0.97 };
/** First the hard way and then back; or first down and then the hard way up. */
const lift = (up = 1200, top = 350, down = 1700, low = 400): Pick<Motion, 'beat' | 'hard'> => ({ beat: [[1, up, top], [0, down, low]], hard: 0 }); // prettier-ignore
const lower = (down = 1800, low = 250, up = 1200, top = 450): Pick<Motion, 'beat' | 'hard'> => ({ beat: [[1, down, low], [0, up, top]], hard: 1 }); // prettier-ignore
/** Nothing moves but his breath. */
const hold: Pick<Motion, 'beat' | 'hard'> = { beat: [[1, 1700, 150], [0, 1900, 250]], hard: -1 }; // prettier-ignore
/** First one side, then the other, with the first pose in between. */
const sides = (out: number, there: number, back: number, rest: number): Pick<Motion, 'beat' | 'hard'> => ({ beat: [[1, out, there], [0, back, rest], [2, out, there], [0, back, rest]] as Beat[], hard: -1 }); // prettier-ignore
/** The same pose with his sides changed. */
const swapped = (k: Key): Key => {
  const { other: o, ...one } = k;
  return { ...one, ...o, other: Object.fromEntries(Object.keys(o ?? {}).map((n) => [n, one[n as keyof typeof one]])) };
};

// On his back on a bench: buttocks and shoulder blades on the pad. On the floor the same, that much lower.
const lying: Pose = { hips: [0, PAD + 0.77], lean: -81, look: -34, foot: { x: 2.35, y: -3.75, z: 0.85, out: 14, heel: 0 }, knee: [0.35, -1, 0.9], back: -14 };
const lay: Pose = { hips: [0, 0.9], lean: -81, look: -34, foot: stand(1.35, 6, -3.2), knee: [0.1, -0.6, 1] };
const press2: Hands = { elbow: [0.9, -0.55, -0.35], thumb: IN };
/** The bar lies on the hooks over his eyes. He lifts it up and out until it is over his shoulders, and puts it back at the end. */
const offHooks = (x: number): Pick<Motion, 'take'> => {
  const pose = (y: number, z: number) => key(lying, { grip: [x, y, z], elbow: [0.8, -0.6, -0.5], thumb: IN });
  return { take: { from: pose(HOOK.y, HOOK.z), via: pose(HOOK.y - 0.35, HOOK.z + 0.95), ms: 1300, wait: 350 } };
};
// Hanging from the bar, with the feet behind him.
const hanging = { knee: [0.05, -1, -0.35] as V3, foot: { x: 0.95, y: 3.6, z: 5.8, out: 0, heel: 62, bend: 0 } };
const hang = (feet: Partial<Pose> = {}): Pose => ({ hips: [0.25, 8.35], lean: 0, look: -6, ...hanging, foot: { ...hanging.foot, y: 3.7, z: 5.9 }, lift: 26, back: 0, ...feet });
const hung = (feet: Partial<Pose> = {}): Pose => ({ hips: [0.55, 13.55], lean: -8, look: -10, ...hanging, foot: { ...hanging.foot, y: 3.9, z: 10.95 }, lift: 2, back: 12, ...feet });
// On a seat this high.
const sit = (high: number, lean = 0, y = 0, foot: Foot = stand(1.7, 10, y - 3.55)): Pose => ({ hips: [y, high + 1.05], lean, look: -lean * 0.6, foot, knee: [0.2, -1, 0.8] });
// Bent over, back flat.
const bent = (y: number, z: number, lean: number, look = -lean * 0.4): Pose => ({ hips: [y, z], lean, look, foot: stand(1.45) });
const bow = { beat: [[1, 1900, 300, 2], [0, 1300, 400, 2]] as Beat[], hard: 1 }; // prettier-ignore
const bowed = bent(1.5, 8.6, 31, -12);
// One foot stays, the other steps back.
const lungeTop: Pose = { hips: [0.05, 8.83], lean: 2, look: 0, foot: stand(1.3, 0), other: { foot: stand(1.3, 0) } };
const lungeLow: Pose = { hips: [3.9, 4.75], lean: 8, look: -5, foot: stand(1.3, 0), other: { foot: { x: 1.3, y: 8.3, z: 1.75, out: 0, heel: 64 } } };
const lungeMid: Pose = { hips: [1.95, 7.7], lean: 6, look: -3, foot: stand(1.3, 0), other: { foot: { x: 1.3, y: 4.5, z: 2.1, out: 0, heel: 42 } } };
const step = { beat: [[1, 1500, 250, 2], [0, 1200, 500, 2]] as Beat[], hard: 1 }; // prettier-ignore
// On his hands, on the floor.
const palms: Hands = { flat: 1, palm: [0.12, -1, 0], thumb: IN, elbow: [0.7, 1, -0.1] };
const floor = (p: Pose, x = 2.7, y = -2.35, h: Partial<Key> = {}): Key => key(p, { ...palms, grip: [x, y, 0.06], ...h });

const HIS: Record<string, Motion> = {
  // ---------- chest ----------
  bench: { props: ['bench', 'rack', 'bar'], yaw: 44, pitch: 27, ...lower(1700, 250, 1200, 450), ...offHooks(3.45), keys: [key(lying, { ...press2, grip: [3.45, 5, 11.62] }), key(lying, { ...press2, elbow: [0.9, -0.6, -0.5], grip: [3.45, 3.3, 7.45] })] },
  closegrip: { props: ['bench', 'rack', 'bar'], yaw: 44, pitch: 27, ...lower(), ...offHooks(2), keys: [key(lying, { grip: [2, 5, 11.75], elbow: [0.4, -1, -0.3], thumb: IN }), key(lying, { grip: [2, 3.2, 7.45], elbow: [0.45, -1, -0.3], thumb: IN })] },
  dbbench: { props: ['bench', 'bells'], yaw: 48, pitch: 13, ...lower(), keys: [key(lying, { ...press2, grip: [2.1, 5, 11.75] }), key(lying, { ...press2, grip: [4, 4, 7.25] })] },
  dbfloor: { props: ['bells'], yaw: 50, pitch: 14, ...lower(), keys: [key(lay, { ...press2, grip: [2.1, 4.8, 7.1] }), key(lay, { ...press2, grip: [4.05, 3.55, 3.6] })] },
  dbfly: {
    props: ['bench', 'bells'], yaw: 34, pitch: 14, ...lower(2000, 250, 1400, 400),
    keys: [key(lying, { arm: [2.5, 180, 16], elbow: [1, 0, -0.05], thumb: BACK }), key(lying, { arm: [84, 180, 26], elbow: [0.1, 0, -1], thumb: BACK })],
  },
  incline: { props: [sloped(32), 'bells'], yaw: 52, pitch: 9, ...lower(), keys: [[2.1, 4.35, 14.2], [3.95, 3.5, 9.35]].map((g) => key({ ...lying, hips: [0.45, 5.35], lean: -52, look: -16, foot: stand(2.3, 14, -3.2) }, { grip: g as V3, elbow: [0.9, -0.4, -0.6], thumb: IN })) },
  chestpress: { props: [seat(4.3, 1.1), levers([4.4, 2, 3])], yaw: 48, pitch: 8, ...lift(), keys: [[3.35, -0.75, 9.35], [2.45, -4.7, 9.6]].map((g) => key(sit(4.3, -6), { grip: g as V3, elbow: [1, 0.2, -0.35], thumb: IN })) },
  pecdeck: { props: [seat(4.3, 1.1), levers([2.6, 1.2, 14.8], true)], yaw: 26, pitch: 8, ...lift(1300, 400, 1700), keys: [key(sit(4.3, -6), { arm: [74, 86, 20], elbow: [0.3, 1, 0], thumb: UP }), key(sit(4.3, -6), { arm: [3, 87, 24], elbow: [1, 0.1, 0], thumb: UP })] },
  cablefly: {
    props: [twoCables([8.5, 2.6, 16], 5)], yaw: 24, pitch: 5, ...lift(1300, 400, 1800),
    keys: [[72, 72, 24], [2, 76, 24]].map((arm, i) => key({ hips: [0.45, 8.45], lean: 9, look: -5, foot: stand(1.3, 0, -1.3), other: { foot: { x: 1.3, y: 2.6, z: 1.35, out: 6, heel: 28 } } }, { arm: arm as V3, elbow: i ? [1, 0.1, 0.1] : [0.35, 1, -0.1], thumb: [0, -0.2, 1]})),
  },
  pushup: { props: [], yaw: -58, pitch: 9, ...lower(1700, 200, 1100, 450), keys: [floor({ ...straight(15.6, toes), look: -24, back: -6 }), floor({ ...straight(4.2, toes), look: -28, back: 6 }, 2.7, -2.35, { elbow: [0.75, 1, 0.35] })] },
  kneepushup: {
    props: [], yaw: -58, pitch: 9, ...lower(1700, 200, 1100, 450),
    keys: [[30, -24, -6, -0.1], [13.5, -28, 6, 0.35]].map(([up, look, b, e]) => floor({ hips: [5.6 - LONG.thigh * Math.cos(rad(up)), 0.62 + LONG.thigh * Math.sin(rad(up))], lean: 90 - up, look, back: b, foot: { x: 0.95, y: 8.72, z: 3.35, out: 0, heel: 150, bend: 0 }, knee: [0, -0.4, -1] }, 2.7, -2.35, { elbow: [0.75, 1, e] })),
  },
  highpushup: { props: [chairAt(-3.25, -1)], yaw: -76, pitch: 7, ...lower(1700, 200, 1100, 450), keys: [[36.5, -0.1], [22.5, 0.3]].map(([up, e]) => key({ ...straight(up, { ...toes, y: 10.6 }), look: -26, back: e > 0 ? 6 : -6 }, { ...palms, grip: [1.6, -1.6, 4.56], elbow: [0.75, 1, e] })) },
  dand: {
    props: [], yaw: -74, pitch: 7, hard: 1, beat: [[1, 1100, 0], [2, 800, 350], [0, 1300, 400]],
    keys: [
      floor({ hips: [3.1, 7.3], lean: 136, look: 6, foot: tiptoe(1.15, 8.2, 40, 0, 0), knee: [0, -1, 0] }, 2.3, -4, { elbow: [0.8, 1, 0], lift: 2 }),
      floor({ hips: [-0.1, 2.05], lean: 95, look: -34, foot: tiptoe(1.15, 8.2, 80, 0, 0), knee: [0, 0, -1], back: 6 }, 2.3, -4, { elbow: [0.55, 1, 0.5] }),
      floor({ hips: [-0.05, 1.5], lean: 62, curl: -29, look: -22, foot: tiptoe(1.15, 8.2, 80, 0, 0), knee: [0, 0, -1] }, 2.3, -4, { elbow: [0.6, 1, 0] }),
    ],
  },
  // ---------- back ----------
  row: { props: ['bar'], yaw: -56, pitch: 6, ...lift(1000, 300, 1500, 350), keys: [key({ ...bent(2.5, 7.95, 48), back: -4 }, { grip: [2.6, -0.95, 5.7], elbow: [0.6, 1, 0.3], thumb: IN }), key({ ...bent(2.5, 7.95, 48), back: 12 }, { grip: [2.6, 0.38, 7.72], elbow: [0.6, 1, 0.9], thumb: IN })] },
  dbrow: {
    props: ['one bell', chairAt(-3.35, -1, -1.6)], yaw: -58, pitch: 7, ...lift(1000, 300, 1500, 350),
    keys: [[2, -1.8, 3.6], [2.35, 1.75, 7.6]].map((g, i) => key({ ...bent(2.75, 7.75, 72, -30), foot: stand(1.5, 4, 1.4), back: i ? 10 : -6, other: { foot: stand(1.4, 4, -0.2), back: 0, grip: [1.5, -1.95, 4.56], flat: 1, palm: [0.1, -1, 0], thumb: IN, elbow: [0.5, 1, 0] } }, { grip: g as V3, elbow: [0.25, 0.8, 1], thumb: FRONT })),
  },
  pulldown: { props: [seat(4.3, 1.1, 8, 0), thighRolls(-2.4, 6.55), cable([0, -1.5, 18.6], 'bar', 2.2, -3.8)], yaw: 128, pitch: 4, ...lift(1100, 350, 1700, 400), keys: [key({ ...sit(4.3, -8), look: -2, lift: 26 }, { grip: [3.6, -0.55, 16.1], elbow: [1, 0, -0.3], thumb: IN }), key({ ...sit(4.3, -14), look: -4, lift: 0, back: 12 }, { grip: [3.6, -0.2, 10.2], elbow: [0.75, 0.25, -1], thumb: IN })] },
  cablerow: {
    props: [rowSeat, cable([0, -9.6, 5.4], 'grip', 3.4)], yaw: 62, pitch: 7, room: [[0, -7.2, 2.4, 1.9]], ...lift(1100, 350, 1600, 350),
    keys: [[10, 0.6, -5.05, 7.3, -8], [-3, 0.6, -0.75, 6.95, 14]].map(([lean, x, y, z, b]) => key({ hips: [0.9, 4.2], lean, look: -4, foot: { x: 1.45, y: -6.35, z: 3.6, out: 0, heel: -78, bend: 0 }, knee: [0.2, -0.2, 1], back: b }, { grip: [x, y, z], elbow: [0.4, 1, -0.5], thumb: [0, -0.15, 1] })),
  },
  facepull: { props: [cable([0, -8.6, 16.9], 'rope', 1.4)], yaw: 128, pitch: 4, ...lift(1100, 700, 1600, 350), keys: [key({ ...tall(1.6), hips: [0.3, 8.75], lean: -2, back: -8 }, { grip: [0.65, -4.15, 16.5], elbow: [1, 0.3, -0.2], thumb: [0, 0.7, 1] }), key({ ...tall(1.6), hips: [0.3, 8.75], lean: -4, back: 14 }, { grip: [2.25, 0.1, 16], elbow: [1, 0.35, -0.1], thumb: [0, 1, 0.35] })] },
  straightarm: {
    props: [cable([0, -8.2, 18.6], 'bar', 3)], yaw: 118, pitch: 4, hard: 0, beat: [[1, 1300, 350, 2], [0, 1700, 350, 2]],
    keys: [[-5.8, 15.4], [-0.8, 7.5], [-5.36, 10.17]].map((g) => key({ hips: [0.95, 8.55], lean: 22, look: -8, foot: stand(1.4) }, { grip: [1.95, ...g] as unknown as V3, elbow: [1, 0.3, 0.2], thumb: IN })),
  },
  bandrow: {
    props: [band(sole, (h) => h.pts.grip)], yaw: 58, pitch: 9, ...lift(1100, 350, 1600, 350),
    keys: [[6, 1, -4.75, 4.3, -8], [-3, 1.75, -0.6, 4.1, 14]].map(([lean, x, y, z, b]) => key({ hips: [0.9, 1], lean, look: -4, foot: { x: 1.1, y: -6.6, z: 0.95, out: 0, heel: -82, bend: 0 }, knee: [0.2, 0, 1], back: b }, { grip: [x, y, z], elbow: [0.4, 1, -0.4], thumb: [0, -0.2, 1] })),
  },
  bandapart: { props: [acrossBand], yaw: 30, pitch: 6, ...lift(1100, 400, 1600, 350), keys: [key({ ...tall(1.6), back: -8 }, { arm: [6, 88, 6], elbow: [1, 0, -0.2], thumb: IN }), key({ ...tall(1.6), back: 14 }, { arm: [73, 88, 6], elbow: [0.2, 1, -0.3], thumb: FRONT })] },
  pullup: {
    props: ['pullbar', (_, l) => [0.22, -0.22].map((x) => line([x, -0.25, HIGH - 0.15], [x * 2.2, l.pts.knee[1] + 0.75, l.pts.knee[2] - 0.68], 0.12, 'band', 0.5))], yaw: 40, pitch: 2, ...lift(1300, 350, 1900, 450),
    keys: [key({ ...hang(free(-3, 52, 112, 20)), hips: [0.35, 8.35] }, { grip: [3.05, -0.1, HIGH], elbow: [1, 0.1, -0.2], thumb: IN }), key({ ...hung(free(-3, 58, 116, 20)) }, { grip: [3.05, -0.1, HIGH], elbow: [0.75, 0.25, -1], thumb: IN })],
  },
  fullpullup: { props: ['pullbar'], yaw: 146, pitch: 2, ...lift(1300, 350, 1900, 450), keys: [key(hang(), { grip: [3.05, -0.1, HIGH], elbow: [1, 0.1, -0.2], thumb: IN }), key(hung(), { grip: [3.05, -0.1, HIGH], elbow: [0.75, 0.25, -1], thumb: IN })] },
  chinup: { props: ['pullbar'], yaw: 38, pitch: 2, ...lift(1300, 350, 1900, 450), keys: [key({ ...hang(), hips: [0.3, 8.3] }, { grip: [1.95, -0.1, HIGH], elbow: [0.5, -1, -0.2], thumb: OUT }), key({ ...hung(), hips: [0.75, 13.5] }, { grip: [1.95, -0.1, HIGH], elbow: [0.35, -0.5, -1], thumb: OUT })] },
  // ---------- shoulders ----------
  ohp: { props: [sloped(82), 'bells'], yaw: 34, pitch: 6, ...lift(1300, 300, 1900, 350), keys: [[3.9, -0.45, 12.6], [2.15, 0.05, 16.75]].map((g, i) => key({ ...sit(PAD, -7, -0.3), look: 3, lift: i ? 28 : 6 }, { grip: g as V3, elbow: i ? [1, -0.35, -0.2] : [0.75, -0.25, -1], thumb: IN })) },
  barpress: {
    props: ['bar'], yaw: -36, pitch: 5, hard: 0, beat: [[1, 1300, 350, 2], [0, 1900, 400, 2]],
    keys: [key({ ...tall(1.6), lean: -3, look: -4, lift: 4 }, { grip: [2.7, -1.25, 13.75], elbow: [0.6, -0.6, -1], thumb: IN, wrist: [0, 0.1, 0.8] }), key({ ...tall(1.6), look: 2, lift: 28 }, { grip: [2.7, 0, 20.2], elbow: [1, -0.4, -0.2], thumb: IN, wrist: [0, 0.1, 0.6] }), key({ ...tall(1.6), lean: -4, look: -12, lift: 14 }, { grip: [2.7, -1.35, 16.3], elbow: [0.9, -0.5, -0.6], thumb: IN, wrist: [0, 0.1, 0.7] })],
  },
  pike: {
    props: [], yaw: -70, pitch: 7, ...lower(1700, 200, 1200, 400),
    keys: [floor({ hips: [0.75, 8.3], lean: 146, look: -8, foot: { ...toes, y: 4.2, heel: 58, z: 1.75 }, knee: [0, -1, 0.3], lift: 16 }, 2.4, -5.6, { elbow: [0.8, 1, 0] }), floor({ hips: [-1.75, 7.1], lean: 143, look: -6, foot: { ...toes, y: 4.2, heel: 66, z: 1.75 }, knee: [0, -1, 0.3] }, 2.4, -5.6, { elbow: [0.85, 1, 0.2] })],
  },
  lateral: { props: ['bells'], yaw: -20, pitch: 6, ...lift(1100, 300, 1700, 300), keys: [[13, 6, 12], [92, 8, 14]].map((arm) => key({ ...tall(1.5), hips: [0.35, 8.8], lean: 8, look: -5 }, { arm: arm as V3, elbow: [0, 1, 0.02], thumb: FRONT })) },
  frontraise: { props: ['bells'], yaw: 58, pitch: 5, ...lift(1200, 300, 1700, 300), keys: [[8, 26, 12], [6, 95, 12]].map((arm) => key(tall(1.5), { arm: arm as V3, elbow: [1, 0.2, 0.1], thumb: IN })) },
  revfly: { props: ['bells'], yaw: 34, pitch: 14, ...lift(1100, 350, 1600, 300), keys: [key({ ...bent(2.75, 7.9, 74, -26), back: -8 }, { arm: [4, 0, 16], elbow: [1, 0.1, 0.05], thumb: FRONT }), key({ ...bent(2.75, 7.9, 74, -26), back: 14 }, { arm: [84, 0, 18], elbow: [0.1, 0.1, 1], thumb: FRONT })] },
  // ---------- arms ----------
  curl: { props: ['bells'], yaw: -34, pitch: 5, ...lift(1100, 350, 2200, 300), keys: [key(tall(1.5), { arm: [13, 2, 12], elbow: [0.1, 1, 0], thumb: [0.5, -1, 0] }), key(tall(1.5), { arm: [9, 8, 134], elbow: [0.1, 1, 0], thumb: [1, 0.2, -0.5] })] },
  hammer: { props: ['bells'], yaw: -34, pitch: 5, ...lift(1100, 350, 1700, 300), keys: [key(tall(1.5), { arm: [14, 2, 12], elbow: [0, 1, 0], thumb: FRONT }), key(tall(1.5), { arm: [10, 8, 128], elbow: [0, 1, 0], thumb: [0, 0.8, 0.75] })] },
  barcurl: {
    // His hands stay where they hold the bar; it goes in a true arc around his elbows.
    props: ['bar'], yaw: -40, pitch: 5, hard: 0, beat: [[1, 1200, 350, 2], [0, 1800, 300, 2]],
    keys: [[-1.5, 8.4], [-1.64, 13.65], [-3.02, 11.15]].map((g) => key(tall(1.5), { grip: [2.35, ...g] as unknown as V3, elbow: [0.42, -0.4, -2.62], thumb: OUT })),
  },
  pushdown: { props: [cable([0, -3.6, 18.4], 'rope', 4.2)], yaw: 116, pitch: 4, ...lift(1000, 400, 1600, 300), keys: [key({ ...tall(1.5), hips: [0.35, 8.75], lean: 9, look: -4 }, { arm: [5, 6, 92], elbow: [0.1, 1, 0], thumb: [0, 0.3, 1] }), key({ ...tall(1.5), hips: [0.35, 8.75], lean: 9, look: -4 }, { arm: [9, 4, 8], elbow: [0.1, 1, 0], thumb: [0, -1, 0.1] })] },
  ohext: { props: ['bell'], yaw: 68, pitch: 5, ...lift(1200, 350, 1800, 300), keys: [key({ ...tall(1.5), look: 4, lift: 26 }, { grip: [0.42, 2.35, 15.3], elbow: [-0.25, -0.75, 2.5], thumb: [-0.1, -0.7, -0.7], fingers: [50, 60] }), key({ ...tall(1.5), look: 4, lift: 26 }, { grip: [0.42, 0.35, 19.95], elbow: [-0.25, -0.75, 2.5], thumb: [-0.2, 1, 0], fingers: [50, 60] })] },
  chairdip: { props: [chairAt(3.05)], yaw: 62, pitch: 7, ...lower(1600, 200, 1200, 400), keys: [key({ hips: [-0.3, 4.6], lean: 0, foot: stand(1.35, 4, -5.1), knee: [0.1, -0.6, 1], lift: 4 }, { ...palms, grip: [1.75, 1.45, 4.56], palm: [0.05, -1, 0], elbow: [0.15, 1, 0.1] }), key({ hips: [-0.35, 2.85], lean: 3, foot: stand(1.35, 4, -5.1), knee: [0.1, -0.6, 1], lift: 12 }, { ...palms, grip: [1.75, 1.45, 4.56], palm: [0.05, -1, 0], elbow: [0.15, 1, 0.1] })] },
  // ---------- thighs and hips, standing ----------
  squat: { props: ['bar'], yaw: -42, ...lower(1900, 250, 1200, 450), keys: [[0.12, 8.72, 7, -6, -1], [2.2, 4.45, 39, -26, -0.8]].map(([y, z, lean, look, e]) => key({ hips: [y, z], lean, look, foot: stand(1.75, 14), lift: 4, back: -8 }, { on: [1.5, 14.12], grip: [3.25, 0, 0], elbow: [0.35, 0.9, e], thumb: IN, wrist: [0, -0.3, 0.6] })) },
  frontsquat: { props: ['bar'], yaw: -42, ...lower(1900, 250, 1200, 450), keys: [[0.1, 8.72, 2, 0], [1.75, 4.35, 24, -14]].map(([y, z, lean, look]) => key({ hips: [y, z], lean, look, foot: stand(1.75, 16), lift: 10, back: -10 }, { on: [-1.12, 14.15], grip: [2.35, 0, 0], elbow: [0.35, -1, 0.25], thumb: IN, wrist: [0, 0.8, 0.8], fingers: [58, 50] })) },
  goblet: { props: ['bell'], yaw: -40, ...lower(1900, 250, 1200, 450), keys: [[0.1, 8.72, 1, 0], [1.95, 4.35, 27, -16]].map(([y, z, lean, look]) => at({ hips: [y, z], lean, look, foot: stand(1.75, 16), back: -6 }, 0.62, -2.05, 13.5, { elbow: [0.4, -0.2, -1], thumb: [0, 1, 0], fingers: [40, 50] })) },
  bwsquat: { props: [], yaw: -44, ...lower(1800, 250, 1200, 400), keys: [key({ hips: [0.1, 8.75], lean: 1, look: 0, foot: stand(1.7, 14) }, { arm: [10, 6, 12], elbow: [0.2, 1, 0], thumb: [-0.2, -1, 0.2], ...open }), key({ hips: [2.2, 4.4], lean: 36, look: -22, foot: stand(1.7, 14) }, { arm: [2, 88, 6], elbow: [0.6, 0.3, -1], thumb: [-0.2, -0.1, 1], ...open })] },
  baithak: {
    props: [], yaw: -58, ...lower(1400, 60, 1250, 250),
    keys: [key({ hips: [0.1, 8.72], lean: 1, look: 0, foot: tiptoe(1.5, -1, 0, 0, 10) }, { arm: [3, 88, 6], elbow: [0.6, 0.3, -1], thumb: [-0.2, 0, 1], ...open }), key({ hips: [1.35, 3.5], lean: 24, look: -14, foot: tiptoe(1.5, -1, 34, 0, 10) }, { arm: [14, -16, 8], elbow: [0.4, 1, 0], thumb: [-0.2, -1, 0.1], ...open })],
  },
  wallsit: { props: [wall(1.42)], yaw: -52, ...hold, keys: [0, 0.6].map((b) => key({ hips: [0, 5.02], lean: 0, look: b, curl: -b, foot: stand(1.55, 4, -3.5) }, { arm: [9, -2, 6], elbow: [0.4, 1, 0], thumb: FRONT, ...open })) },
  hacksquat: { props: [hack(28)], yaw: -58, pitch: 7, ...lower(1900, 250, 1300, 400), keys: [0, 3.75].map((d) => at({ hips: [1.35 - d * Math.sin(rad(28)), 8.85 - d * Math.cos(rad(28))], lean: -28, look: 16, foot: { x: 1.6, y: -2.45, z: 1.95, out: 10, heel: -20, bend: 0 }, knee: [0.25, -1, 0.5] }, 1.75, -1.35, 13.9, { elbow: [0.6, -0.3, -1], thumb: IN })) },
  sumo: {
    props: ['bar'], yaw: -34, hard: 0, beat: [[1, 1500, 400, 2], [0, 1900, 450, 2]],
    keys: [[2.2, 4.4, 48, -26, -0.45, 2.27], [0.05, 8.35, 0, 0, -1.15, 7.7], [1.75, 6.35, 32, -20, -0.75, 4.95]].map(([y, z, lean, look, by, bz]) => key({ hips: [y, z], lean, look, foot: stand(3, 36) }, { grip: [1.05, by, bz], elbow: [0.25, 1, 0], thumb: IN })),
  },
  deadlift: {
    // The bar hangs from long arms, so its way is that of his shoulders.
    props: ['bar'], yaw: -112, hard: 0, beat: [[1, 1500, 400, 2], [0, 1900, 450, 2]],
    keys: [[2.7, 4.7, 53.5, -30, -5.5, 9, 6], [0.05, 8.83, 0, 0, 15.5, 5, 0], [2.75, 7.05, 47, -24, 6, 7, 4]].map(([y, z, lean, look, front, bend, b]) => key({ hips: [y, z], lean, look, foot: stand(1.45), back: b }, { arm: [6.5, front, bend], elbow: [0.25, 1, 0], thumb: IN, lift: 0 })),
  },
  rdl: { props: ['bar'], yaw: -112, ...bow, keys: [key(tall(1.45), { grip: [2.45, -1.12, 8.1], elbow: [0.25, 1, 0], thumb: IN }), key({ ...bent(2.7, 8.35, 66, -26), back: 2 }, { grip: [2.45, -0.2, 5.2], elbow: [0.25, 1, 0], thumb: IN }), key(bowed, { grip: [2.45, -0.42, 7.2], elbow: [0.25, 1, 0], thumb: IN })] },
  dbrdl: { props: ['bells'], yaw: -112, ...bow, keys: [key(tall(1.45), { grip: [2.05, -1.35, 8.15], elbow: [0.25, 1, 0], thumb: IN }), key({ ...bent(2.7, 8.35, 66, -26), back: 2 }, { grip: [2.05, -0.65, 5.1], elbow: [0.25, 1, 0], thumb: IN }), key(bowed, { grip: [2.05, -1.0, 7.2], elbow: [0.25, 1, 0], thumb: IN })] },
  swing: {
    props: ['kettle'], yaw: -106, hard: 0, beat: [[1, 560, 90, 2], [0, 640, 60, 2]],
    keys: [[2.65, 7.35, 56, -26, 0.75, 5.35], [-0.1, 8.7, -4, 2, -5.05, 13.4], [1.25, 8.25, 26, -12, -2.55, 7.65]].map(([y, z, lean, look, gy, gz]) => key({ hips: [y, z], lean, look, foot: stand(1.95, 14) }, { grip: [0.36, gy, gz], elbow: [0.7, 0.8, 0.1], thumb: IN })),
  },
  bss: {
    props: [chairAt(6.25)], yaw: -62, pitch: 6, ...lower(1800, 250, 1300, 400),
    keys: [[-0.75, 8.35, 4], [1, 4.95, 14]].map(([y, z, lean]) => clasped({ hips: [y, z], lean, look: -lean * 0.6, foot: stand(1.2, 2, -1.6), other: { foot: { x: 1.2, y: 5.15, z: 5.05, out: 0, heel: 158, bend: 0 }, knee: [0.1, -0.5, -1] } })),
  },
  revlunge: { props: [], yaw: -56, ...step, keys: [lungeTop, lungeLow, lungeMid].map(clasped) },
  dblunge: { props: ['bells'], yaw: -56, ...step, keys: ([[lungeTop, [2.87, 0.15, 8.02]], [lungeLow, [2.88, 3.45, 3.96]], [lungeMid, [2.87, 1.65, 6.92]]] as [Pose, V3][]).map(([p, grip]) => key(p, { grip, elbow: [0.2, 1, 0], thumb: FRONT })) },
  stepup: {
    props: [boxAt(-2.75)], yaw: -60, pitch: 6, hard: 0, beat: [[1, 1300, 300, 2], [0, 1600, 400, 2]],
    keys: ([[0.35, 8.35, 20, [1.45, 1.5, 0.85, 0], 8], [-2.15, 12.75, 0, [1.2, -2, BOX + 0.85, 0], 0], [-1.35, 10.6, 14, [1.35, 0.95, 4.6, 24], 14]] as [number, number, number, number[], number][]).map(([y, z, lean, [fx, fy, fz, heel], a]) => key({ hips: [y, z], lean, look: -lean * 0.5, foot: stand2(1.2, -2, BOX), other: { foot: { x: fx, y: fy, z: fz, out: 0, heel }, arm: [9, a, 22] } }, { arm: [9, 4 - a, 22], elbow: [0.2, 1, 0], thumb: FRONT, fingers: [45, 50] })),
  },
  // ---------- thighs and hips, on a machine or lying ----------
  legpress: { props: [pressSeat, press, holds([2.55, 1.5, 2.6], [0, -1, 1])], yaw: 60, pitch: 9, room: [[3, -8.5, 9.6, 0.5], [3, -8.5, 0.4, 0.4]], ...lower(1800, 250, 1300, 400), keys: [7.85, 4.95].map((d) => key({ hips: [2.1, 2.5], lean: -52, look: 6, foot: { x: 1.5, y: 2.1 - d * Math.SQRT1_2, z: 2.5 + d * Math.SQRT1_2, out: 6, heel: -135, bend: 0 }, knee: [0.3, 0.6, 1] }, { grip: [2.55, 1.5, 2.6], elbow: [1, 0.4, 0.2], thumb: [0, -0.7, 0.7] })) },
  legext: { props: [seat(4.7, 1.1, 10), shinRoll(1), holds([2.35, -0.7, 5.35])], yaw: 50, pitch: 7, ...lift(1100, 1000, 1700, 300), keys: [98, 10].map((b) => key({ hips: [0, 5.75], lean: -8, look: 4, ...free(4, 88, b, b < 50 ? 6 : 0) }, { grip: [2.35, -0.7, 5.35], elbow: [0.6, 1, 0], thumb: FRONT })) },
  legcurl: {
    props: [() => [slab([0, -0.75, PAD - 0.36], [1.42, 4.55, 0.36]), line([0, -3.6, PAD - 0.8], [0, -3.6, 0.2], 0.28, 'post'), line([0, 2.6, PAD - 0.8], [0, 2.6, 0.2], 0.28, 'post'), line([-2, -3.6, 0.22], [2, -3.6, 0.22], 0.22, 'post'), line([-2.4, 2.6, 0.22], [2.4, 2.6, 0.22], 0.22, 'post'), line([0, -3.6, 0.3], [0, 2.6, 0.3], 0.2, 'post')], shinRoll(-1), holds([1.9, -5.9, 3.3])], yaw: 58, pitch: 10, ...lift(1200, 400, 1800, 300),
    keys: [8, 112].map((b) => key({ hips: [0, PAD + 1.02], lean: 89, look: -14, ...free(4, -90, b, 0) }, { grip: [1.9, -5.9, 3.3], elbow: [1, 0.5, 0.2], thumb: FRONT })),
  },
  abductor: { props: [seat(4.1, 1.1, 8, 0), kneePads, holds([2.1, -0.4, 4.6])], yaw: 160, pitch: 16, room: [[0, 2.2, 0.4, 0.4]], ...lift(1200, 400, 1700, 300), keys: [5, 40].map((s) => key({ hips: [0, 5.15], lean: -7, look: 4, ...free(s, 89, 90) }, { grip: [2.1, -0.4, 4.6], elbow: [0.8, 1, 0], thumb: FRONT })) },
  hipthrust: {
    props: [crossBench, 'bar', 'sleeve'], yaw: 114, pitch: 3, ...lift(1200, 1000, 1600, 300),
    keys: [[0.1, 2.95, -55, 12, -0.75, 4.05], [0.05, 4.95, -88, 42, -0.2, 6.25]].map(([y, z, lean, look, by, bz]) => key({ hips: [y, z], lean, look, foot: stand(1.65, 12, -3.75), knee: [0.25, -0.6, 1] }, { grip: [2.75, by, bz], elbow: [1, 0.3, -0.3], thumb: IN })),
  },
  bridge: { props: [], yaw: 62, pitch: 9, ...lift(1100, 1000, 1500, 300), keys: [[0, 0.9, -81, -34], [0.6, 3.6, -114, 8]].map(([y, z, lean, look]) => floor({ ...lay, hips: [y, z], lean, look }, 3, 0.35, { elbow: [1, 0, 0.3] })) },
  onebridge: { props: [], yaw: 62, pitch: 9, ...lift(1100, 450, 1500, 300), keys: [[0, 0.9, -81, -34, 108], [0.6, 3.6, -114, 8, 114]].map(([y, z, lean, look, f]) => floor({ ...lay, hips: [y, z], lean, look, other: free(3, f, 5, 0) }, 3, 0.35, { elbow: [1, 0, 0.3] })) },
  backext: {
    props: [hipPads([0, 4.2, 1.95], [0, -1.45, 7.55], 30)], yaw: 62, pitch: 6, room: [[0, 5.6, 1.2, 1]], ...lower(1800, 250, 1300, 350),
    keys: [[45, 0], [122, -8]].map(([lean, look]) => ears({ hips: [-1.45, 7.55], lean, look, foot: { x: 1.1, y: 4.2, z: 1.95, out: 0, heel: 30, bend: 0 }, knee: [0, -1, 0] })),
  },
  superman: { props: [], yaw: 58, pitch: 10, ...lift(1100, 2000, 1500, 400), keys: [key({ hips: [0, 1.5], lean: 91, look: -10, ...free(5, -88, 3, 55) }, { arm: [14, 88, 6], elbow: [1, 0.1, 0.1], thumb: [-0.3, 0, 1], ...open }), key({ hips: [0, 1.36], lean: 84, curl: -20, look: -16, ...free(5, -103, 3, 55) }, { arm: [14, 106, 6], elbow: [1, 0.1, 0.1], thumb: [-0.3, 0, 1], ...open })] },
  // ---------- calves ----------
  calf: { props: [ledge(-1.7, 1.1, 2.4)], yaw: 112, pitch: 5, ...lift(1000, 1000, 1500, 1000), keys: [-16, 42].map((h) => { const foot = tiptoe(1.3, -1, h, 1.1); return key({ hips: [-0.45, foot.z + 7.92], lean: 1, look: 0, foot }, { arm: [11, 3, 10], elbow: [0.1, 1, 0], thumb: FRONT, ...open }); }) }, // prettier-ignore
  seatedcalf: {
    props: [seat(4.3, 1.1, 8, 0), thighPad, ledge(-5, 1.1, 2.2)], yaw: 64, pitch: 7, ...lift(1000, 1000, 1500, 350),
    keys: [[-14, 7.15], [32, 8.1]].map(([h, z]) => key({ hips: [0, 5.35], lean: 5, look: -2, foot: tiptoe(1.35, -4.35, h, 1.1), knee: [0.05, -0.8, 1] }, { grip: [1.6, -3, z], elbow: [0.7, 0.6, -1], thumb: IN })),
  },
  // ---------- belly and back, held or lying ----------
  plank: { props: [], yaw: -62, pitch: 8, ...hold, keys: [5.2, 5.7].map((up) => key({ ...straight(up, toes), look: -14 }, { arm: [3, 0, 95], elbow: [0, 1, 0], thumb: [-0.15, 0, 1] })) },
  sideplank: {
    props: [], yaw: -8, pitch: 7, roll: [72, 0.62], ...hold,
    keys: [0, 1].map((b) => key({ hips: [0.05, 8.83], lean: b, look: 0, foot: { x: 0.4, y: 0.42, z: 0.85, out: 0, heel: 0 }, other: { foot: { x: 0.35, y: 0.42, z: 0.85, out: 0, heel: 0 }, arm: [108, 0, 4], elbow: [0, 1, 0], thumb: FRONT, ...open } }, { arm: [72, 0, 90], elbow: [0, 1, 0], thumb: IN })),
  },
  crunch: { props: [], yaw: 62, pitch: 9, ...lift(1000, 400, 1500, 300), keys: [[0, -30], [46, -12]].map(([curl, look]) => ears({ ...lay, curl, look })) },
  cablecrunch: { props: [cable([0, -3.9, 17.6], 'rope', 1.6, -2.2)], yaw: 64, pitch: 6, ...lift(1200, 400, 1700, 300), keys: [[10, 0, 0], [30, 66, 14]].map(([lean, curl, look]) => at({ hips: [1.2, 4.3], lean, curl, look, foot: { x: 1.15, y: 4.15, z: 0.6, out: 0, heel: 168, bend: 0 }, knee: [0.05, -1, -0.35] }, 1.35, -0.6, 15.8, { elbow: [0.5, -0.7, -1], thumb: [0, -0.2, 1] })) },
  legraise: { props: [], yaw: 62, pitch: 9, ...lift(1400, 250, 1900, 300), keys: [97, 175].map((f) => floor({ ...lay, hips: [0, 1.15], lean: -84, ...free(2, f, 5, 22), look: -30 }, 0.75, 0.55, { elbow: [1, 0.2, 0.3] })) },
  deadbug: {
    props: [], yaw: 58, pitch: 10, ...sides(1200, 300, 1100, 250),
    keys: ((k: Key): Key[] => { const one: Key = { ...k, arm: [6, 262, 6], other: { arm: [2, 182, 6], ...free(3, 99, 6, 10) } }; return [{ ...k, other: { arm: [2, 182, 6], ...free(3, 180, 90) } }, one, swapped(one)]; })(key({ ...lay, ...free(3, 180, 90) }, { arm: [2, 182, 6], elbow: [1, 0, 0], thumb: [-0.3, 1, 0.3], ...open })), // prettier-ignore
  },
  birddog: {
    props: [], yaw: 62, pitch: 8, ...sides(1100, 2000, 1000, 250),
    keys: ((k: Key): Key[] => { const one: Key = { ...k, arm: [5, 100, 4], palm: [-0.05, -1, 0.15], other: { arm: [2, 0, 3], palm: [0.12, -1, 0], ...free(1, -92, 4, 20) } }; return [{ ...k, other: { arm: k.arm, palm: k.palm, ...free(1, 0, 91, 60) } }, one, swapped(one)]; })(key({ hips: [2.6, 4.58], lean: 86.5, look: -14, ...free(1, 0, 91, 60) }, { arm: [2, 0, 3], flat: 1, palm: [0.12, -1, 0], thumb: IN, elbow: [0.5, 1, 0] })), // prettier-ignore
  },
  knee: { props: ['pullbar'], yaw: 58, pitch: 3, ...lift(1100, 350, 1600, 400), keys: [key({ ...hang(free(2, 14, 74, 14)), look: 0, lift: 10, hips: [0.25, 8.72] }, { grip: [2.6, -0.1, HIGH], elbow: [1, 0.1, -0.2], thumb: IN }), key({ ...hang(free(2, 128, 124, 10)), hips: [-0.75, 9.1], lean: -28, curl: 38, look: 12, lift: 10 }, { grip: [2.6, -0.1, HIGH], elbow: [1, 0.1, -0.2], thumb: IN })] },
  climber: {
    props: [], yaw: -60, pitch: 8, hard: -1, beat: [[1, 360, 50, 2], [0, 360, 50, 2]],
    keys: ((p: Pose, near: Foot): Key[] => { const k = floor({ ...p, look: -18, foot: near, knee: [0.05, -1, -0.5], other: { foot: toes, knee: [0, 0, -1] } }, 2.4); const mid = { x: 1.1, y: 7.4, z: 1.95, out: 0, heel: 66, bend: 0.4 }; return [k, swapped(k), { ...k, foot: mid, knee: [0, -0.6, -1], other: { foot: mid, knee: [0, -0.6, -1] } }]; })({ hips: [2.7, 4.3], lean: 83.5, foot: toes }, { x: 1.05, y: 4.5, z: 1.75, out: 0, heel: 74, bend: 0.7 }), // prettier-ignore
  },
  jack: {
    props: [], yaw: -18, pitch: 5, hard: -1, beat: [[1, 460, 80, 2], [0, 460, 80, 2]],
    keys: [key({ ...tall(0.55, 4), hips: [0.05, 8.7] }, { arm: [9, 2, 10], elbow: [0, 1, 0], thumb: FRONT, ...open }), key({ ...tall(2.7, 16), hips: [0.05, 8.35] }, { arm: [160, 2, 14], elbow: [0.3, 1, 0], thumb: FRONT, lift: 22, ...open }), key({ hips: [0.05, 9.35], lean: 0, look: 0, foot: { x: 1.75, y: 0.42, z: 1.75, out: 10, heel: 32, bend: 0.4 } }, { arm: [86, 2, 14], elbow: [0.1, 1, 0], thumb: FRONT, lift: 10, ...open })],
  },
  burpee: {
    props: [], yaw: -56, pitch: 6, hard: -1, beat: [[1, 660, 60, 6], [2, 420, 60], [3, 520, 60], [2, 480, 40], [1, 420, 60], [4, 620, 40, 7], [5, 330, 0], [0, 330, 260]],
    keys: [
      floor(tall(1.5, 8), 2.7, 0.05, { grip: [2.8, -0.35, 9.3], palm: [0.05, -0.15, -1] }),
      floor({ hips: [3, 4.25], lean: 84, look: -20, foot: tiptoe(1.5, -0.1, 34, 0, 8), knee: [0.3, -1, 0.1] }, 2.5),
      floor({ ...straight(15.6, toes), look: -24, back: -6 }, 2.5),
      floor({ ...straight(4.2, toes), look: -28, back: 6 }, 2.5, -2.35, { elbow: [0.75, 1, 0.35] }),
      floor({ hips: [-0.15, 10.9], lean: -3, look: -4, foot: { x: 1.3, y: 0.3, z: 2.9, out: 4, heel: 48, bend: 0 }, lift: 26 }, 2.3, 0, { grip: [2.3, -0.45, 20.7], palm: [0, -0.1, 1], elbow: [1, 0.4, 0] }),
      floor({ hips: [0.3, 8.6], lean: 5, look: 0, foot: tiptoe(1.4, -1, 20, 0, 6) }, 2.7, 0, { grip: [3.1, -4.2, 12.6], palm: [0.15, -1, 0.1], elbow: [0.8, 1, 0] }),
      floor({ hips: [1.85, 6.7], lean: 45, look: -14, foot: tiptoe(1.5, -0.6, 14, 0, 8) }, 2.65, 0, { grip: [2.65, -1.9, 5.4], palm: [0.08, -0.6, -1] }),
      floor({ hips: [1.1, 7.4], lean: 20, look: -8, foot: tiptoe(1.4, -0.6, 26, 0, 6), lift: 10 }, 2.5, 0, { grip: [2.6, -3.5, 11.2], palm: [0.05, -0.9, 0.6], elbow: [0.8, 1, 0] }),
    ],
  },
}; // prettier-ignore
export let MOTION: Record<string, Motion> = hers(HIS);
/** From now on the exercises are hers, or his. */
export function become(woman: boolean) {
  be(woman);
  MOTION = hers(HIS);
}
/** On top of something. */
function stand2(x: number, y: number, high: number): Foot {
  return { ...stand(x, 0, y), z: high + 0.85 };
}
export type { Motion, Prop };
