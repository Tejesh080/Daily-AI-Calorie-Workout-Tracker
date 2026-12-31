import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { amountShort, search, setDB, type Food } from '../src/foods';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry, type Slot } from '../src/state';

// The opened meal under its plate on Today (Molten Sun, approved by the owner on 31 December 2026): each food has a − and a + of its own, says its
// amount in pieces where it has pieces, and the plate over it carries the two foods that gave the most.
standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const { mealFaces } = await import('../src/views/dishpic');
setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));

const T = '2026-12-31';
const v = (kcal: number) => NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? kcal / 25 : 0));
let n = 0;
const eaten = (name: string, g: number | null, kcal: number, slot: Slot = 'l', fid: Entry['fid'] = null): Entry => ({ id: `e${++n}`, slot, name, fid, g, v: v(kcal), t: ++n });
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {}, getBoundingClientRect: () => ({}) } as unknown as HTMLElement, {} as Event);
const logged = () => app.S.days[T].e;
const open = () => {
  today.vToday();
  if (!today.vToday().includes('class="served"')) tap('mealopen', 'l');
  return today.vToday().match(/<div class="served"[\s\S]*?<section class="things"/)![0];
};
const roti = search('Roti', [], [], 5)[0];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T14:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
  today.foldAll();
  today.showDay(null);
  return () => vi.useRealTimers();
});

describe('a little less and a little more', () => {
  const piece = { g: roti.portions[0][1] };

  it('goes by whole pieces where the food has them, and what it gives goes with it', () => {
    app.S.days[T] = { e: [eaten('Roti', piece.g * 2, 240, 'l', roti.id)] };
    const id = logged()[0].id;
    expect(open()).toMatch(new RegExp(`data-act="eless" data-k="${id}" aria-label="Less Roti"[\\s\\S]*data-act="emore" data-k="${id}" aria-label="More Roti"`));
    tap('emore', id);
    expect(logged()[0].g).toBeCloseTo(piece.g * 3, 1);
    expect(Math.round(logged()[0].v[0]!)).toBe(360);
    tap('eless', id);
    tap('eless', id);
    expect(logged()[0].g).toBeCloseTo(piece.g, 1);
    expect(Math.round(logged()[0].v[0]!)).toBe(120);
  });
  it('takes the food out when it is less than one piece, and Undo brings it back as it was', () => {
    app.S.days[T] = { e: [eaten('Roti', piece.g, 120, 'l', roti.id), eaten('Curd', 100, 60)] };
    const was = structuredClone(logged());
    tap('eless', was[0].id);
    expect(logged().map((e) => e.name)).toEqual(['Curd']);
    app.runUndo();
    expect(logged()).toEqual(was);
  });
  it('goes by round steps of grams where a food has no pieces', () => {
    app.S.days[T] = { e: [eaten('Aunty’s poha', 150, 300)] };
    const id = logged()[0].id;
    tap('emore', id);
    expect([logged()[0].g, Math.round(logged()[0].v[0]!)]).toEqual([175, 350]);
    tap('eless', id);
    expect([logged()[0].g, Math.round(logged()[0].v[0]!)]).toEqual([150, 300]);
  });
  it('is not there for calories logged without an amount: there is nothing to step', () => {
    app.S.days[T] = { e: [eaten('Calories only', null, 500)] };
    const h = open();
    expect(h).toContain('<small class="num dots"><span>500&nbsp;calories</span></small>');
    expect(h).not.toContain('class="stp"');
  });
  it('stays with the day that is looked at', () => {
    app.S.days['2026-12-30'] = { e: [eaten('Aunty’s poha', 150, 300)] };
    today.showDay('2026-12-30');
    tap('emore', app.S.days['2026-12-30'].e[0].id);
    expect(app.S.days['2026-12-30'].e[0].g).toBe(175);
    expect(app.S.days[T]?.e ?? []).toEqual([]);
  });
});

describe('the amount in a row', () => {
  const food: Pick<Food, 'portions'> = { portions: [['1 chapati (15 cm wide)', 40]] };
  it('is in pieces, short, and in grams where it is not whole pieces', () => {
    expect(amountShort(food, 40)).toBe('1 chapati');
    expect(amountShort(food, 80)).toBe('2 chapatis');
    expect(amountShort(food, 55)).toMatch(/^55\sg$/);
    expect(amountShort({ portions: [] }, 150)).toMatch(/^150\sg$/);
  });
});

describe('what stands on a plate', () => {
  const pics = (es: Entry[]) => [...mealFaces(es).matchAll(/class="(mface[^"]*)" src="[^"]*\/([\w-]+)\.webp"/g)].map((m) => m[2]);
  it('is the two foods that gave the most, never more, and silent for a screen reader', () => {
    const es = [eaten('Curd', 100, 60), eaten('Roti', 80, 240), eaten('Rajma', 150, 200)];
    expect(pics(es)).toHaveLength(2);
    expect(pics(es)[0]).toBe('roti');
    expect(mealFaces(es)).toContain('alt=""');
    expect(mealFaces([])).toBe('');
  });
  it('is not loaded late: it is at the top of the first screen, and each tap draws it again', () => {
    expect(mealFaces([eaten('Roti', 80, 240)])).not.toContain('loading="lazy"');
  });
});

describe('the foods of a meal', () => {
  it('unroll from under the plates, within the time a tap may take', () => {
    const src = readFileSync('src/effects.ts', 'utf8');
    const f = src.slice(src.indexOf('export function unroll('), src.indexOf('\n}\n', src.indexOf('export function unroll(')));
    expect(f).toContain('if (!can(el)) return;'); // not for someone who asked for less motion
    const ms = [...f.matchAll(/duration: (\d+)/g)].map((m) => Number(m[1]));
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) expect(m).toBeLessThanOrEqual(300);
  });
});
