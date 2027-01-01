import { describe, expect, it } from 'vitest';
import { LIB } from '../src/data/workouts';
import { add, dist, pose, rotate, sub, type Half, type Key, type V3 } from '../src/moves/bones';
import { MOTION } from '../src/moves/motions';
import { keyAt, repMs, setAt, setMs, type Motion } from '../src/moves/play';
import { HOOK } from '../src/moves/props';

// The owner on 29 December 2026: the words of the bench press said “Eyes under the bar”, and in the film his eyes were not under it. “I don’t know
// how many of such instruction and animation error exists in other workouts. Check them and fix them one by one carefully.” So what the steps say is
// measured here on the man himself. Each line has the words, the moment, and the number that makes them true. Decimetres and degrees; y is to his back.
const deg = (r: number) => (r * 180) / Math.PI;
/** Places on his skin, measured on the model as it stands at rest: the bone they hang on, and x y z. */
const MARK = {
  crown: [4, 0, -0.1, 17.55], forehead: [4, 0, -1.15, 16.8], eyes: [4, 0, -1.05, 16.3], ear: [4, 0.88, 0, 16.05], mouth: [4, 0, -1.25, 15.45], chin: [4, 0, -1.15, 15.1],
  nape: [4, 0, 0.8, 15.8], breast: [2, 0.9, -1.37, 12.9], blades: [2, 0.8, 1.6, 13], belly: [1, 0, -1.4, 10.4], bottom: [0, 0.7, 0.8, 8.9],
} as const; // prettier-ignore
type Mark = keyof typeof MARK;
const on = (h: Half, m: Mark): V3 => {
  const [b, ...p] = MARK[m],
    bone = h.bones[b];
  return add(rotate(bone.q, sub(p, bone.r)), bone.p);
};
/** One half of him at one moment. The side that works first is the left one; `r` is the other. */
class Man {
  readonly h: Half;
  readonly p: Half['pts'];
  constructor(readonly k: Key, readonly m: Motion) {
    this.h = pose(k);
    this.p = this.h.pts;
  } // prettier-ignore
  get r() { return new Man({ ...this.k, ...this.k.other, other: undefined }, this.m); }
  at(m: Mark) { return on(this.h, m); }
  /** Where a place would be if he stood at rest: how high on his chest, how far in front of it. */
  chest(q: V3 = this.p.grip): V3 {
    const { q: [x, y, z, w], p, r } = this.h.bones[2];
    return add(rotate([-x, -y, -z, w], sub(q, p)), r);
  } // prettier-ignore
  angle(a: V3, b: V3, c: V3) {
    const u = sub(a, b),
      w = sub(c, b);
    return deg(Math.acos((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w))));
  }
  get elbow() { return this.angle(this.p.shoulder, this.p.elbow, this.p.wrist); }
  get knee() { return this.angle(this.p.hip, this.p.knee, this.p.ankle); }
  /** Seen from his side, in degrees above the floor; from the first place to the second. */
  slope(a: V3, b: V3) { return deg(Math.atan2(b[2] - a[2], Math.abs(b[1] - a[1]))); }
  get back() { return this.slope(this.p.hips, this.p.neck); }
  /** Shoulder, hip and a third place seen from his side: 180 is one line. */
  straight(c: V3) { const f = ([, y, z]: V3): V3 => [0, y, z]; return this.angle(f(this.p.shoulder), f(this.p.hip), f(c)); }
  /** How far the upper arm stands off his body. */
  get off() {
    const d = sub(this.chest(this.p.elbow), this.chest(this.p.shoulder));
    return deg(Math.atan2(d[0], -d[2]));
  }
} // prettier-ignore
type Say = [words: string, when: 'hooks' | 'start' | 'end' | 'whole', number: (p: Man) => number, from: number, to: number];
const start = 'start' as const,
  end = 'end' as const,
  whole = 'whole' as const;
