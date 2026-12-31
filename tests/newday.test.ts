import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// Midnight with the app open. Found on 22 December 2026: the date was looked at only on coming back to the app, and only
// the screen was drawn again. At 00:02 Today still said Monday and logged Tuesday's plan meal, and a sheet left open
// overnight said "Today" and saved to the day before.
const page = standIn();
let app: typeof import('../src/app');
let weight: typeof import('../src/views/weight');
let water: typeof import('../src/views/water');
let steps: typeof import('../src/views/steps');
let food: typeof import('../src/views/food');
const MON = '2026-12-21',
  TUE = '2026-12-22';
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 21, 22, 0));
  app = await import('../src/app');
  weight = await import('../src/views/weight');
  water = await import('../src/views/water');
  steps = await import('../src/views/steps');
  food = await import('../src/views/food');
  await import('../src/views/meals');
  await import('../src/views/today');
});
beforeEach(async () => {
  const { defaultState } = await import('../src/state');
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  vi.setSystemTime(new Date(2026, 11, 21, 22, 0));
  page.fire('pointerdown', { target: { closest: () => null } }); // the last tap
});
afterEach(() => app.closeSheet());

const form = (name: string, v: Record<string, string>) => {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
  app.FORMS[name]!({ dataset: {}, closest: () => null } as never);
};
const at = (d: number, h: number, min = 0) => vi.setSystemTime(new Date(2026, 11, d, h, min));

describe('a sheet left open overnight', () => {
  it('saves the morning weigh-in on the new day', () => {
    weight.openWeight();
    at(22, 7);
    app.dayChanged(MON);
    form('wsheet', { kg: '84.2' });
    expect(app.S.weights).toEqual({ [TUE]: 84.2 });
  });
  it('adds water and steps to the new day, and shows that day', () => {
    water.openWater();
    water.logWater(MON, 500);
    at(22, 7);
    app.dayChanged(MON);
    expect(page.html()).not.toContain('500 ml</b>');
    app.ACT.h2oadd!('250', {} as never, new Event('click'));
    expect(app.S.days[TUE].w).toBe(250);
    app.closeSheet();
    at(21, 22);
    page.fire('pointerdown', { target: { closest: () => null } });
    steps.openSteps();
    at(22, 7);
    app.dayChanged(MON);
    form('stepsave', { n: '900' });
    expect(app.S.days[TUE].st).toBe(900);
    expect(app.S.days[MON]?.st).toBeUndefined();
  });
  it('logs breakfast on the new day', () => {
    food.openLog('b');
    at(22, 7);
    app.dayChanged(MON);
    expect(food.logSheetDay()).toBe(TUE);
    expect(page.html()).not.toContain('aria-label="Day"'); // the days are in sight only where the food goes to another one
    expect(food.foodSheet().title).toBe('Log breakfast');
  });
  it('keeps a day picked on purpose', () => {
    weight.openWeight('2026-12-19');
    at(22, 7);
    app.dayChanged(MON);
    form('wsheet', { kg: '85' });
    expect(app.S.weights).toEqual({ '2026-12-19': 85 });
  });
});

// Found on 31 December 2026: opened at 8 in the morning and come back to at 8 at night, Today still stood in the morning's
// room and asked for breakfast, because only a new date drew it again.
describe('the app come back to later in the day', () => {
  it('asks for the meal of the hour it now is', () => {
    const view = () => (document.querySelector('#view') as HTMLElement).innerHTML;
    const asks = () => view().match(/data-k="(\w)">(?:(?!<\/button>).)*Tap to log/s)?.[1];
    at(22, 8);
    app.render();
    expect(asks()).toBe('b');
    at(22, 20);
    page.fire('visibilitychange');
    expect(asks()).toBe('d');
  });
});

describe('a sheet in use as midnight passes', () => {
  it('stays with the day it was opened for, and says so', () => {
    at(21, 23, 58);
    page.fire('pointerdown', { target: { closest: () => null } });
    food.openLog('d');
    at(22, 0, 1);
    app.dayChanged(MON);
    expect(food.logSheetDay()).toBe(MON);
    expect(page.html()).toContain(`data-k="${MON}" aria-pressed="true">Yesterday</button>`);
    app.closeSheet();
    weight.openWeight(MON);
    form('wsheet', { kg: '84.2' });
    expect(app.S.weights).toEqual({ [MON]: 84.2 });
  });
  it('says which day the steps went to', () => {
    at(21, 23, 58);
    page.fire('pointerdown', { target: { closest: () => null } });
    steps.openSteps();
    at(22, 0, 1);
    app.dayChanged(MON);
    form('stepsave', { n: '900' });
    expect(app.S.days[MON].st).toBe(900);
    expect(page.message()).toContain('Steps saved for yesterday');
  });
  it('is not drawn again over something half typed', () => {
    at(21, 23, 58);
    page.fire('pointerdown', { target: { closest: () => null } });
    weight.openWeight();
    const box = { tagName: 'INPUT', value: '84', defaultValue: '', closest: () => ({}), blur() {} };
    page.doc.activeElement = box;
    const n = page.draws();
    at(22, 0, 1);
    app.dayChanged(MON);
    expect(page.draws()).toBe(n);
    page.doc.activeElement = null;
  });
});
