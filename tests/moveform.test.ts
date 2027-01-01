import { describe, expect, it } from 'vitest';
import { FACTS } from '../src/data/moves';
import { LIB } from '../src/data/workouts';
import { dist, pose, type Half, type Key, type V3 } from '../src/moves/bones';
import { MOTION } from '../src/moves/motions';
import { keyAt, repMs } from '../src/moves/play';
import { meshOf, putsOf } from '../src/moves/props';

// The owner on 28 December 2026: "build it with my 3D man". What he shows is copied by people who hold a weight, so every exercise has to keep
// the rules a trainer would look for, in numbers. Where a pose breaks a rule, the pose is wrong, not the rule. Decimetres and degrees.
const deg = (r: number) => (r * 180) / Math.PI;
const angle = (a: V3, b: V3, c: V3) => {
  const u = a.map((v, i) => v - b[i]),
    w = c.map((v, i) => v - b[i]);
  return deg(Math.acos(Math.max(-1, Math.min(1, u.reduce((s, v, i) => s + v * w[i], 0) / (Math.hypot(...u) * Math.hypot(...w))))));
};
interface Moment { ms: number; k: Key; l: Half['pts']; r: Half['pts'] }
const both = (k: Key) => ({ k, l: pose(k), r: pose(k.other ? { ...k, ...k.other } : k) });
/** A rep in steps of 50 ms. */
function film(name: string): Moment[] {
  const m = MOTION[name];
  return Array.from({ length: Math.ceil(repMs(m) / 50) }, (_, i) => {
    const { k, l, r } = both(keyAt(m, i * 50));
    return { ms: i * 50, k, l: l.pts, r: r.pts };
  });
}
const still = (name: string, i: number): Moment => {
  const { k, l, r } = both(MOTION[name].keys[i]);
  return { ms: -1, k, l: l.pts, r: r.pts };
};
/** Seen from his side, so that shoulders wider than the hips do not count as a bend. */
const line = (a: V3, b: V3, c: V3) => angle([0, a[1], a[2]], [0, b[1], b[2]], [0, c[1], c[2]]);
const elbow = (p: Half['pts']) => angle(p.shoulder, p.elbow, p.wrist);
const knee = (p: Half['pts']) => angle(p.hip, p.knee, p.ankle);
const names = Object.keys(FACTS);

describe('all 74', () => {
  it('have a movement each, and there is none without an exercise', () => {
    expect(Object.keys(LIB).filter((k) => !Object.hasOwn(MOTION, k))).toEqual([]);
    expect(Object.keys(MOTION).filter((k) => !Object.hasOwn(LIB, k))).toEqual([]);
    expect(names).toHaveLength(74);
  });
  it.each(names)('%s: no arm or leg is longer than it is, none folds shut, and nothing is under the floor', (k) => {
    const low = MOTION[k].roll ? -9 : -0.1;
    for (const { ms, k: key, l, r } of film(k))
      for (const [p, q] of [[l, key], [r, { ...key, ...key.other }]] as [Half['pts'], Key][]) {
        if (!q.arm) expect(dist(p.grip, q.grip), `hand at ${ms}`).toBeLessThan(0.1);
        if (!q.leg) expect(dist(p.ankle, [q.foot.x, q.foot.y, q.foot.z]), `foot at ${ms}`).toBeLessThan(0.1);
        expect(knee(p), `knee at ${ms}`).toBeGreaterThan(25);
        expect(elbow(p), `elbow at ${ms}`).toBeGreaterThan(25);
        for (const [n, at] of Object.entries(p)) expect(at[2], `${n} at ${ms}`).toBeGreaterThan(low);
        expect(p.hips[2], `hips at ${ms}`).toBeGreaterThan(MOTION[k].roll ? -9 : 0.8);
      }
  });
  it.each(names)('%s: what is around him can be drawn', (k) => {
    for (const t of [0, repMs(MOTION[k]) / 3]) {
      const key = keyAt(MOTION[k], t),
        { l, r } = both(key);
      for (const p of putsOf(MOTION[k], key, l, r)) {
        expect(meshOf(p.mesh).f.length, p.mesh).toBeGreaterThan(0);
        expect([...p.at, ...(p.turn ?? []), ...(p.size ?? [])].every(Number.isFinite), p.mesh).toBe(true);
      }
    }
  });
  it.each(names)('%s: moves without a jerk, and ends where it began', (k) => {
    const f = film(k),
      fast = FACTS[k].effort === 'fast' ? 3.2 : 1.1;
    f.forEach((a, i) => {
      const b = f[(i + 1) % f.length];
      for (const n of ['grip', 'elbow', 'knee', 'ankle', 'shoulder', 'head'] as const) {
        expect(dist(a.l[n], b.l[n]), `left ${n} at ${a.ms}`).toBeLessThan(fast);
        expect(dist(a.r[n], b.r[n]), `right ${n} at ${a.ms}`).toBeLessThan(fast);
      }
    });
  });
});

