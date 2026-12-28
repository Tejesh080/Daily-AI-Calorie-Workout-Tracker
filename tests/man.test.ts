import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIZE, readBody, readSkin } from '../src/body.worker';
import { BONES, REST, dist, duals, pose, type Half, type V3 } from '../src/moves/bones';
import { MOTION } from '../src/moves/motions';
import { keyAt, repMs, type Motion } from '../src/moves/play';
import { meshOf, putsOf } from '../src/moves/props';

// The owner on 28 December 2026, of a flat figure that moved: "it doesn't feel proper and Rich 3D animation just feels something odd", and then:
// "yes, build it with my 3D man, start with bench and pull-up". Distances here are in decimetres.
const read = (n: string) => new Uint8Array(readFileSync(`src/objects/${n}.bin`));
const angle = (a: V3, b: V3, c: V3) => {
  const u = a.map((v, i) => v - b[i]),
    w = c.map((v, i) => v - b[i]);
  return (Math.acos(u.reduce((s, v, i) => s + v * w[i], 0) / (Math.hypot(...u) * Math.hypot(...w))) * 180) / Math.PI;
};
const at = (m: Motion, ms: number) => pose(keyAt(m, ms));
const every = (m: Motion, fn: (h: Half, ms: number) => void) => {
  for (let t = 0; t < repMs(m); t += 50) fn(at(m, t), t);
};
/** The moment he arrives in a pose. */
const when = (m: Motion, key: number) => {
  let t = 0;
  for (const [k, ms, wait] of m.beat) {
    t += ms;
    if (k === key) return t;
    t += wait;
  }
  return 0;
};

describe('his skin and bones', () => {
  const base = readBody(read('body-light')),
    skin = readSkin(read('man-bones'), base),
    n = skin.points.byteLength / SIZE,
    w = new Uint8Array(skin.bones);
  it('adds skin where arm and back were grown together, and leaves the rest of the body as it is', () => {
    expect(n).toBeGreaterThan(base.points.byteLength / SIZE);
    expect(new Uint8Array(skin.points, 0, base.points.byteLength)).toEqual(new Uint8Array(base.points));
    let top = 0;
    for (const i of new Uint32Array(skin.faces)) top = Math.max(top, i);
    expect(top).toBe(n - 1);
  });
  it('gives every point its bones, and what they pull adds up to one', () => {
    expect(w.length).toBe(n * 8);
    let wrong = 0;
    for (let i = 0; i < w.length; i += 8) if (w[i + 4] + w[i + 5] + w[i + 6] + w[i + 7] !== 255 || Math.max(w[i], w[i + 1], w[i + 2], w[i + 3]) >= BONES) wrong++;
    expect(wrong).toBe(0);
  });
  it('is small', () => expect(statSync('src/objects/man-bones.bin').size).toBeLessThan(500_000));
  it('stands as the model stands when nothing bends him', () => {
    const h = pose({ hips: [REST.hips[1], REST.hips[2]], lean: 0, foot: { x: REST.ankle[0], y: REST.ankle[1], z: REST.ankle[2] }, grip: [3.6, -0.5, 8], thumb: [0, -1, 0], elbow: [0.2, 1, 0] });
    for (const [a, b] of [['shoulder', 'sh'], ['hip', 'hip'], ['knee', 'knee'], ['ankle', 'ankle']] as const) expect(dist(h.pts[a], REST[b]), a).toBeLessThan(0.35); // prettier-ignore
    const d = duals(h.bones, new Float32Array(BONES * 8));
    for (let i = 0; i < BONES; i++) expect(Math.hypot(d[i * 8], d[i * 8 + 1], d[i * 8 + 2], d[i * 8 + 3])).toBeCloseTo(1, 4);
  });
});

