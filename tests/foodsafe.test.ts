import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Food } from '../src/foods';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import { addDays, today } from '../src/util';

// Food that is logged, or being typed, is never lost. Found on 22 December 2026: a saved meal opened from Meals was
// logged to a day with no date, "Undo last" could take off a food from an earlier log, Undo put the whole day back as
// it had been, a recipe being written was thrown away, and Edit food could not be closed once its food was gone.

// A page to draw into: only the sheet and the message keep what is put in them.
const el = () => ({ getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, width: 0, height: 0 }), innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {}, removeProperty() {} }, firstElementChild: null, scrollTop: 0, tabIndex: 0, inert: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, querySelector: () => el(), querySelectorAll: () => [], contains: () => true, focus() {}, addEventListener() {}, setAttribute() {}, getAttribute: () => null, replaceWith() {} });
let draws = 0;
let html = '';
const sheetEl = { ...el(), get innerHTML() { return html; }, set innerHTML(v: string) { html = v; draws++; } } as unknown as ReturnType<typeof el>; // prettier-ignore
const msg = el();
const screen = el();
const page = {
  addEventListener() {},
  querySelector: (q: string) => (q === '#sheet' ? sheetEl : q === '#toastbox' ? msg : q === '#view' || q === 'header' || q === '#hd' ? screen : q.startsWith('#sheet [data-keep]') ? (/data-keep/.test(html) ? el() : null) : q.startsWith('#sheet') || q === '.sheet-b' ? el() : null),
  querySelectorAll: () => [] as unknown[],
  getElementById: () => null,
  activeElement: null,
  body: { classList: el().classList, dataset: {} },
  documentElement: { dataset: {}, classList: el().classList },
};
let app: typeof import('../src/app');
let food: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', { addEventListener() {}, scrollTo() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, matchMedia: () => ({ matches: true, addEventListener() {} }) });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('location', { hash: '#meals' });
  app = await import('../src/app');
  food = await import('../src/views/food');
  await import('../src/views/meals');
  await import('../src/views/recipe');
  await import('../src/views/edit');
  await import('../src/views/today');
});
const t = today();
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {}, parentElement: null } as unknown as HTMLElement, {} as Event);
const mk = (id: string, name: string, kcal = 100): Food => ({ id, name, src: 'u', v: NKEYS.map((_, i) => (i ? 1 : kcal)), portions: [['1 bowl', 150]] });
const oats = mk('u-oats', 'Oats'),
  dal = mk('u-dal', 'Dal');
const names = (d = t) => app.S.days[d]?.e.map((e) => e.name) ?? [];
const entry = (o: Partial<Entry> = {}): Entry => ({ id: 'e1', slot: 'b', name: 'Idli', fid: null, g: 100, v: NKEYS.map(() => 5), t: Date.now(), ...o });
beforeEach(async () => {
  app.setCloseGuard(null);
  app.closeSheet();
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  const { buildRecipe } = await import('../src/recipe');
  app.S.myFoods = [oats, dal, buildRecipe('u-lunch', 'Usual lunch', [{ f: dal, g: 272 }], 1, null)];
  msg.innerHTML = '';
});

describe('a saved meal opened from Meals', () => {
  it('is logged to a meal of today, whatever the log sheet was last open for', () => {
    for (const before of ['never opened', 'another day']) {
      app.S.days = {};
      if (before === 'another day') {
        food.openLog('d', addDays(t, -3));
        app.closeSheet();
      }
      tap('ownopen', 'u-lunch');
      tap('rsave');
      const { body, foot } = food.foodSheet();
      expect(foot, before).toMatch(/Add to (breakfast|lunch|snacks|dinner)<\/button>/);
      expect(body + foot, before).not.toMatch(/undefined|NaN/);
      tap('fadd');
      expect(Object.keys(app.S.days), before).toEqual([t]);
      expect(names(), before).toEqual(['Usual lunch']);
    }
  });
  it('goes back to a search for today', () => {
    food.openLog('d', addDays(t, -3));
    app.closeSheet();
    tap('ownopen', 'u-lunch');
    tap('rback');
    expect(food.logSheetDay()).toBe(t);
    expect(food.foodSheet().body).not.toContain('aria-label="Day"');
  });
});

