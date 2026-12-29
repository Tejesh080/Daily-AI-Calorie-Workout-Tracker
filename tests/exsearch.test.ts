import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { setState } = await import('../src/app');
const { defaultState } = await import('../src/state');
const { LIB } = await import('../src/data/workouts');
const { findMoves, lastTimes, oneSlip, ownMoves, perMuscle } = await import('../src/exsearch');
import type { Session } from '../src/state';

// The owner, 29 December 2026: "why does it feel so hard to find a workout search for a workout and then log it properly".
const none = { q: '', g: '', gear: '' } as const;
const find = (q: string) => findMoves({ ...none, q });
const did = (id: string, date: string, ks: string[]): Session => ({ id, day: 'own', date, plan: ks.map((k) => [k, 1, '8-12', 90]), ex: Object.fromEntries(ks.map((k) => [k, [{ kg: 20, r: 8, ok: 1 }]])), t0: 1, done: 1 });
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
    for (const q of ['chest', 'chest workout', 'chest exercises']) expect(find(q).slice(0, 6), q).toContain('bench');
    expect(find('abs')).toContain('plank');
    expect(find('glutes').length).toBeGreaterThan(3);
    expect(find('leg').length).toBeGreaterThan(10);
    expect(find('dumbbell chest')).toContain('dbbench');
    expect(find('dumbbell chest')).not.toContain('squat');
    expect(find('kettlebell')).toContain('swing');
  });
  it('says so when there is nothing, and shows everything when nothing was typed', () => {
    expect(find('zzzz')).toEqual([]);
    expect(find('')).toHaveLength(Object.keys(LIB).length);
    expect(find('  ')).toHaveLength(Object.keys(LIB).length);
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
  it('counts one slip and no more', () => {
    expect(['squat', 'sqat', 'sqaut', 'squatt', 'squit'].map((x) => oneSlip('squat', x))).toEqual([true, true, true, true, true]);
    expect(oneSlip('squat', 'sqit')).toBe(false);
  });
});
