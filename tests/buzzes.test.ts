import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import { addDays } from '../src/util';

// What a vibration means, pressed through the app's own buttons. Found on 22 December 2026: yesterday's lunch copied from
// the log sheet made no buzz at all, the same lunch copied on Today gave the firm one that is kept for a delete, and
// a food that was moved buzzed differently from a meal that was moved.
const buzz = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz }));
const page = standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
const { toggleFav } = await import('../src/favs');
await import('../src/views/swipe');
const { openEntry } = await import('../src/views/edit');
const { openMealMove } = await import('../src/views/mealmove');
const { logActivity } = await import('../src/logic');
const { openActivity } = await import('../src/views/train');
const { programme } = await import('../src/logic');
for (const v of ['today', 'progress', 'settings', 'meals', 'shop', 'recipe']) await import(`../src/views/${v}.ts`);

const T = '2026-12-21',
  Y = addDays(T, -1);
const poha = (id: string): Entry => ({ id, slot: 'l', name: 'Poha', fid: null, g: 200, v: NKEYS.map(() => 10), t: new Date(2026, 11, 20, 13).getTime() });
const el = { closest: () => null } as unknown as HTMLElement;
const tap = (a: string, k = '') => app.ACT[a](k, el, {} as Event);
/** Sends one of the app's forms with these values in its boxes. */
function submit(form: string, v: Record<string, string>) {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; }); // prettier-ignore
  app.FORMS[form]({ dataset: {} } as never);
}
/** A button in a form, where a handler looks for its neighbours and the boxes beside it. */
const near = { dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, value: '', hidden: false, disabled: false, required: false, setAttribute() {}, removeAttribute() {}, dispatchEvent() {}, focus() {}, querySelector: () => near, querySelectorAll: () => [] } as never;
const box = { ...(near as object), closest: () => near, parentElement: near } as never;
const logSheet = () => (food.openLog('l', T), food.showFood({ id: 'u-1', name: 'Poha', src: 'u', v: NKEYS.map(() => 10), portions: [['1 bowl', 200]] }));
const DISH = 'Dal dhokli';
/** Someone who follows the app's meal plan. */
const follow = () => void (app.S.mealplan = { from: T });
const groceries = () => void app.S.shop.items.push({ id: 'i-1', name: 'Paneer', store: 'Other', product: '', qty: '', pack: 90, use: 1 });
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 14), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.days = { [Y]: { e: [poha('y1')] } };
  app.setState(s);
  app.closeSheet();
  buzz.mockClear();
  return () => vi.useRealTimers();
});