describe('Undo after foods were added', () => {
  const take = (f: Food) => tap('ftake', `f:${f.id}`);
  it('takes back all the button logged, and nothing that was there before', () => {
    app.S.days[t] = { e: [entry()] };
    food.openLog('l', t);
    take(oats);
    take(dal);
    expect(names()).toEqual(['Idli']); // not in the log before the button
    tap('fput');
    expect(names()).toEqual(['Idli', 'Oats', 'Dal']);
    tap('undo');
    expect(names()).toEqual(['Idli']);
    food.openLog('l', t);
    expect(food.foodSheet().foot).toContain('class="fput none"');
  });
  it('takes the use back too, so the food is not offered as often eaten, or at an amount never eaten', () => {
    app.S.used = { 'u-oats': [3, 40, 111] };
    food.openLog('b', t);
    take(oats);
    tap('famount', 'f:u-oats');
    tap('fpor', '150');
    tap('fdone');
    tap('fput');
    expect(app.S.used['u-oats'].slice(0, 2)).toEqual([4, 150]);
    tap('undo');
    expect(app.S.used).toEqual({ 'u-oats': [3, 40, 111] });
  });
});

describe('what lies on the thali', () => {
  const take = (f: Food) => tap('ftake', `f:${f.id}`);
  it('is asked about before the sheet closes: it is in no log yet', () => {
    food.openLog('b', t);
    take(oats);
    app.closeSheet(); // the X, the background, Escape and Android's back all come here
    expect(app.sheet).toBe('food');
    expect(food.foodSheet().foot).toContain('Leave without adding?');
    expect(food.foodSheet().foot).toContain('What is on your thali isn’t in your log yet.');
    tap('ekeep');
    expect(food.foodSheet().foot).toContain('data-act="fput"');
    app.closeSheet();
    tap('ediscard');
    expect(app.sheet).toBeNull();
    expect(names()).toEqual([]);
  });
  it('stays there while the amount of one of them is set, and has that amount', () => {
    food.openLog('b', t);
    take(oats);
    take(dal);
    tap('famount', 'f:u-oats');
    expect(food.foodSheet().title).toBe('Oats');
    tap('fstep', '1');
    tap('fdone');
    tap('fput');
    expect(app.S.days[t].e.map((e) => [e.name, e.g])).toEqual([['Oats', 300], ['Dal', 150]]);
  });
});

describe('Undo on a message', () => {
  it('takes back only what the tap did, not what came in meanwhile', async () => {
    const { logged, undoable } = await import('../src/feedback');
    const { logFood, removeEntry } = await import('../src/logic');
    app.S.used = { 'u-dal': [2, 90, 5] };
    logged(t, () => logFood(t, 'b', oats, 40), 'Oats logged', { undo: true });
    // Steps from Health Connect, and food and water from another phone through sync, arrive while the message is up.
    Object.assign(app.S.days[t], { st: 5200, w: 1500 });
    app.S.days[t].e.push(entry({ id: 'tablet', name: 'Rajma' }));
    app.S.used['u-dal'] = [3, 100, 9];
    tap('undo');
    expect(names()).toEqual(['Rajma']);
    expect([app.S.days[t].st, app.S.days[t].w]).toEqual([5200, 1500]);
    expect(app.S.used).toEqual({ 'u-dal': [3, 100, 9] });
    // A food taken off comes back, in its place in the day.
    app.S.days[t] = { e: [entry({ id: 'a', name: 'A', t: 1 }), entry({ id: 'b', name: 'B', t: 2 }), entry({ id: 'c', name: 'C', t: 3 })] };
    undoable(t, () => removeEntry('b'), 'Removed');
    app.S.days[t].e.push(entry({ id: 'd', name: 'D', t: 4 }));
    tap('undo');
    expect(names()).toEqual(['A', 'B', 'C', 'D']);
  });
  it('leaves a day that was not there before gone again', async () => {
    const { undoable } = await import('../src/feedback');
    const { addWater } = await import('../src/water');
    const { dayLog } = await import('../src/logic');
    undoable(t, () => addWater(dayLog(t), 250), 'Added');
    tap('undo');
    expect(app.S.days).toEqual({});
  });
  it('does not draw a form being typed in again, which would empty it', async () => {
    const { logged } = await import('../src/feedback');
    const { logFood } = await import('../src/logic');
    for (const mode of ['quick', 'custom', 'scan']) {
      logged(t, () => logFood(t, 'b', oats, 40), 'Oats logged', { undo: true });
      food.openLog('b', t);
      tap('fmode', mode);
      const n = draws;
      tap('undo');
      expect(draws, mode).toBe(n);
      app.closeSheet();
    }
  });
});