const STILL = ['bench', 'closegrip', 'dbbench', 'dbfloor', 'dbfly', 'incline', 'chestpress', 'pecdeck', 'cablefly', 'pushup', 'kneepushup', 'highpushup', 'row', 'dbrow', 'pulldown', 'cablerow', 'facepull', 'straightarm', 'bandrow', 'bandapart', 'ohp', 'barpress', 'pike', 'lateral', 'frontraise', 'revfly', 'curl', 'hammer', 'barcurl', 'pushdown', 'ohext', 'chairdip', 'squat', 'frontsquat', 'goblet', 'bwsquat', 'wallsit', 'hacksquat', 'sumo', 'deadlift', 'rdl', 'dbrdl', 'swing', 'bss', 'hipthrust', 'bridge', 'backext', 'plank', 'sideplank', 'crunch', 'cablecrunch']; // prettier-ignore
describe('what a trainer looks for', () => {
  it.each(STILL)('%s: his feet stay where they are', (k) => {
    const f = film(k);
    for (const { ms, l, r } of f) {
      expect(dist(l.ankle, f[0].l.ankle), `left at ${ms}`).toBeLessThan(0.1);
      expect(dist(r.ankle, f[0].r.ankle), `right at ${ms}`).toBeLessThan(0.1);
    }
  });
  it.each(['squat', 'frontsquat', 'goblet', 'bwsquat', 'baithak', 'hacksquat'])('%s: down until the thighs are level, knees not far past the toes', (k) => {
    const { l } = still(k, 1);
    expect(l.hip[2] - l.knee[2]).toBeLessThan(0.6);
    expect(l.toe[1] - l.knee[1]).toBeLessThan(1.2);
  });
  it.each(['squat', 'frontsquat'])('%s: the bar stays over the middle of the feet', (k) => {
    for (const { ms, l } of film(k)) expect(Math.abs(l.grip[1] - (l.ankle[1] + l.toe[1]) / 2), `at ${ms}`).toBeLessThan(1.3);
  });
  it.each(['rdl', 'dbrdl', 'deadlift', 'sumo', 'swing'])('%s: bends at the hips, back straight', (k) => {
    const lean = MOTION[k].keys.map((q) => q.lean);
    expect(Math.max(...lean) - Math.min(...lean)).toBeGreaterThan(40);
    expect(MOTION[k].keys.every((q) => !q.curl)).toBe(true);
    if (k !== 'swing') for (const { ms, l } of film(k)) expect(Math.abs(l.grip[1] - l.ankle[1]), `weight at ${ms}`).toBeLessThan(2);
  });
  it.each(['rdl', 'dbrdl', 'deadlift', 'sumo'])('%s: long arms, the weight hangs from them', (k) => {
    for (const { ms, l } of film(k)) expect(elbow(l), `at ${ms}`).toBeGreaterThan(145);
  });
  it.each(['rdl', 'dbrdl'])('%s: the knees only bend a little', (k) => {
    for (const { ms, l } of film(k)) expect(line(l.hip, l.knee, l.ankle), `at ${ms}`).toBeGreaterThan(150);
  });
  it.each(['bench', 'dbbench', 'incline'])('%s: at the bottom the elbows are about 45 degrees from the body, as its words say', (k) => {
    const { l } = still(k, 1);
    const out = l.elbow[0] - l.shoulder[0],
      down = Math.hypot(l.hips[1] - l.neck[1], l.hips[2] - l.neck[2]),
      along = ((l.elbow[1] - l.shoulder[1]) * (l.hips[1] - l.neck[1]) + (l.elbow[2] - l.shoulder[2]) * (l.hips[2] - l.neck[2])) / down;
    expect(deg(Math.atan2(out, along))).toBeGreaterThan(30);
    expect(deg(Math.atan2(out, along))).toBeLessThan(55);
  });
  it('has a chair in the picture where its words say that one is needed', () => {
    for (const k of names.filter((x) => FACTS[x].gear.includes('chair') && x !== 'stepup')) { // a step-up is as good on a box
      const { k: key, l, r } = both(MOTION[k].keys[0]);
      expect(putsOf(MOTION[k], key, l, r).map((p) => p.mesh), k).toContain('chair');
    }
  });
  it.each(['pushup', 'highpushup', 'plank'])('%s: one line from the shoulders to the heels', (k) => {
    for (const { ms, l } of film(k)) expect(line(l.shoulder, l.hip, l.ankle), `at ${ms}`).toBeGreaterThan(168);
  });
  it('kneepushup: one line from the shoulders to the knees, which stay on the floor', () => {
    for (const { ms, l } of film('kneepushup')) {
      expect(line(l.shoulder, l.hip, l.knee), `at ${ms}`).toBeGreaterThan(168);
      expect(Math.abs(l.knee[2] - 0.62), `at ${ms}`).toBeLessThan(0.12);
    }
  });
  it.each(['row', 'dbrow', 'revfly'])('%s: the back is still, and bent well over', (k) => {
    const lean = film(k).map((m) => m.k.lean);
    expect(Math.max(...lean) - Math.min(...lean)).toBeLessThan(6);
    expect(Math.min(...lean)).toBeGreaterThan(40);
  });
  it.each(['ohp', 'barpress'])('%s: ends with straight arms over the shoulders', (k) => {
    const { l } = still(k, 1);
    expect(Math.abs(l.grip[1] - l.shoulder[1])).toBeLessThan(0.8);
    expect(elbow(l)).toBeGreaterThan(155);
  });
  it.each(['revlunge', 'dblunge', 'bss'])('%s: the front shin stands, the back knee is near the floor', (k) => {
    const { l, r } = still(k, 1);
    expect(Math.abs(l.knee[1] - l.ankle[1])).toBeLessThan(1.4);
    expect(r.knee[2]).toBeLessThan(2);
    expect(r.knee[2]).toBeGreaterThan(0.6);
  });
  it.each(['bridge', 'onebridge', 'hipthrust'])('%s: ends in one line from the shoulders to the knees', (k) => {
    const { l } = still(k, 1);
    expect(line(l.shoulder, l.hip, l.knee)).toBeGreaterThan(160);
  });
  it.each(['bench', 'closegrip', 'dbbench', 'dbfloor', 'incline'])('%s: at the bottom the wrists are over the elbows, the weight over the chest', (k) => {
    const { l } = still(k, 1);
    expect(Math.hypot(l.wrist[0] - l.elbow[0], l.wrist[1] - l.elbow[1])).toBeLessThan(1.2);
    expect(Math.abs(l.grip[1] - l.chest[1])).toBeLessThan(1.6);
  });
  it.each(['curl', 'hammer', 'barcurl', 'pushdown'])('%s: the elbows stay at his sides', (k) => {
    const f = film(k);
    for (const { ms, l } of f) expect(dist(l.elbow, f[0].l.elbow), `at ${ms}`).toBeLessThan(0.45);
  });
  it.each(['pulldown', 'pullup', 'fullpullup', 'chinup'])('%s: from almost straight arms, elbows down', (k) => {
    expect(elbow(still(k, 0).l)).toBeGreaterThan(150);
    const { l } = still(k, 1);
    expect(l.elbow[2]).toBeLessThan(l.shoulder[2]);
  });
  it.each(['pullup', 'fullpullup', 'chinup'])('%s: until the chin is over the bar', (k) => {
    const { l } = still(k, 1);
    expect(l.neck[2]).toBeGreaterThan(l.grip[2] - 0.8);
  });
});