describe('a dish that is logged, saved or planned is something done', () => {
  const ways: [string, () => void, string, string?][] = [
    ['logged from the plan', follow, 'plog', 'd'],
    ['logged from the opened dish', () => tap('mdish', DISH), 'dlog'],
    ['saved', () => tap('mdish', DISH), 'dsave'],
    ['put into the plan', () => (follow(), tap('padd', 'd')), 'ppick', DISH],
    ['taken out of it', () => (follow(), tap('pdish', 'd')), 'dremove'],
    ['a plan that is started', () => {}, 'mpstart', 'app'],
  ];
  it.each(ways)('%s', (_name, open, act, k = '') => {
    open();
    buzz.mockClear();
    tap(act, k);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
});

describe('food that is copied is food that is logged', () => {
  const ways: [string, () => void][] = [
    ['a favourite in the log sheet', () => (toggleFav(app.S.days[Y].e.slice(0, 1), 'Usual'), food.openLog('l', T), tap('favlog', app.S.favs![0].id))],
    ['a favourite on Saved', () => (toggleFav(app.S.days[Y].e.slice(0, 1), 'Usual'), tap('favnow', app.S.favs![0].id))],
    ['a food pulled to the left, "Log again"', () => tap('swagain', 'y1')],
    ['"Log again today" in Edit food', () => (openEntry('y1'), tap('eagain'))],
    ['a meal copied to today', () => (openMealMove(Y, 'l'), tap('mmcopy', '1'), buzz.mockClear(), submit('mealmove', { date: T, time: '13:00' }))],
  ];
  it.each(ways)('%s', (_name, go) => {
    go();
    expect(app.S.days[T]?.e).toHaveLength(1);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
});

describe('a change that is saved', () => {
  it('buzzes the same for a meal that is moved and an activity that is corrected as for an edited food', () => {
    openMealMove(Y, 'l');
    submit('mealmove', { date: T, time: '13:00' });
    expect(app.S.days[T]?.e).toHaveLength(1);
    expect(buzz.mock.calls).toEqual([['success']]);
    buzz.mockClear();
    tap('pastw', logActivity(T, 'Walk', 30)!.id);
    submit('actedit', { name: 'Walk', min: '45', date: T });
    expect(Object.values(app.S.lifts)[0].min).toBe(45);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
});

// The review of 23 December 2026: a meal or an amount chosen in the log sheet was silent, the same choice in Edit food was
// not; a chart's range and the welcome's Continue buzzed, though nothing was chosen; a saved profile said nothing.
describe('a choice buzzes lightly, once, on every screen', () => {
  const ways: [string, () => void, string, string?][] = [
    ['the meal a food goes to', () => logSheet(), 'fslot', 'd'],
    ['the day it goes to', () => logSheet(), 'fday', Y],
    ['its amount', () => logSheet(), 'fpor', '100'],
    ['a little more of it', () => logSheet(), 'fstep', '1'],
    ['what the numbers of a label are for', () => (logSheet(), tap('fmode', 'custom')), 'cbasis', 'serv'],
    ['move or copy a meal', () => openMealMove(Y, 'l'), 'mmcopy', '1'],
    ['the meal it goes to', () => openMealMove(Y, 'l'), 'mmslot', 'd'],
    ['the day it goes to', () => openMealMove(Y, 'l'), 'mmday', T],
    ['how the person moves', () => {}, 'pmove', 'home'],
    ['the diet', () => {}, 'pdiet', 'jain'],
    ['the sex', () => {}, 'psex', 'f'],
    ['the normal week', () => {}, 'pactivity', '1.2'],
    ['the pace', () => {}, 'ppace', '0.25'],
    ['cm, or feet and inches', () => {}, 'hunit', 'cm'],
    ['a workout day', () => {}, 'tday', '2'],
    ['error reports', () => {}, 'crashtoggle'],
    ['error reports on the welcome', () => {}, 'wcrash'],
    ['the question about error reports', () => {}, 'reports', 'yes'],
    ['what was done', () => openActivity(T), 'actpick', 'Run'],
    ['an ingredient taken out', () => tap('recipe'), 'rdel', '0'],
    ['a grocery that is bought', groceries, 'have', 'i-1'],
    ['a grocery taken off the list', groceries, 'sdel', 'i-1'],
    ['all of them unticked', groceries, 'sclear'],
    ['the meal a dish is logged to', () => tap('mdish', DISH), 'dslot', 'b'],
    ['the day a dish is planned for', () => (follow(), tap('mdish', DISH), tap('dplan')), 'tpday', addDays(T, 1)],
    ['the meal it is planned for', () => (follow(), tap('mdish', DISH), tap('dplan')), 'tpslot', 'b'],
    ['the order of the dishes to swap for', () => (follow(), tap('padd', 'd')), 'psort', 'protein'],
    ['how they eat, for the plan', () => (follow(), tap('mpset')), 'mpdiet', 'jain'],
    ['what fills the meals left open', () => (follow(), tap('mpset')), 'mpfill', 'own'],
    ['a plan that is paused', follow, 'mppause'],
    ['and goes on', () => (follow(), tap('mppause')), 'mpresume'],
  ];
  it.each(ways)('%s', (_name, open, act, k = '') => {
    open();
    buzz.mockClear();
    app.ACT[act](k, box, {} as Event);
    expect(buzz.mock.calls).toEqual([['tap']]);
  });
});

describe('looking around never buzzes', () => {
  it.each([['another part of Meals', 'msec', 'saved'], ['another day of the plan', 'mpday', addDays(T, 1)], ['the week of the plan', 'mpweek', ''], ['a dish', 'mdish', DISH], ['a dish of the plan', 'pdish', 'd'], ['plan settings', 'mpset', '']])('%s', (_name, act, k) => {
    follow();
    tap(act, k);
    expect(buzz).not.toHaveBeenCalled();
  });
  it.each([['what the chart shows', 'tmetric', 'protein'], ['how far back it goes', 'trange', '90'], ['another day', 'wkday', Y], ['another nutrient', 'nkey', 'iron']])('%s', (_name, act, k) => {
    tap(act, k);
    expect(buzz).not.toHaveBeenCalled();
  });
  it('nor does Continue or Back in the welcome', () => {
    app.setState(defaultState());
    app.ACT.wstep('1', { closest: () => ({ dataset: {}, querySelector: () => null, querySelectorAll: () => [] }) } as never, {} as Event);
    expect(buzz).not.toHaveBeenCalled();
  });
});

describe('what is saved says so', () => {
  const you = { age: '30', height: '178', start: '82', goal: '75', activity: '1.55', pace: '0.5' };
  const forms: [string, string, Record<string, string>][] = [
    ['the profile', 'profile', you],
    ['the targets', 'targets', { kcal: '1900', protein: '120', carbs: '200', fat: '60', fibre: '30' }],
    ['the goals for water and steps', 'goals', { water: '2.5', steps: '8000' }],
    ['a food from its label', 'customfood', { name: 'Bhujia', kcal: '560', protein: '14' }],
    ['a price', 'shopitem', { name: 'Paneer', product: '', qty: '200 g', pack: '90' }],
    ['the name of a workout', 'prename', { name: 'Push day' }],
  ];
  it.each(forms)('%s', (_name, form, values) => {
    app.ACT.psex('m', box, {} as Event);
    if (form === 'prename') tap('progedit', programme().order[0]);
    if (form === 'customfood') {
      logSheet();
      tap('fmode', 'custom');
    }
    buzz.mockClear();
    submit(form, values);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
  it('a backup that is restored', async () => {
    page.fire('change', { target: { id: 'importf', files: [{ size: 10, text: async () => JSON.stringify(app.S) }], value: '' } });
    await vi.waitFor(() => expect(page.html()).toContain('Restore this backup'));
    tap('restoreok');
    await vi.waitFor(() => expect(buzz.mock.calls).toEqual([['success']]));
  });
  it('workouts from another app', async () => {
    const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2026-12-01 18:00:00,Push,1h,Bench Press (Barbell),1,60,8\n';
    page.fire('change', { target: { id: 'importcsv', files: [{ size: 10, text: async () => csv }], value: '' } });
    await vi.waitFor(() => expect(page.html()).toContain('Kilograms or pounds'));
    tap('importas', 'kg');
    await vi.waitFor(() => expect(buzz.mock.calls).toEqual([['success']]));
  });
});

describe('the firm buzz', () => {
  it('is for the tap that deletes and for starting a workout, nothing else', () => {
    const files = readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).sort();
    // Also one that is only sometimes the firm one: adding water was `haptic(ml > 0 ? 'press' : 'tap')`.
    const uses = files.flatMap((f) => (readFileSync(`src/${f}`, 'utf8').match(/haptic\([^)\n]*'press'/g) ?? []).map(() => f.replace(/\\/g, '/')));
    expect(uses).toEqual(['app.ts', 'views/swipe.ts', 'views/train.ts']);
  });
});