const gripY = (to: (p: Man) => V3) => (p: Man) => p.p.grip[1] - to(p)[1],
  gripZ = (to: (p: Man) => V3) => (p: Man) => p.p.grip[2] - to(p)[2],
  shoulder = (p: Man) => p.p.shoulder,
  apart = (p: Man) => p.p.grip[0] - p.p.shoulder[0],
  height = (p: Man) => p.chest()[2],
  elbow = (p: Man) => p.elbow,
  knee = (p: Man) => p.knee,
  heel = (p: Man) => p.k.foot.heel ?? 0,
  back = (p: Man) => p.back,
  thigh = (p: Man) => p.slope(p.p.knee, p.p.hip),
  between = (p: Man) => p.p.grip[0] * 2,
  low = (m: Mark) => (p: Man) => p.at(m)[2],
  toSide = (p: Man) => dist(p.p.elbow, [p.p.shoulder[0], p.p.elbow[1], p.p.elbow[2]]);
const SAYS: Record<string, Say[]> = {
  bench: [
    ['eyes straight under the bar', 'hooks', gripY((p) => p.at('eyes')), -0.3, 0.3], ['a little wider than your shoulders', whole, apart, 0.6, 1.8],
    ['bring it over your shoulders', start, gripY(shoulder), -0.4, 0.4], ['to your lower chest', end, height, 12, 12.9], ['about 45 degrees from your body', end, (p) => p.off, 35, 55],
  ],
  closegrip: [
    ['eyes straight under the bar', 'hooks', gripY((p) => p.at('eyes')), -0.3, 0.3], ['about as wide as your shoulders', whole, apart, -0.5, 0.5], ['bring it over your shoulders', start, gripY(shoulder), -0.4, 0.4],
    ['to your lower chest', end, height, 12, 12.9], ['elbows close to your body', end, (p) => p.off, 0, 34], ['until your arms are straight', start, elbow, 155, 181],
  ],
  row: [['to about 45 degrees', whole, back, 38, 52], ['to your belly button', end, height, 9.9, 10.9], ['elbows going back', end, (p) => p.chest(p.p.elbow)[1] - p.chest(p.p.shoulder)[1], 0.3, 4]],
  ohp: [['Bench upright', whole, back, 70, 95], ['at ear height', start, gripZ((p) => p.at('ear')), -0.6, 0.6], ['elbows slightly forward', start, (p) => p.p.shoulder[1] - p.p.elbow[1], 0.2, 2]],
  pulldown: [['lean back slightly', whole, back, 65, 86], ['to your upper chest', end, height, 13, 14.1], ['elbows going down to your sides', end, (p) => p.p.shoulder[2] - p.p.elbow[2], 1, 4], ['until your arms are straight', start, elbow, 155, 181]],
  lateral: [['Lean forward slightly', whole, (p) => p.k.lean, 6, 15], ['a little bent', whole, elbow, 150, 172], ['up to shoulder height', end, gripZ(shoulder), -0.5, 0.4]],
  pushdown: [['elbows at your sides', whole, toSide, 0, 1], ['spread the rope', end, between, 3.5, 6], ['at about 90 degrees', start, elbow, 80, 100]],
  curl: [['elbows at your sides', whole, toSide, 0, 1.1]],
  squat: [['on your upper back', whole, (p) => p.chest()[1], 0.9, 2], ['thighs are level with the floor', end, thigh, -15, 10]],
  rdl: [['Knees slightly bent', whole, knee, 145, 172], ['slides down your thighs', end, gripY((p) => [0, p.p.knee[1], 0]), -1.6, 1.2]],
  legpress: [['as wide as your shoulders', whole, (p) => p.p.ankle[0] - p.p.shoulder[0], -0.9, 0.7]],
  legcurl: [['until your legs are almost straight', start, knee, 165, 179], ['Pull your heels up', end, knee, 25, 90]],
  calf: [['heels drop as low as they go', start, heel, -30, -8], ['Rise as high as you can', end, heel, 35, 60]],
  plank: [['Elbows under your shoulders', whole, (p) => Math.abs(p.p.elbow[1] - p.p.shoulder[1]), 0, 0.4], ['straight line from head to heels', whole, (p) => p.straight(p.p.ankle), 168, 181]],
  incline: [['to your upper chest', end, height, 13, 14.2], ['about 45 degrees from your body', end, (p) => p.off, 30, 58], ['over your shoulders', start, gripY(shoulder), -0.5, 0.5]],
  pullup: [['with straight arms', start, elbow, 155, 181], ['until your chin is over the bar', end, gripZ((p) => p.at('chin')), -3, 0]],
  fullpullup: [['with straight arms', start, elbow, 155, 181], ['hands wider than your shoulders', whole, apart, 0.7, 3], ['until your chin is over the bar', end, gripZ((p) => p.at('chin')), -3, 0]],
  chinup: [['as wide as your shoulders', whole, apart, -0.5, 0.6], ['until your chin is over the bar', end, gripZ((p) => p.at('chin')), -3, 0], ['until your arms are straight', start, elbow, 155, 181]],
  cablerow: [['Sit tall', end, back, 80, 100], ['knees slightly bent', whole, knee, 120, 172], ['to your lower ribs', end, height, 10.9, 12], ['Reach forward', start, elbow, 145, 181]],
  bandrow: [['Sit tall', end, back, 80, 100], ['to your lower ribs', end, height, 10.9, 12.1], ['let your arms go forward', start, elbow, 145, 181]],
  facepull: [['at forehead height', start, gripZ((p) => p.at('forehead')), -0.6, 0.6], ['hands are beside your ears', end, (p) => Math.hypot(p.p.grip[1] - p.at('ear')[1], p.p.grip[2] - p.at('ear')[2]), 0, 0.7]],
  hammer: [['lift to your shoulders', end, gripZ(shoulder), -1, 0.4]],
  deadlift: [['over the middle of your feet', start, gripY((p) => [0, (p.p.ankle[1] + p.p.toe[1]) / 2, 0]), -0.6, 1], ['shins close to it', start, gripY((p) => p.p.knee), -0.5, 1.6], ['stand tall', end, back, 84, 96]],
  bss: [['a big step ahead', whole, (p) => p.r.p.ankle[1] - p.p.ankle[1], 4, 10], ['Drop the back knee straight down', end, (p) => p.r.p.knee[2], 0.4, 2]],
  hipthrust: [['until your body is flat', end, (p) => p.straight(p.p.knee), 160, 181], ['bar over your hips', whole, gripZ((p) => p.p.hips), 0.4, 2]],
  knee: [['with straight arms', start, elbow, 155, 181], ['shoulders pulled down', start, (p) => p.k.lift ?? 0, 0, 14], ['knees to your chest', end, (p) => dist(p.p.knee, p.at('breast')), 0, 4.2], ['curl your hips up', end, (p) => p.k.lean, -60, -20]],
  pushup: [['a little wider than your shoulders', whole, apart, 0.5, 1.8], ['in one straight line', whole, (p) => p.straight(p.p.ankle), 168, 181], ['a fist away from the floor', end, low('breast'), 0.5, 1.5]],
  kneepushup: [['a little wider than your shoulders', whole, apart, 0.5, 1.8], ['straight line from your knees to your head', whole, (p) => p.straight(p.p.knee), 165, 181], ['a fist away from the floor', end, low('breast'), 0.5, 1.5]],
  highpushup: [['line from your heels to your head', whole, (p) => p.straight(p.p.ankle), 168, 181], ['Lower your chest to the edge', end, (p) => p.at('breast')[2] - p.p.grip[2], -0.3, 0.6]],
  bwsquat: [['as wide as your shoulders', whole, (p) => p.p.ankle[0] - p.p.shoulder[0], -0.8, 0.8], ['as low as you can', end, thigh, -40, 10], ['stand tall', start, back, 80, 95]],
  revlunge: [['drop the back knee towards the floor', end, (p) => p.r.p.knee[2], 0.4, 2], ['front shin upright', end, (p) => Math.abs(p.p.knee[1] - p.p.ankle[1]), 0, 1.4]],
  dblunge: [['arms straight down', whole, elbow, 160, 181], ['big step back', end, (p) => p.r.p.ankle[1] - p.p.ankle[1], 5, 11], ['lower the back knee towards the floor', end, (p) => p.r.p.knee[2], 0.4, 2]],
  bridge: [['until your body is straight', end, (p) => p.straight(p.p.knee), 160, 181]],
  onebridge: [['the other leg straight', whole, (p) => p.r.knee, 165, 181], ['until your body is straight', end, (p) => p.straight(p.p.knee), 160, 181], ['your hips level', whole, (p) => Math.abs(p.p.hip[2] - p.r.p.hip[2]), 0, 0.1]],
  chairdip: [['at about 90 degrees', end, elbow, 80, 104], ['Press back up', start, elbow, 155, 181]],
  superman: [['arms reaching forward', whole, elbow, 160, 181], ['Lie face down', start, low('breast'), -0.2, 0.6], ['a little off the floor', end, (p) => Math.min(p.p.grip[2], p.p.toe[2]), 1.5, 6]],
  wallsit: [['Back flat against a wall', whole, back, 84, 96], ['at about 90 degrees', whole, knee, 80, 100]],
  goblet: [['against your chest', whole, (p) => -p.chest()[1], 1, 2.6], ['as wide as your shoulders', whole, (p) => p.p.ankle[0] - p.p.shoulder[0], -0.8, 0.8], ['as low as you can', end, thigh, -40, 10]],
  dbbench: [['over your shoulders', start, gripY(shoulder), -0.5, 0.5], ['to the sides of your chest', end, height, 12.3, 13.6], ['about 45 degrees from your body', end, (p) => p.off, 35, 55], ['until your arms are straight', start, elbow, 155, 181]],
  dbfloor: [['knees bent', whole, knee, 30, 110], ['over your shoulders', start, gripY(shoulder), -0.5, 0.5], ['backs of your arms touch the floor', end, (p) => p.p.elbow[2], 0.3, 0.6]],
  dbrow: [['under your shoulder', start, gripY(shoulder), -0.4, 0.4], ['Pull it to your hip', end, (p) => dist(p.p.grip, p.p.hip), 0, 2.2], ['elbow close to your body', end, toSide, 0, 1.2], ['until your arm is straight', start, elbow, 160, 181]],
  dbrdl: [['in front of your thighs', start, gripY((p) => p.p.hip), -3, -0.8], ['close to your legs', end, gripY((p) => p.p.knee), -1.6, 1.2]],
  dbfly: [['over your chest', start, gripY(shoulder), -0.8, 0.8], ['Bring them together', start, between, 1.2, 2], ['a little bent', whole, elbow, 140, 172], ['Open your arms wide', end, between, 12, 16]],
  frontraise: [['in front of your thighs', start, gripY((p) => p.p.hip), -3, -0.8], ['up to shoulder height', end, gripZ(shoulder), -0.4, 0.4], ['a little bent', whole, elbow, 150, 172]],
  revfly: [['chest almost faces the floor', whole, back, 10, 40], ['a little bent', whole, elbow, 145, 172], ['out to the sides', end, between, 12, 16]],
  ohext: [['over your head', end, gripZ((p) => p.at('crown')), 1.5, 4], ['behind your head', start, gripY((p) => p.at('nape')), 0.4, 3], ['bending only your elbows', start, (p) => dist(p.p.elbow, new Man(p.m.keys[1], p.m).p.elbow), 0, 0.35], ['Straighten your arms', end, elbow, 145, 181]],
  swing: [['between your thighs', start, gripY((p) => p.p.ankle), 0, 3], ['up to chest height', end, height, 12.4, 14]],
  frontsquat: [['front of your shoulders', whole, height, 13.5, 14.6], ['elbows high', whole, (p) => p.p.elbow[2] - p.p.shoulder[2], 1, 3]],
  barpress: [['at the top of your chest', start, height, 13.2, 14.2], ['just outside your shoulders', whole, apart, 0.4, 1.3], ['bar over the middle of your feet', end, gripY((p) => [0, (p.p.ankle[1] + p.p.toe[1]) / 2, 0]), -0.4, 1], ['move your head back', start, (p) => new Man(p.m.keys[2], p.m).at('chin')[2] - p.at('chin')[2], 0.1, 1]],
  barcurl: [['as wide as your shoulders', whole, apart, -0.2, 0.8], ['to your chest', end, height, 13, 14.2], ['elbows at your sides', whole, toSide, 0, 1.1], ['until your arms are straight', start, elbow, 155, 181]],
  sumo: [['Feet wide', whole, (p) => p.p.ankle[0], 2.5, 4], ['toes turned out', whole, (p) => p.k.foot.out ?? 0, 25, 50], ['between your knees', start, (p) => p.p.knee[0] - p.p.grip[0], 0.5, 4], ['stand tall', end, back, 84, 96]],
  chestpress: [['level with the middle of your chest', start, height, 12.2, 13.3], ['until your arms are almost straight', end, elbow, 145, 172]],
  pecdeck: [['level with your chest', whole, height, 12.3, 14], ['Bring your hands together', end, between, 0.5, 1.4], ['a little bent', whole, elbow, 145, 172]],
  cablefly: [['one foot in front', whole, (p) => Math.abs(p.p.ankle[1] - p.r.p.ankle[1]), 1, 6], ['in front of your chest', end, height, 12.3, 14], ['hands together', end, between, 0.5, 1.4], ['a little bent', whole, elbow, 145, 172]],
  legext: [['Straighten your legs', end, knee, 165, 181]],
  seatedcalf: [['heels drop as low as they go', start, heel, -30, -8], ['Rise as high as you can', end, heel, 25, 60]],
  hacksquat: [['thighs are level with the platform', end, (p) => deg(Math.atan2(p.p.hip[2] - p.p.knee[2], p.p.hip[1] - p.p.knee[1])) - deg(Math.atan2(p.p.ankle[2] - p.p.toe[2], p.p.ankle[1] - p.p.toe[1])), -20, 45]],
  abductor: [['knees apart as far as you can', end, (p) => p.p.knee[0], 2.8, 6]],
  straightarm: [['at eye height', start, gripZ((p) => p.at('eyes')), -0.6, 0.6], ['a little bent', whole, elbow, 140, 172], ['down to your thighs', end, gripZ((p) => p.p.hip), -2.2, 0]],
  cablecrunch: [['beside your head', whole, (p) => { const g = sub(p.p.grip, p.at('ear')); return Math.hypot(...g); }, 0, 1.1], ['chest towards your thighs', end, (p) => p.k.curl ?? 0, 40, 80], ['hips still', whole, (p) => dist(p.p.hips, new Man(p.m.keys[0], p.m).p.hips), 0, 0.4], ['until your back is straight', start, (p) => p.k.curl ?? 0, -5, 10]],
  backext: [['body is in one straight line', start, (p) => p.straight(p.p.ankle), 165, 181]],
  pike: [['hips are high', whole, (p) => p.p.hips[2] - p.p.shoulder[2], 3, 8], ['towards the floor', end, low('crown'), 0, 0.8], ['in front of your hands', end, (p) => p.p.grip[1] - p.at('crown')[1], 0.8, 3], ['Press back up', start, elbow, 145, 181]],
  deadbug: [['arms up', start, (p) => p.r.p.grip[2] - p.r.p.shoulder[2], 4, 6], ['knees over your hips', start, (p) => Math.abs(p.p.knee[1] - p.p.hip[1]), 0, 0.6]],
  crunch: [['feet flat', whole, heel, -1, 1], ['shoulder blades leave the floor', end, low('blades'), 0.5, 4], ['beside your head', whole, (p) => dist(p.p.grip, p.at('ear')), 0, 1.3]],
  legraise: [['hands under your bottom', whole, (p) => dist(p.p.grip, p.at('bottom')), 0, 1.2], ['legs straight', whole, knee, 165, 181], ['until they point up', end, (p) => p.slope(p.p.hip, p.p.ankle), 80, 91]],
  sideplank: [['one straight line', whole, (p) => p.straight(p.p.ankle), 170, 181]],
  birddog: [['hands under your shoulders', start, (p) => Math.abs(gripY(shoulder)(p)), 0, 0.5], ['knees under your hips', start, (p) => Math.abs(p.p.knee[1] - p.p.hip[1]), 0, 0.4], ['level with your body', end, (p) => Math.abs(p.p.grip[2] - p.p.shoulder[2]), 0, 0.9]],
  climber: [['hands under your shoulders', start, (p) => Math.abs(gripY(shoulder)(p)), 0, 0.6], ['one knee towards your chest', start, (p) => dist(p.p.knee, p.at('breast')), 0, 4.6]],
  jack: [['feet together', start, (p) => p.p.ankle[0] * 2, 0.8, 1.3], ['arms at your sides', start, (p) => p.p.shoulder[2] - p.p.grip[2], 5, 6.5], ['feet apart', end, (p) => p.p.ankle[0] * 2, 4, 7], ['arms over your head', end, gripZ((p) => p.at('crown')), 1, 4]],
  burpee: [['hands on the floor', end, (p) => p.p.grip[2], -0.1, 0.3]],
  dand: [['hips high', start, (p) => p.p.hips[2] - p.p.shoulder[2], 2.5, 8], ['arms and legs straight', start, (p) => Math.min(p.elbow, p.knee), 155, 181], ['close to the floor', end, low('breast'), 0.05, 1.2], ['Straighten your arms with your chest up', start, (p) => new Man(p.m.keys[2], p.m).elbow, 155, 181]],
  baithak: [['arms in front of you', start, gripZ(shoulder), -0.6, 0.6], ['all the way down', end, knee, 25, 60], ['heels lifting', end, heel, 10, 60], ['swing your arms back', end, gripY(shoulder), 0.5, 5]],
  bandapart: [['at shoulder height', start, gripZ(shoulder), -0.8, 0.5], ['arms straight', whole, elbow, 160, 181], ['until the band touches your chest', end, (p) => p.p.grip[1] - p.at('breast')[1], -0.5, 0.8]],
  stepup: [['whole foot on a steady chair', whole, heel, -1, 1], ['Lean forward a little', start, back, 60, 85]],
}; // prettier-ignore
/** The words of an exercise in one number. When a text here changes, look at the film with the new words, measure them above, and write the new number. */
const mark = (k: string) => LIB[k].c.join('|').split('').reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 46656, 7).toString(36); // prettier-ignore

