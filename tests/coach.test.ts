import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { S, setState } from '../src/app';
import { coach } from '../src/coach';
import { LIB } from '../src/data/workouts';
import { musclePic } from '../src/musclepics';
import { be } from '../src/moves/bones';
import * as motions from '../src/moves/motions';
import { pairOf, picOf } from '../src/moves/pics';
import { GROUPS } from '../src/muscles';
import { calcTargets } from '../src/nutrients';
import { cleanPrefs, defaultState, migrate } from '../src/state';

// Who chose Female sees the woman do every exercise, who chose Male the man, and nobody a mix (owner, 29 December 2026).
const set = (sex: 'f' | 'm') => {
  const s = defaultState();
  s.profile = { sex, age: 30, heightCm: 170, startKg: 70, goalKg: 60, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
};
beforeEach(() => set('f'));

describe('the coach', () => {
  it('follows what was chosen when starting, until somebody chooses another one', () => {
    expect(coach()).toBe('f');
    set('m');
    expect(coach()).toBe('m');
    S.prefs.coach = 'f';
    expect(coach()).toBe('f');
    S.profile = null;
    delete S.prefs.coach;
    expect(coach()).toBe('m');
  });
  it('never touches the calories', () => {
    const before = calcTargets(S.profile!, true);
    S.prefs.coach = 'm';
    expect(calcTargets(S.profile!, true)).toEqual(before);
  });
  it('is kept, and an old save or a wrong word follows the profile', () => {
    expect(cleanPrefs({ ...S.prefs, coach: 'm' }).coach).toBe('m');
    expect(cleanPrefs({ ...S.prefs, coach: 'x' as never }).coach).toBeUndefined();
    expect(migrate({ ...defaultState(), prefs: { plan: true, gymDays: [0], haptics: true, currency: 'INR' } }).prefs.coach).toBeUndefined();
  });
});

describe('every picture is there for both', () => {
  it('of an exercise, its two poses and a muscle, and never the same one', () => {
    for (const k of Object.keys(LIB)) for (const of of [picOf, pairOf]) {
      expect(of(k, 'f'), k).toMatch(/hers\//);
      expect(of(k, 'm'), k).not.toMatch(/hers\/|^$/);
    } // prettier-ignore
    for (const g of GROUPS) {
      expect(musclePic(g, 'f'), g).toContain('muscles/f/');
      expect(musclePic(g, 'm'), g).not.toMatch(/muscles\/f\/|undefined/);
      expect(statSync(`src/objects/muscles/f/${g.toLowerCase()}.webp`).size, g).toBeLessThan(16_000);
    }
    expect(statSync('src/objects/bodymap-f.webp').size).toBeLessThan(60_000);
  });
  it('and she moves as herself: narrower where he is wider', () => {
    const his = motions.MOTION.bench.keys[0].grip[0];
    motions.become(true);
    expect(motions.MOTION.bench.keys[0].grip[0]).toBeLessThan(his);
    motions.become(false);
    be(false);
    expect(motions.MOTION.bench.keys[0].grip[0]).toBe(his);
  });
  it('loads only the body of the coach in use', () => {
    expect(readFileSync('src/moves/man.ts', 'utf8')).toContain('await (her ? readHer() : readMan())');
    expect(readFileSync('src/body3d.ts', 'utf8')).toMatch(/who === 'f' \? 'her-body' : 'body-light'/);
  });
});
