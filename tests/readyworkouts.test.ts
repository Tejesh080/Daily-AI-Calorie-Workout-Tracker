import { beforeEach, describe, expect, it } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { S, setState } from '../src/app';
import { IDEAS } from '../src/data/ideas';
import { LIB, PLANS, planProgramme, type PlanId } from '../src/data/workouts';
import { KIND_IDS, coverUrl, inKind, keep, keptAs, kindOf, kindPic, letGo, mine, minutesOf, movesIn, myWorkouts, repFilm, workoutById } from '../src/kinds';
import { programme } from '../src/logic';
import { canLoad, planName, showsKg } from '../src/session';
import { logLine, readLine } from '../src/setline';
import { MAX_MINE, cleanPrefs, defaultState } from '../src/state';
import { applyRecord, toRecords } from '../src/sync/records';

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'f', age: 30, heightCm: 170, startKg: 70, goalKg: 60, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('the ready workouts', () => {
  it('are 28, each with exercises the app shows, and enough in every kind', () => {
    expect(IDEAS).toHaveLength(28);
    expect(new Set(IDEAS.map((w) => w.id)).size).toBe(28);
    for (const w of IDEAS) {
      for (const [k] of w.x) expect(LIB[k], `${w.id} ${k}`).toBeDefined();
      expect(new Set(w.x.map((r) => r[0])).size, w.id).toBe(w.x.length);
      expect(minutesOf(w), w.id).toBeGreaterThanOrEqual(10);
      expect(minutesOf(w), w.id).toBeLessThanOrEqual(45);
    }
    for (const k of KIND_IDS) expect(inKind(k).length, k).toBeGreaterThanOrEqual(4);
    for (const k of KIND_IDS) expect(movesIn(k).length, k).toBeGreaterThanOrEqual(4);
    expect(inKind('upper', { max: 15 }).map((w) => w.id)).toEqual(['press15']);
    expect(inKind('lower', { at: 'gym' }).every((w) => w.at === 'gym')).toBe(true);
  });
  it('have a picture with the woman and one with the man, small enough to be in the app', () => {
    const plans = (Object.keys(PLANS) as PlanId[]).flatMap((id) => Object.values(planProgramme(id).s));
    for (const who of ['f', 'm'] as const) {
      for (const w of IDEAS) expect(coverUrl(`w-${w.pic}`, who), w.id).not.toBe('');
      for (const k of KIND_IDS) for (const n of [`t-${k}`, `w-${kindPic(k)}`]) expect(coverUrl(n, who), n).not.toBe('');
      for (const n of ['w-walk', 'w-squatfilm']) expect(coverUrl(n, who), n).not.toBe('');
      expect(repFilm('squat', who)).toContain('squat.mp4');
      for (const f of readdirSync(`src/covers/${who}`)) expect(statSync(`src/covers/${who}/${f}`).size, f).toBeLessThan(f.endsWith('.mp4') ? 160_000 : 40_000);
      expect(plans.map((p) => kindOf(p.x)).every((k) => KIND_IDS.includes(k))).toBe(true);
    }
    expect(readdirSync('src/covers/f')).toEqual(readdirSync('src/covers/m'));
    for (const w of myWorkouts()) expect(coverUrl(`w-${w.pic}`), w.n).not.toBe('');
  });
});

