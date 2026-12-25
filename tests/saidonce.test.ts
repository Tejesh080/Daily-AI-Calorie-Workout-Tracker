import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry, type Session } from '../src/state';
import { addDays } from '../src/util';
import type { Prescription } from '../src/data/workouts';

// A screen says a thing once. Found in the last look at every screen on 22 December 2026: a past day showed the calories
// eaten twice in one card, the water sheet said "Today" and right under it "So far today", an empty grocery page named
// itself three times, and every home exercise had the same drawing twice, small and large.
standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const water = await import('../src/views/water');
const steps = await import('../src/views/steps');
const shop = await import('../src/views/shop');
const train = await import('../src/views/train');

const T = '2026-12-21',
  Y = addDays(T, -1);
/** What a person reads: tags, pictures and the rolling digits' copies taken out. */
const read = (h: string) => h.replace(/<span (?:class="big" (?:style="[^"]*" )?)?aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const entry = (kcal: number): Entry => ({ id: 'a', slot: 'b', name: 'x', fid: null, g: null, v: NKEYS.map((_, i) => (i ? 0 : kcal)), t: 0 });
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});

describe('the calorie card of a past day', () => {
  it('shows what was eaten once, and how much of the target that is in the ring', () => {
    app.S.days[Y] = { e: [entry(1054)] };
    const h = read(today.heroHtml(Y, false));
    expect(h.match(/1,054/g)).toHaveLength(1);
    expect(h).toContain('1,054 kcal eaten 946 under your 2,000 kcal target');
    expect(h).toContain('53% of target');
    app.S.days[Y] = { e: [entry(2300)] };
    expect(read(today.heroHtml(Y, false))).toContain('115% of target');
  });
  it('still counts down what is left today', () => {
    app.S.days[T] = { e: [entry(630)] };
    const h = read(today.heroHtml(T, true));
    expect(h).toContain('1,370 kcal left 2,000 kcal target');
    expect(h).toContain('630 eaten');
    expect(h).not.toContain('%');
  });
  it('has its three bars from the first day: a line of targets in their place looked like another app (23 December 2026)', () => {
    const h = today.heroHtml(T, true);
    expect(read(h)).toMatch(/Protein ?0 \/ 150 g ?Carbs ?0 \/ 220 g ?Fat ?0 \/ 60 g/);
    expect(h.match(/class="track"/g)).toHaveLength(3);
    expect(read(h)).not.toContain('Targets:');
    expect(today.heroHtml(Y, false).match(/class="track"/g)).toHaveLength(3);
  });
});

describe('the water and steps sheets', () => {
  it('name the day once', () => {
    water.openWater(T);
    expect(water.waterSheet().sub).toBe('');
    expect(read(water.waterSheet().body)).toContain('So far today');
    water.openWater(Y);
    expect(water.waterSheet().sub).toBe('Yesterday');
    expect(steps.stepsSheet().sub).toBe('');
  });
  it('write the unit small beside the number, as on Today', () => {
    app.S.days[T] = { e: [], w: 1500 };
    water.openWater(T);
    expect(water.waterSheet().body).toContain('<b class="num">1.5<span class="sbu"> L</span></b>');
  });
});

describe('an empty grocery list', () => {
  it('says once what it makes, and has its button in the middle like every empty screen', () => {
    app.S.mealplan = { from: T };
    const h = shop.vShop();
    expect(h).not.toContain('Groceries for your meal plan');
    expect(read(h)).toContain('A week of groceries for your veg plan, in amounts you can buy. Make my list');
    expect(h).toMatch(/<div class="emptyart">(?:(?!<\/div>)[\s\S])*data-act="splan">Make my list<\/button><\/div>/);
  });
});

describe('a home exercise', () => {
  const plan: Prescription[] = [['bwsquat', 3, '10-20', 60], ['pushup', 3, '5-15', 60]];
  const draw = () => {
    const s: Session = { id: 'now', day: 'HA', date: T, name: 'Home A', plan, t0: Date.now(), done: 0, ex: Object.fromEntries(plan.map((x) => [x[0], [{ kg: '', r: '', ok: 0 }]])) };
    app.S.lifts.now = s;
    app.S.active = 'now';
    return train.vSession(s);
  };
  it('has its drawing once, and a large one to play with How to', () => {
    const k = plan[1][0];
    expect(draw()).not.toContain('class="player');
    expect(draw().match(/class="exthumb"/g)).toHaveLength(2);
    app.ACT.form(k, {} as HTMLElement, {} as Event);
    expect(draw().match(/class="player draw"/g)).toHaveLength(1);
    app.ACT.form(k, {} as HTMLElement, {} as Event);
  });
});
