import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, type NKey } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import { search, setDB, type Food } from '../src/foods';
import { closestFood } from '../src/ai';
import { fillFrom } from '../src/estimate';
import { foodLogCsv } from '../src/export';

// Finding food again, found on 22 December 2026: a saved meal left "Your meals" once it was logged, a deleted food
// could still be logged, two packs of the same name showed as one, and "constructor" threw.
const page = standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
const recipe = await import('../src/views/recipe');
const today = await import('../src/views/today');
const { foodLogSheet } = await import('../src/views/foodlog');
const { logFood, logQuick } = await import('../src/logic');
const { mealFromEntries } = await import('../src/recipe');
const raw = JSON.parse(readFileSync('public/foods.json', 'utf8'));
setDB(raw);

const T = '2026-12-21';
const at = (o: Partial<Record<NKey, number>>, rest: number | null = null) => NKEYS.map((k) => o[k] ?? rest);
const own = (id: string, name: string, kcal = 300, o: Partial<Food> = {}): Food => ({ id, name, src: 'u', v: at({ kcal, protein: 10, carbs: 20, fat: 9 }), portions: [['1 pack', 50]], ...o });
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
const submit = (name: string, v: Record<string, string>) => {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
  return app.FORMS[name]({} as HTMLFormElement);
};
/** The foods of the log sheet under each heading. */
const lists = () => {
  const out: Record<string, string[]> = {};
  for (const part of page.html().split('<p class="note" style="margin:10px 0 0">').slice(1)) {
    out[part.split('</p>')[0]] = [...part.matchAll(/data-act="fpick"[^>]*><b>([^<]*)/g)].map((m) => m[1].trim());
  }
  return out;
};
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 10, 0), toFake: ['Date'] });
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});

describe('the lists the log sheet opens on', () => {
  it('keep a saved meal under "Your meals" after it is logged', () => {
    const meal = mealFromEntries('u-m', 'Usual lunch', [{ name: 'Dal', fid: 1, g: 200, v: at({ kcal: 300 }) }])!;
    app.S.myFoods = [meal];
    logFood(T, 'l', meal, 200);
    food.openLog('l', T);
    expect(lists()['Your meals']).toEqual(['Usual lunch']);
  });
  it('keep "estimated" on a food logged again', () => {
    const f = own('ai-1', 'Bar', 400, { est: { from: 'Granola bar', k: ['iron'] } });
    f.v[NKEYS.indexOf('iron')] = 2;
    logFood(T, 's', f, 50);
    expect(app.S.recent[0].est).toEqual({ from: 'Granola bar', k: ['iron'] });
    expect(app.S.recent[0].est!.k).not.toBe(f.est!.k);
  });
  it('lose a food that was deleted, and gain one that was made', () => {
    app.S.myFoods = [own('u-1', 'Old bar')];
    food.openLog('s', T);
    expect(page.html()).toContain('Old bar');
    food.pick(app.S.myFoods[0]);
    act('fforget');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000); // not a double tap
    act('fforget');
    expect(page.html()).not.toContain('Old bar');
    act('fmode', 'custom');
    submit('customfood', { name: 'New bar', kcal: '400', protein: '10' });
    act('fmode', 'search');
    expect(page.html()).toContain('New bar');
    app.S.myFoods.unshift(mealFromEntries('u-m', 'Thali', [{ name: 'Dal', fid: 1, g: 200, v: at({ kcal: 300 }) }])!);
    recipe.openRecipe('u-m');
    page.type('rname', 'Big thali');
    act('rsave');
    act('fmode', 'search');
    expect(page.html()).toContain('Big thali');
    expect(page.html()).not.toContain('>Thali');
  });
});

describe('search', () => {
  it('shows every food of the person\'s own, and the database food of that name too', () => {
    const packs = [own('o-1', 'Toned milk', 58, { src: 'o', brand: 'Amul' }), own('o-2', 'Toned milk', 60, { src: 'o', brand: 'Mother Dairy' })];
    expect(search('toned milk', packs).filter((f) => f.src === 'o')).toHaveLength(2);
    const paneer = search('paneer', [own('u-1', 'Paneer')]).filter((f) => f.name === 'Paneer');
    expect(paneer.map((f) => f.src === 'u')).toEqual([true, false]);
    // The database's own doubles still show once.
    expect(search('paneer').filter((f) => f.name === 'Paneer')).toHaveLength(1);
  });
  it('takes any word', () => {
    for (const q of ['constructor', 'constructors', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) expect(() => search(q)).not.toThrow();
  });
});

describe('estimated vitamins', () => {
  it('come from the database food when the person\'s own of that name has none', () => {
    const label = own('u-1', 'Paneer', 296);
    const est = (mine: Food[]) => fillFrom(at({ kcal: 300 }), closestFood(['Paneer'], null, mine, false)).est;
    expect(est([label])).toEqual(est([]));
    // One with vitamins of its own, like a home recipe, still comes first.
    const rich = { ...label, v: at({ kcal: 296 }, 1) };
    expect(closestFood(['Paneer'], null, [rich], false)!.id).toBe('u-1');
  });
});

describe('swapping a meal on another day', () => {
  it('names that day\'s dish, not "today"', () => {
    food.openSwap('l', T);
    expect(page.html()).toContain('(today)');
    food.openSwap('l', '2026-12-16');
    expect(page.html()).not.toContain('(today)');
    expect(page.html()).toContain('(that day)');
  });
});

describe('what goes out of the app', () => {
  it('leaves a number nobody knows empty in the export', () => {
    logQuick(T, 'l', 'Thali', 850, 25, 120, 28);
    logFood(T, 's', own('u-1', 'Bar', 400, { v: [400, 20, null, null] }), 50);
    const rows = foodLogCsv(app.S.days).split('\r\n');
    expect(rows[1]).toBe('2026-12-21,Lunch,Thali,,850,25,120,28,');
    expect(rows[2]).toBe('2026-12-21,Snacks,Bar,50,200,10,,,');
  });
  it('is escaped, ids from a backup too', () => {
    app.S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
    app.S.days[T] = { e: [{ id: '"><img src=x data-zz="1', slot: 'b', name: 'Dal', fid: null, g: 100, v: at({ kcal: 100 }), t: Date.now() } as Entry] };
    expect(today.vToday()).not.toContain('<img src=x');
    expect(foodLogSheet().body).not.toContain('<img src=x');
  });
});

describe('the page', () => {
  it('breaks a long word instead of growing wider than the phone', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css.match(/\nbody\{[^}]*\}/)![0]).toContain('overflow-wrap:anywhere');
  });
  it('opens a closed part of a form when a box in it stops the form', () => {
    const open = { open: false };
    page.fire('invalid', { target: { closest: (q: string) => (q === 'details:not([open])' ? open : null) } });
    expect(open.open).toBe(true);
  });
});