describe('my workouts', () => {
  it('are the plan, with what each is for as its name, and what was saved before it', () => {
    expect(myWorkouts().map((w) => w.n)).toEqual(['Chest and back, heavier', 'Squats and legs', 'Chest and back, lighter', 'Deadlifts and legs']);
    expect(planName('My own legs', 'Squats and legs')).toBe('My own legs');
    const legs = workoutById('legs40')!;
    expect(keep(legs.n, legs.x, '', legs.id)).not.toBeNull();
    expect(myWorkouts()[0]).toMatchObject({ n: 'Squats and leg machines', from: 'mine', pic: 'legpress' });
    expect(keptAs('legs40')).toBeDefined();
    expect(programme().order).toHaveLength(4); // the plan goes on as it was
  });
  it('can be changed and taken out, and stay the same for the ready one', () => {
    const m = keep('Sunday arms', [['curl', 3, '8-12', 90]])!;
    keep('Arms', [['curl', 4, '8-12', 90]], m.id);
    expect(mine()).toEqual([{ id: m.id, n: 'Arms', x: [['curl', 4, '8-12', 90]] }]);
    expect(keep('', [['curl', 4, '8-12', 90]])).toBeNull();
    expect(keep('Empty', [])).toBeNull();
    letGo(m.id);
    expect(S.prefs.mine).toBeUndefined();
  });
  it('are cleaned on the way in, and go to the account', () => {
    const p = S.prefs;
    expect(cleanPrefs({ ...p, mine: [{ id: 'my1', n: 'A', x: [['curl', 3, '8-12', 90]] }, { id: 'bad id', n: 'B', x: [] }, 7] as never }).mine).toEqual([{ id: 'my1', n: 'A', x: [['curl', 3, '8-12', 90]] }]);
    expect(cleanPrefs({ ...p, mine: 'x' as never }).mine).toBeUndefined();
    expect(cleanPrefs({ ...p, mine: Array.from({ length: 99 }, (_, i) => ({ id: `my${i}`, n: 'x', x: [['curl', 3, '8-12', 90]] })) as never }).mine).toHaveLength(2 * MAX_MINE);
    keep('Sunday arms', [['curl', 3, '8-12', 90]]);
    const r = toRecords(S).get('profile/prefs')!,
      other = defaultState(); // another phone of the same person
    applyRecord(other, 'profile', 'prefs', r.data as never);
    expect(other.prefs.mine).toEqual(S.prefs.mine);
  });
});

describe('a line that says what was done', () => {
  const says = (q: string) => { const l = readLine(q); return l && [l.k, l.kg, l.reps]; }; // prettier-ignore
  it('is read as people type it', () => {
    expect(says('bench 40 3x8')).toEqual(['bench', 40, [8, 8, 8]]);
    expect(says('Bench press 42.5 kg 3 sets of 8')).toEqual(['bench', 42.5, [8, 8, 8]]);
    expect(says('squat 60 8 8 6')).toEqual(['squat', 60, [8, 8, 6]]);
    expect(says('3x10 squats 50kg')).toEqual(['squat', 50, [10, 10, 10]]);
    expect(says('pushups 15 12 10')).toEqual(['pushup', '', [15, 12, 10]]);
    expect(says('push-up 3x15')).toEqual(['pushup', '', [15, 15, 15]]);
    expect(says('bench 60x8')).toEqual(['bench', 60, [8]]);
    expect(says('bench 135 lbs 3x8')).toEqual(['bench', 61, [8, 8, 8]]);
    expect(says('plank 45 s')).toEqual(['plank', '', [45]]);
  });
  it('only finds, where it is not finished or could mean two things', () => {
    for (const q of ['bench', 'bench 40', '', '40 3x8', 'bench 40 3x8 then squat 60 5x5', 'xyzzy 40 3x8', 'bench 40 0x8', 'bench 5000 3x8']) expect(says(q), q).toBeNull();
  });
  it('is logged for the day, together with the ones before, and can be taken back', () => {
    const one = logLine(readLine('bench 40 3x8')!, '2026-12-29');
    const typedDay = () => S.lifts[one.s.id];
    expect(one.s.id).toMatch(/^2026-12-29-line-/);
    expect(typedDay()).toMatchObject({ done: 1, name: 'Barbell bench press', ex: { bench: [{ kg: 40, r: 8, ok: 1 }, { kg: 40, r: 8, ok: 1 }, { kg: 40, r: 8, ok: 1 }] } });
    const two = logLine(readLine('squat 60 8')!, '2026-12-29');
    expect(Object.keys(S.lifts)).toHaveLength(1);
    expect(Object.keys(typedDay().ex)).toEqual(['bench', 'squat']);
    two.undo();
    expect(Object.keys(typedDay().ex)).toEqual(['bench']);
    one.undo();
    expect(S.lifts).toEqual({});
  });
});

// The owner, 29 December 2026: “I also don't get it home exercises like this have kg tracking when these workouts don't need any weights”.
describe('the box for the kilos', () => {
  it('stands only where something is weighed, or was', () => {
    for (const k of ['pushup', 'plank', 'jack', 'bwsquat', 'bandrow', 'burpee']) expect(showsKg(k), k).toBe(false);
    for (const k of ['bench', 'curl', 'legpress', 'swing']) expect(showsKg(k), k).toBe(true);
    expect(showsKg('pushup', [{ kg: 10, r: 8, ok: 1 }])).toBe(true);
    expect([canLoad('pushup'), canLoad('jack')]).toEqual([true, false]);
    expect(showsKg('u:Cable fly')).toBe(true);
  });
});