it('choosing the meal in Calories only leaves what is typed there', () => {
  food.openLog('b', t);
  tap('fmode', 'quick');
  const n = draws;
  tap('fslot', 'd');
  expect(draws).toBe(n);
});

describe('a recipe being written', () => {
  const type = (id: string, value: string, data: Record<string, string> = {}) => inputs.forEach((f) => f({ target: { id, value, dataset: data, closest: () => null } }));
  const inputs: ((e: unknown) => void)[] = [];
  beforeAll(async () => {
    // The recipe sheet listens on the page for what is typed: take those listeners.
    vi.resetModules();
    vi.stubGlobal('document', {
      ...page,
      addEventListener: (k: string, f: (e: unknown) => void) => k === 'input' && inputs.push(f),
      createElement: () => ({ content: { querySelectorAll: () => [0] } }), // a part is never drawn on its own here
    });
    app = await import('../src/app');
    food = await import('../src/views/food');
    await import('../src/views/meals');
    await import('../src/views/recipe');
    await import('../src/views/edit');
  });
  /** A button that asks for a second tap: the second one comes a moment after the first. */
  const twice = (a: string) => {
    const t = performance.now(),
      clock = vi.spyOn(performance, 'now').mockReturnValue(t);
    tap(a);
    clock.mockReturnValue(t + 1000);
    tap(a);
    clock.mockRestore();
  };
  const add = (word: string) => {
    type('rq', word);
    app.renderSheet();
    tap('radd', '0');
  };
  it('is still there after a saved meal was opened, and after the sheet was closed', () => {
    tap('recipe');
    type('rname', 'Dal tadka');
    add('Dal');
    app.closeSheet();
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).toContain('value="Usual lunch"');
    app.closeSheet();
    tap('recipe');
    expect(html).toContain('value="Dal tadka"');
    expect(html).toContain('Grams of Dal');
    expect(html).toContain('Not saved yet');
    twice('rreset');
    expect(html).toContain('value=""');
    expect(html).toContain('Add your first ingredient');
    expect(html).not.toContain('Not saved yet');
  });
  // 2 January 2027: it was only looked at here, and the copy of before was called unsaved and went back over the change.
  it('that was only looked at shows what another phone made of it since, and is not called unsaved', () => {
    tap('ownopen', 'u-lunch');
    tap('redit');
    app.closeSheet();
    const saved = app.S.myFoods.find((f) => f.id === 'u-lunch')!,
      was = saved.recipe!;
    saved.recipe = { ...was, items: was.items.map((i, n) => (n ? i : { ...i, g: 333 })) };
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).toMatch(/data-ri="0" value="333"/);
    expect(html).not.toContain('Not saved yet');
    app.closeSheet();
    saved.recipe = was;
  });
  it('that changes a saved one is kept too, says it is not saved, and can go back to the saved one', () => {
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).not.toContain('Not saved yet');
    type('', '400', { ri: '0' });
    app.closeSheet();
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).toMatch(/data-ri="0" value="400"/);
    expect(html).toContain('Not saved yet');
    twice('rreset');
    expect(html).toMatch(/data-ri="0" value="272"/);
    app.closeSheet();
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).not.toContain('Not saved yet');
  });
  it('is gone once saved', () => {
    tap('ownopen', 'u-lunch');
    tap('redit');
    type('', '400', { ri: '0' });
    tap('rsave');
    app.closeSheet();
    tap('ownopen', 'u-lunch');
    tap('redit');
    expect(html).toMatch(/data-ri="0" value="400"/);
    expect(html).not.toContain('Not saved yet');
  });
});

describe('Edit food', () => {
  it('closes when its food is gone, even with changes made', () => {
    app.S.days[t] = { e: [entry()] };
    tap('entry', 'e1');
    tap('estep', '1');
    app.closeSheet();
    expect(app.sheet).toBe('edit'); // it asks first: the change is not saved
    app.S.days[t].e = [];
    app.renderSheet();
    expect(html).toContain('This food no longer exists');
    app.closeSheet();
    expect(app.sheet).toBeNull();
  });
});
