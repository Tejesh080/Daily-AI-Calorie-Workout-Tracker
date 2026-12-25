import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate, type Entry } from '../src/state';
import { copyEntries, logFood } from '../src/logic';
import { lastGrams, noteUse, quickList, slotCounts, type Used } from '../src/usage';
import type { Food } from '../src/foods';
import { NKEYS } from '../src/nutrients';

const food = (id: number | string, name: string, portion?: number): Food => ({ id, name, src: 'u', v: NKEYS.map(() => 1), portions: portion ? [['1 piece', portion]] : [] });
const at = (date: string, h: number, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const entry = (id: string, slot: Entry['slot'], t: number, extra: Partial<Entry> = {}): Entry => ({ id, slot, name: id, fid: null, g: 100, v: NKEYS.map(() => 2), t, ...extra });

beforeEach(() => setState(defaultState()));

describe('remembering how a food is used', () => {
  it('counts each use and keeps the last amount and time', () => {
    const u: Used = {};
    noteUse(u, 7, 300, 1000);
    noteUse(u, 7, 250, 2000);
    expect(u['7']).toEqual([2, 250, 2000]);
  });

  it('offers the amount used last time, and the usual portion for a food never logged', () => {
    const u: Used = {};
    noteUse(u, 'a', 300, 1);
    expect(lastGrams(u, food('a', 'Tenders', 17))).toBe(300);
    expect(lastGrams(u, food('b', 'Banana', 118))).toBe(118);
    expect(lastGrams(u, food('c', 'Rice'))).toBe(100);
  });

  it('is filled in by logging a food', () => {
    logFood('2026-11-26', 'l', food(42, 'Tenders', 17), 300);
    logFood('2026-11-26', 'd', food(42, 'Tenders', 17), 280);
    expect(S.used['42'][0]).toBe(2);
    expect(S.used['42'][1]).toBe(280);
  });

  it('survives a save from before it existed', () => {
    const old = JSON.parse(JSON.stringify(defaultState()));
    delete old.used;
    expect(migrate(old).used).toEqual({});
    expect(migrate({ ...old, used: { '5': [3, 120, 9] } }).used).toEqual({ '5': [3, 120, 9] });
  });
});

describe('the list the log sheet opens on', () => {
  it('puts foods used at least twice first, most used on top, then the rest by how recently they were used', () => {
    const a = food('a', 'Oats'), b = food('b', 'Eggs'), c = food('c', 'Tea'), d = food('d', 'My dal');
    const u: Used = { a: [5, 60, 10], b: [2, 100, 30], c: [1, 200, 40] };
    const q = quickList([c, b, a], [d], u);
    expect(q.most.map((f) => f.id)).toEqual(['a', 'b']);
    expect(q.rest.map((f) => f.id)).toEqual(['c', 'd']);
  });

  it('lifts saved meals and home recipes into their own list, most recently used first, at most four', () => {
    const rec = (id: string, name: string): Food => ({ ...food(id, name), recipe: { items: [], servings: 1, cooked: null } });
    const m1 = rec('m1', 'Usual breakfast'), m2 = rec('m2', 'Dal bowl'), plain = food('p', 'My bar');
    const many = Array.from({ length: 6 }, (_, i) => rec('x' + i, 'Meal ' + i));
    const u: Used = { m2: [3, 300, 50], m1: [1, 250, 10], p: [4, 40, 5] };
    const q = quickList([m1], [m1, m2, plain], u);
    expect(q.meals.map((f) => f.id)).toEqual(['m2', 'm1']);
    expect([...q.most, ...q.rest].map((f) => f.id)).toEqual(['p']);
    expect(quickList([], many, {}).meals.map((f) => f.id)).toEqual(['x0', 'x1', 'x2', 'x3']);
    expect(quickList([], many, {}).rest.map((f) => f.id)).toEqual(['x4', 'x5']);
  });

  it('puts a meal just saved first, ahead of four meals already logged, until it is logged itself', () => {
    const rec = (id: string): Food => ({ ...food(id, 'Meal ' + id), recipe: { items: [], servings: 1, cooked: null } });
    const old = ['a', 'b', 'c', 'd'].map(rec);
    const u: Used = { a: [2, 300, 40], b: [2, 300, 30], c: [2, 300, 20], d: [2, 300, 10] };
    const fresh = rec('new');
    expect(quickList([], [fresh, ...old], u).meals.map((f) => f.id)).toEqual(['new', 'a', 'b', 'c']);
    expect(quickList([], [fresh, ...old], { ...u, new: [1, 300, 5] }).meals.map((f) => f.id)).toEqual(['a', 'b', 'c', 'd']);
    // A dish kept from Explore to look at later is no meal they have eaten: it stands after those until it was logged once.
    const kept = { ...fresh, recipe: { ...fresh.recipe!, dish: 'Poha with curd' } };
    expect(quickList([], [kept, ...old], u).meals.map((f) => f.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(quickList([], [kept, ...old.slice(0, 2)], u).meals.map((f) => f.id)).toEqual(['a', 'b', 'new']);
    expect(quickList([], [kept, ...old], { ...u, new: [1, 300, 99] }).meals.map((f) => f.id)[0]).toBe('new');
  });

  it('shows no more than six most-used foods and never lists a food twice', () => {
    const fs = Array.from({ length: 9 }, (_, i) => food('f' + i, 'F' + i));
    const u: Used = Object.fromEntries(fs.map((f, i) => [f.id, [10 - i, 100, i]])) as Used;
    const q = quickList(fs, [fs[0]], u);
    expect(q.most).toHaveLength(6);
    const all = [...q.most, ...q.rest].map((f) => f.id);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(9);
  });
});

describe('copying food from another day', () => {
  const now = at('2026-11-26', 21, 0);

  it('copies one meal to another day at the same time of day, as new entries', () => {
    S.days['2026-11-24'] = { e: [entry('x', 'l', at('2026-11-24', 13, 5)), entry('y', 'd', at('2026-11-24', 20, 0))] };
    expect(copyEntries('2026-11-24', '2026-11-25', 'l', now)).toBe(1);
    const got = S.days['2026-11-25'].e;
    expect(got).toHaveLength(1);
    expect(got[0].id).not.toBe('x');
    expect(got[0].t).toBe(at('2026-11-25', 13, 5));
    expect(S.days['2026-11-24'].e).toHaveLength(2);
  });

  it('copies a whole day and keeps the items of a plan meal apart from the original', () => {
    const items: [number, number][] = [[1, 90], [2, 200]];
    S.days['2026-11-25'] = { e: [entry('b', 'b', at('2026-11-25', 8, 0), { items }), entry('l', 'l', at('2026-11-25', 13, 0))] };
    expect(copyEntries('2026-11-25', '2026-11-23', undefined, now)).toBe(2);
    const got = S.days['2026-11-23'].e;
    expect(got.map((e) => e.slot)).toEqual(['b', 'l']);
    got[0].items![0][1] = 5;
    expect(S.days['2026-11-25'].e[0].items![0][1]).toBe(90);
  });

  it('never stamps a time later than now when copying into today', () => {
    S.days['2026-11-25'] = { e: [entry('b', 'b', at('2026-11-25', 8, 0)), entry('s', 'd', at('2026-11-25', 23, 30))] };
    copyEntries('2026-11-25', '2026-11-26', undefined, now);
    const got = S.days['2026-11-26'].e;
    expect(got[0].t).toBe(at('2026-11-26', 8, 0));
    expect(got[1].t).toBe(now);
  });

  it('counts a copied food as used again, at the copied amount', () => {
    S.days['2026-11-25'] = { e: [entry('t', 'l', at('2026-11-25', 13, 0), { fid: 42, g: 300 }), entry('q', 'l', at('2026-11-25', 13, 0), { fid: null, g: null })] };
    S.used = { '42': [1, 250, 5] };
    copyEntries('2026-11-25', '2026-11-26', 'l', now);
    expect(S.used['42']).toEqual([2, 300, now]);
    expect(Object.keys(S.used)).toEqual(['42']);
  });

  it('does nothing when the other day is empty', () => {
    expect(copyEntries('2026-11-20', '2026-11-26', undefined, now)).toBe(0);
    expect(S.days['2026-11-26']).toBeUndefined();
  });
});

describe('the quick list while the log sheet is open', () => {
  it('is worked out once, so rows do not jump under the finger as foods are added', async () => {
    const { frozenQuickList } = await import('../src/usage');
    const f = (id: number, name: string) => ({ id, name, src: 'i' as const, v: [], portions: [] });
    const recent = [f(1, 'Roti'), f(2, 'Dal'), f(3, 'Curd')];
    const used: Record<string, [number, number, number]> = { 1: [5, 80, 1], 2: [4, 150, 2], 3: [3, 100, 3] };
    const list = frozenQuickList();
    const first = list.get(recent, [], used).most.map((x) => x.name);
    expect(first).toEqual(['Roti', 'Dal', 'Curd']);
    used[3] = [9, 100, 9]; // curd is logged again and again
    expect(list.get(recent, [], used).most.map((x) => x.name)).toEqual(first);
    list.reset(); // the sheet is opened again
    expect(list.get(recent, [], used).most.map((x) => x.name)).toEqual(['Curd', 'Roti', 'Dal']);
  });
});

describe('most used for the meal being logged', () => {
  const e = (id: string, slot: Entry['slot'], fid: number | string | null, d: string) => entry(id, slot, at(d, 9), { fid });

  it('counts one meal inside the window, by food, and skips foods without an id', () => {
    const days = {
      '2026-12-10': { e: [e('1', 'b', 'a', '2026-12-10'), e('2', 'd', 'x', '2026-12-10'), e('3', 'b', null, '2026-12-10')] },
      '2026-12-01': { e: [e('4', 'b', 'a', '2026-12-01'), e('5', 'b', 7, '2026-12-01')] },
      '2026-09-01': { e: [e('6', 'b', 'a', '2026-09-01')] },
      '2026-12-20': { e: [e('7', 'b', 'a', '2026-12-20')] },
    };
    const m = slotCounts(days, 'b', '2026-12-13');
    expect(m.get('a')).toBe(2);
    expect(m.get('7')).toBe(1);
    expect(m.has('x')).toBe(false);
    expect(m.size).toBe(2);
  });

  it('ranks breakfast regulars first for breakfast, and still lists a dinner food lower', () => {
    const oats = food('oats', 'Oats'), dal = food('dal', 'Dal'), egg = food('egg', 'Egg');
    const u: Used = { oats: [3, 50, 5], dal: [9, 150, 9], egg: [2, 60, 1] };
    const b = quickList([dal, oats, egg], [], u, new Map([['oats', 3], ['egg', 2]]));
    expect(b.most.map((f) => f.id)).toEqual(['oats', 'egg', 'dal']);
    const d = quickList([dal, oats, egg], [], u, new Map([['dal', 9]]));
    expect(d.most.map((f) => f.id)).toEqual(['dal', 'oats', 'egg']);
  });

  it('keeps today\'s order with no slot counts, and needs two uses overall', () => {
    const a = food('a', 'A'), b = food('b', 'B');
    const u: Used = { a: [5, 1, 1], b: [2, 1, 2] };
    expect(quickList([b, a], [], u, new Map()).most.map((f) => f.id)).toEqual(['a', 'b']);
    expect(quickList([b, a], [], u).most.map((f) => f.id)).toEqual(['a', 'b']);
    expect(quickList([a], [], { a: [1, 1, 1] }, new Map([['a', 4]])).most).toEqual([]);
  });

  it('prefers saved meals logged in this meal', () => {
    const rec = (id: string): Food => ({ ...food(id, id), recipe: { items: [], servings: 1, cooked: null } });
    const m1 = rec('m1'), m2 = rec('m2');
    const u: Used = { m1: [3, 1, 50], m2: [2, 1, 10] };
    expect(quickList([m1, m2], [], u).meals.map((f) => f.id)).toEqual(['m1', 'm2']);
    expect(quickList([m1, m2], [], u, new Map([['m2', 2]])).meals.map((f) => f.id)).toEqual(['m2', 'm1']);
  });

  it('is recomputed only when the meal changes, not after a log', async () => {
    const { frozenQuickList } = await import('../src/usage');
    const a = food('a', 'A'), b = food('b', 'B');
    const used: Used = { a: [4, 1, 1], b: [3, 1, 2] };
    const list = frozenQuickList();
    expect(list.get([a, b], [], used, new Map([['a', 4]])).most.map((f) => f.id)).toEqual(['a', 'b']);
    expect(list.get([a, b], [], used, new Map([['b', 9]])).most.map((f) => f.id)).toEqual(['a', 'b']);
    list.reset();
    expect(list.get([a, b], [], used, new Map([['b', 9]])).most.map((f) => f.id)).toEqual(['b', 'a']);
  });
});