describe('what the steps say is what he does', () => {
  it('there is no exercise without a step that is measured', () => {
    expect(Object.keys(LIB).filter((k) => !SAYS[k])).toEqual([]);
  });
  it('no step has changed without a look at the film', () => {
    expect(Object.keys(LIB).map((k) => `${k} ${mark(k)}`).join(', ')).toMatchInlineSnapshot(`"bench n4d, row bhs, ohp ji9, pulldown 1ab, lateral miy, pushdown js5, curl ryr, squat ucj, rdl jqv, legpress eca, legcurl 582, calf cfk, plank 5fy, incline cu7, pullup znd, cablerow dr8, facepull p7p, hammer 5u4, deadlift r2h, bss g3u, hipthrust 7s4, knee 2u7, pushup gpt, bwsquat df9, revlunge 9rb, bridge ua4, chairdip 5b0, superman 97m, wallsit knt, goblet bvd, dbbench dvr, dbfloor kvd, dbrow q58, dbrdl 16m, dblunge 3bv, dbfly lc5, frontraise x98, revfly hnd, ohext n4g, stepup ptv, swing 3es, frontsquat tga, barpress 7w, closegrip fwt, barcurl xry, sumo gn4, chestpress t84, pecdeck zc7, cablefly n1d, legext 4om, seatedcalf kgm, hacksquat 711, abductor 9qv, straightarm i01, cablecrunch zlk, backext np0, kneepushup md, highpushup no7, pike 3yb, chinup aab, fullpullup k9y, deadbug s4j, crunch 8nd, legraise bmf, sideplank tiq, birddog 2ta, climber 1b5, jack gpt, onebridge b7d, burpee 54g, dand c5v, baithak ed2, bandrow h34, bandapart 8qn"`);
  }); // prettier-ignore
  it.each(Object.entries(SAYS).flatMap(([k, all]) => all.map((s) => [`${LIB[k].n}: “${s[0]}”`, k, s] as const)))('%s', (_, k, [words, when, number, from, to]) => {
    expect(LIB[k].c.some((c) => c.includes(words)), 'these words are not in its steps any more').toBe(true);
    const m = MOTION[k],
      keys = when === 'hooks' ? [m.take!.from] : when === 'whole' ? Array.from({ length: Math.ceil(repMs(m) / 100) }, (_, i) => keyAt(m, i * 100)) : [k === 'swing' || k === 'burpee' ? m.keys[when === 'end' ? 1 : 0] : keyAt(m, when === 'start' ? 0 : m.beat[0][1])];
    for (const q of keys) {
      const n = number(new Man(q, m));
      expect(n).toBeGreaterThanOrEqual(from);
      expect(n).toBeLessThanOrEqual(to);
    }
  });
  it('waits as long as the words say', () => {
    for (const k of Object.keys(LIB)) {
      const say = LIB[k].c.join(' ').match(/(\d) seconds?(?! to lower)/),
        wait = Math.max(...MOTION[k].beat.map((b) => b[2]));
      if (say && !/2 to 3 seconds/.test(say.input!)) expect(wait, k).toBeGreaterThanOrEqual(+say[1] * 1000);
    }
    expect(MOTION.calf.beat.map((b) => b[2])).toEqual([1000, 1000]); // a pause at the bottom, and “pause again”
    expect(MOTION.curl.beat[1][1]).toBeGreaterThanOrEqual(2000);
    expect(MOTION.curl.beat[1][1]).toBeLessThanOrEqual(3000);
  });
  it('his hands stay where they hold a bar', () => {
    for (const [k, m] of Object.entries(MOTION)) {
      if (!m.props.some((p) => p === 'bar' || p === 'pullbar') && k !== 'pulldown' && k !== 'straightarm') continue;
      const x = Array.from({ length: Math.ceil(setMs(m, 1) / 50) }, (_, i) => pose(setAt(m, i * 50, 1)).pts.grip[0]);
      expect(Math.max(...x) - Math.min(...x), k).toBeLessThan(0.15);
    }
  });
  it('no part of him is under the floor: his skin, not only his bones', () => {
    for (const [k, m] of Object.entries(MOTION))
      if (!m.roll)
        for (let t = 0; t < repMs(m); t += 100) {
          const p = new Man(keyAt(m, t), m);
          for (const s of Object.keys(MARK) as Mark[]) expect(p.at(s)[2], `${k}: ${s} at ${t}`).toBeGreaterThan(-0.3);
        }
  });
});