describe('every movement there is', () => {
  it.each(Object.keys(MOTION))('%s: no arm or leg is asked to be longer than it is, nothing folds up or sinks into the floor', (k) => {
    const m = MOTION[k];
    every(m, (_, ms) => {
      const key = keyAt(m, ms);
      for (const q of [key, { ...key, ...key.other }]) {
        const p = pose(q).pts;
        if (!q.arm) expect(dist(p.grip, q.grip), `hand at ${ms}`).toBeLessThan(0.12);
        if (!q.leg) expect(dist(p.ankle, [q.foot.x, q.foot.y, q.foot.z]), `foot at ${ms}`).toBeLessThan(0.1);
        expect(angle(p.hip, p.knee, p.ankle), `knee at ${ms}`).toBeGreaterThan(25);
        expect(angle(p.shoulder, p.elbow, p.wrist), `elbow at ${ms}`).toBeGreaterThan(25);
        for (const j of [p.knee, p.ankle, p.toe, p.elbow, p.wrist, p.hip]) expect(j[2], `floor at ${ms}`).toBeGreaterThan(-0.05);
      }
    });
  });
  it.each(Object.keys(MOTION))('%s: what stands around him is there, and is a number', (k) => {
    const m = MOTION[k];
    for (const t of [0, repMs(m) / 3]) {
      const key = keyAt(m, t),
        l = pose(key);
      for (const p of putsOf(m, key, l, l)) {
        expect(meshOf(p.mesh).f.length, p.mesh).toBeGreaterThan(0);
        expect([...p.at, ...(p.turn ?? []), ...(p.size ?? [])].every(Number.isFinite), p.mesh).toBe(true);
      }
    }
  });
});

describe('Barbell bench press', () => {
  const m = MOTION.bench,
    up = at(m, 0).pts,
    low = at(m, when(m, 1)).pts;
  it('starts over the shoulders with straight arms, and comes down to the lower chest', () => {
    expect(Math.abs(up.grip[1] - up.shoulder[1])).toBeLessThan(0.7);
    expect(angle(up.shoulder, up.elbow, up.wrist)).toBeGreaterThan(155);
    expect(low.grip[1]).toBeLessThan(low.shoulder[1] - 0.8); // towards his feet
    expect(low.grip[1]).toBeGreaterThan(low.shoulder[1] - 2.6);
    expect(up.grip[2] - low.grip[2]).toBeGreaterThan(2.8);
  });
  it('keeps the wrists over the elbows and the elbows out of a right angle to the body', () => {
    expect(Math.abs(low.wrist[1] - low.elbow[1])).toBeLessThan(0.9);
    expect(Math.abs(low.wrist[0] - low.elbow[0])).toBeLessThan(0.9);
    const out = angle(low.hip, low.shoulder, low.elbow);
    expect(out).toBeGreaterThan(35);
    expect(out).toBeLessThan(80);
  });
  it('keeps feet, hips and shoulders where they are, the shoulders as high as the hips', () =>
    every(m, (h) => {
      expect(dist(h.pts.ankle, up.ankle)).toBeLessThan(0.01);
      expect(dist(h.pts.hips, up.hips)).toBeLessThan(0.05);
      expect(Math.abs(h.pts.chest[2] - h.pts.hips[2])).toBeLessThan(0.7);
    }));
});

describe('Pull-up', () => {
  const m = MOTION.fullpullup,
    low = at(m, 0).pts,
    top = at(m, when(m, 1)).pts;
  it('hangs with straight arms, and ends with the chin over the bar', () => {
    expect(angle(low.shoulder, low.elbow, low.wrist)).toBeGreaterThan(160);
    expect(top.head[2] - 1.35).toBeGreaterThan(top.grip[2]); // the chin is 13 cm under the middle of the head
    expect(top.elbow[2]).toBeLessThan(top.shoulder[2] - 1);
  });
  it('holds the bar with still hands, and his feet are off the floor', () =>
    every(m, (h) => {
      expect(dist(h.pts.grip, low.grip)).toBeLessThan(0.12);
      expect(Math.min(h.pts.toe[2], h.pts.ankle[2], h.pts.knee[2])).toBeGreaterThan(1);
    }));
});
