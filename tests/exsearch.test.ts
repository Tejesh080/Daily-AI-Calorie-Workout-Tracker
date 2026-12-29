import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { setState } = await import('../src/app');
const { defaultState } = await import('../src/state');
const { LIB } = await import('../src/data/workouts');
const { findMoves, howManyMoves, lastTimes, oneSlip, ownMoves, perMuscle } = await import('../src/exsearch');
const { ALIAS, COMMON, SPORTS, commonExercise, knownExercise, musclesOf, plain, sportOf } = await import('../src/data/names');
const { exOf } = await import('../src/session');
const { muscleGroups, GROUPS } = await import('../src/muscles');
const { typedExercise } = await import('../src/exercises');
import type { Session } from '../src/state';

// The owner, 29 December 2026: "why does it feel so hard to find a workout search for a workout and then log it properly".
const none = { q: '', g: '', gear: '' } as const;
const find = (q: string) => findMoves({ ...none, q });
const did = (id: string, date: string, ks: string[]): Session => ({ id, day: 'own', date, plan: ks.map((k) => [k, 1, '8-12', 90]), ex: Object.fromEntries(ks.map((k) => [k, [{ kg: 20, r: 8, ok: 1 }]])), t0: 1, done: 1 });
const hasLib = (k: string) => Object.hasOwn(LIB, k);
beforeEach(() => setState(defaultState()));