describe('the bar is lifted off its hooks before the first rep, and put back after the last', () => {
  it.each(['bench', 'closegrip'])('%s', (k) => {
    const m = MOTION[k],
      all = setMs(m, 3),
      grip = (ms: number) => pose(setAt(m, ms, 3)).pts.grip,
      off = m.take!.ms + m.take!.wait;
    expect(all).toBe(repMs(m) * 3 + 2 * off);
    for (const ms of [0, all]) {
      expect(Math.abs(grip(ms)[1] - HOOK.y)).toBeLessThan(0.05);
      expect(Math.abs(grip(ms)[2] - HOOK.z)).toBeLessThan(0.05);
    }
    expect(Math.max(...Array.from({ length: 27 }, (_, i) => grip(i * 50)[2]))).toBeGreaterThan(HOOK.z + 0.8); // up first, so that it does not go through the hooks
    expect(dist(grip(off), pose(m.keys[0]).pts.grip)).toBeLessThan(0.02);
    expect(dist(grip(all - off), pose(m.keys[0]).pts.grip)).toBeLessThan(0.02);
  });
  it('the others begin and end in their first pose', () => {
    for (const [k, m] of Object.entries(MOTION)) if (!m.take) expect([k, setMs(m, 3), setAt(m, 0, 3).hips]).toEqual([k, repMs(m) * 3, m.keys[0].hips]);
  });
});