describe('the exercise search', () => {
  it('finds each exercise first by its own name', () => {
    for (const [k, e] of Object.entries(LIB)) expect(find(e.n)[0], e.n).toBe(k);
  });
  it('finds the names people use, joined, apart, short or with a slip', () => {
    for (const [q, k] of [['pushup', 'pushup'], ['push up', 'pushup'], ['bench', 'bench'], ['benchpress', 'bench'], ['rdl', 'rdl'], ['military press', 'barpress'], ['dedlift', 'deadlift'], ['sqaut', 'squat'], ['lat pull down', 'pulldown'], ['bethak', 'baithak'], ['pec deck', 'pecdeck'], ['side lateral', 'lateral']] as const)
      expect(find(q).slice(0, 3), q).toContain(k);
  });
  it('finds by muscle and by what is there to train with, in the words people have for them', () => {
    for (const q of ['chest', 'chest workout', 'chest exercises']) expect(find(q)[0], q).toBe('bench');
    expect(find('abs')).toContain('plank');
    expect(find('glutes').length).toBeGreaterThan(3);
    expect(find('leg').length).toBeGreaterThan(10);
    expect(find('dumbbell chest')).toContain('dbbench');
    expect(find('dumbbell chest')).not.toContain('squat');
    expect(find('kettlebell')).toContain('swing');
  });
  it('says so when there is nothing, and shows everything when nothing was typed', () => {
    expect(find('zzzz')).toEqual([]);
    expect(howManyMoves()).toBe(Object.keys(LIB).length + COMMON.length);
    expect(find('')).toHaveLength(howManyMoves());
    expect(find('  ')).toHaveLength(howManyMoves());
  });
  it('keeps to the muscle and the equipment that were chosen', () => {
    const chest = findMoves({ ...none, g: 'Chest' });
    expect(chest).toContain('bench');
    expect(chest).not.toContain('row');
    expect(findMoves({ q: '', g: 'Chest', gear: 'none' })).toContain('pushup');
    expect(findMoves({ q: '', g: 'Chest', gear: 'none' })).not.toContain('bench');
    for (const x of perMuscle()) expect(x.n, x.g).toBe(findMoves({ ...none, g: x.g }).length);
    expect(perMuscle().every((x) => x.n > 0)).toBe(true);
  });
  it('knows the exercises of their own, and puts what was done last before the rest', async () => {
    const { S } = await import('../src/app');
    S.lifts = { a: did('a', '2026-12-01', ['u:Shrugs', 'incline']), b: did('b', '2026-12-05', ['dbbench']) };
    expect(ownMoves()).toEqual(['u:Shrugs']);
    expect(find('shrug')[0]).toBe('u:Shrugs');
    expect([...lastTimes().keys()]).toEqual(['dbbench', 'u:Shrugs', 'incline']);
    const chest = findMoves({ ...none, g: 'Chest' }, lastTimes());
    expect(chest.slice(0, 2)).toEqual(['dbbench', 'incline']);
  });
  it('puts what needs nothing first for someone who trains at home', () => {
    expect(findMoves({ ...none, g: 'Chest' }, new Map(), true)[0]).toMatch(/pushup|dand/i);
  });
  // Thirty of a hundred things people type found nothing until 29 December 2026: the search knew the 74 exercises with an animation only.
  it('finds what people look for in other apps, the right one first', () => {
    const want: [string, string][] = [
      ['skull crusher', 'Skull crusher'], ['skullcrushers', 'Skull crusher'], ['shrugs', 'Shrug'], ['preacher curl', 'Preacher curl'], ['concentration curl', 'Concentration curl'], ['arnold press', 'Arnold press'],
      ['chest dip', 'Dip'], ['t bar row', 'T-bar row'], ['smith machine squat', 'Smith machine squat'], ['farmers walk', 'Farmer walk'], ['russian twist', 'Russian twist'], ['box jump', 'Box jump'], ['wrist curl', 'Wrist curl'],
      ['push ups', 'Push-up'], ['pushups', 'Push-up'], ['pull ups', 'Pull-up'], ['bicep curl', 'Dumbbell biceps curl'], ['tricep pushdown', 'Rope triceps pushdown'], ['shoulder press', 'Seated dumbbell shoulder press'], ['calf raises', 'Standing calf raise'],
      ['leg curl', 'Lying leg curl'], ['db row', 'One arm dumbbell row'], ['ohp', 'Standing barbell press'], ['military press', 'Standing barbell press'], ['lat pull down', 'Lat pulldown'], ['dedlift', 'Deadlift'], ['bethak', 'Baithak (Hindu squat)'],
    ];
    for (const [q, n] of want) expect(exOf(find(q)[0] ?? '').n, q).toBe(n);
  });
  it('knows no name for two exercises, and none that means one with an animation', () => {
    const seen = new Map<string, string>();
    for (const c of COMMON) {
      expect(knownExercise(c.n), c.n).toBeNull();
      expect(Object.values(LIB).some((e) => plain(e.n) === plain(c.n)), c.n).toBe(false);
      for (const n of [c.n, ...c.also]) {
        expect(seen.get(plain(n)) ?? c.n, n).toBe(c.n);
        seen.set(plain(n), c.n);
        expect(commonExercise(n)?.n, n).toBe(c.n);
      }
    }
    const lib = new Map<string, string>();
    for (const [n, k] of Object.entries(ALIAS)) {
      expect(lib.get(plain(n)) ?? k, n).toBe(k);
      lib.set(plain(n), k);
      expect(hasLib(k), n).toBe(true);
    }
  });
  it('has the muscles of a common one, its main one first, and reads those of a name of their own', () => {
    for (const c of COMMON) expect(c.m.split(', ').every((m) => Object.keys(muscleGroups(m)).length || /^(Forearms|Shins)$/.test(m)), `${c.n}: ${c.m}`).toBe(true);
    for (const [n, g] of [['Preacher curl', 'Biceps'], ['Incline bench press machine', 'Chest'], ['My leg day squat', 'Thighs'], ['Gym row machine', 'Back'], ['Cable shoulder raise', 'Shoulders']] as const) expect(Object.entries(muscleGroups(musclesOf(n) ?? '')).find(([, w]) => w === 1)?.[0], n).toBe(g);
    for (const n of ['Something odd', 'Shoulder stretch', 'Warm-up', 'Yoga']) expect(musclesOf(n), n).toBeNull();
    // And they count: an exercise of one's own never counted for a muscle before.
    expect(exOf('u:Preacher curl').m).toContain('Biceps');
    expect(exOf('u:Something odd').m).toBe('Your exercise');
  });
  it('gives a common one its one name, however it is typed, and leaves a name in their workouts alone', async () => {
    for (const x of ['shrugs', 'Shrug', 'dumbbell shrugs']) expect(typedExercise(x), x).toBe('u:Shrug');
    const { S } = await import('../src/app');
    S.lifts = { a: did('a', '2026-12-01', ['u:Shrugs']) };
    expect(typedExercise('shrug')).toBe('u:Shrugs'); // its history goes on
    expect(find('shrug').filter((k) => /shrug/i.test(k))[0]).toBe('u:Shrugs');
    expect(find('shrug')).not.toContain('u:Shrug'); // and it stands there once
  });
  it('knows a walk or a sport, which is logged in minutes', () => {
    for (const [q, n] of [['running', 'Run'], ['treadmill', 'Treadmill'], ['cycling', 'Cycle'], ['surya namaskar', 'Surya namaskar'], ['yoga', 'Yoga'], ['swimming', 'Swim'], ['cricket', 'Cricket']] as const) expect(sportOf(q), q).toEqual({ name: n, whole: true });
    expect(sportOf('badm')).toEqual({ name: 'Badminton', whole: false });
    for (const q of ['bench', 'curl', 'ru', '', 'step up', 'row']) expect(sportOf(q)?.whole ?? false, q).toBe(false);
    for (const x of SPORTS) for (const w of x) expect(sportOf(w), w).toEqual({ name: x[0], whole: true });
    expect(GROUPS.length).toBe(10);
  });
  it('counts one slip and no more', () => {
    expect(['squat', 'sqat', 'sqaut', 'squatt', 'squit'].map((x) => oneSlip('squat', x))).toEqual([true, true, true, true, true]);
    expect(oneSlip('squat', 'sqit')).toBe(false);
  });
});
