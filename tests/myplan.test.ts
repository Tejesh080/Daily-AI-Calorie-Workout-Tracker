import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS } from '../src/nutrients';
import { SLOTS, defaultState, type Entry, type Slot } from '../src/state';
import { addDays, fmt } from '../src/util';

// My plan and an opened dish, tap by tap (25 December 2026). What must hold: only Log logs, and logs once; a change to the
// plan changes that meal of that day; planned, eaten, left and target are never mixed up.
const page = standIn();
const app = await import('../src/app');
const meals = await import('../src/views/meals');
await import('../src/views/shop');
const { plannedDay, plannedDish, startPlan, setPlanned } = await import('../src/mealplan');
const { menu, menuDish, savedDish } = await import('../src/menu');

const T = '2026-12-23', // a Wednesday
  TOMORROW = '2026-12-24',
  YESTERDAY = '2026-12-22';
const tap = (a: string, k = '') => app.ACT[a](k, {} as never, {} as never);
const read = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<span class="sr">[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ,/g, ',')
    .trim();
const screen = () => read(meals.vMeals());
const sheet = () => read(page.html());
const log = (date = T) => (app.S.days[date]?.e ?? []).map((e) => `${e.slot} ${e.name}`);
const eat = (date: string, slot: Slot, kcal: number, protein: number) =>
  ((app.S.days[date] ??= { e: [] }).e.push({ id: `x${kcal}`, slot, name: 'Something', fid: null, g: 100, v: NKEYS.map((_, i) => (i === 0 ? kcal : i === 1 ? protein : 0)), t: new Date(`${date}T10:00:00`).getTime() } as Entry));
const clock = (t: string) => vi.setSystemTime(new Date(t));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T19:40:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 };
  app.setState(s);
  app.closeSheet();
  meals.resetMeals();
  page.clear();
  return () => vi.useRealTimers();
});

describe('which part of Meals opens', () => {
  const open = () => meals.vMeals().match(/data-act="msec" data-k="(\w+)" aria-pressed="true"/)![1];
  /** The app closed and opened again. */
  const later = () => (meals.resetMeals(), open());
  it('is Explore at first, whatever the old switch says', () => {
    for (const plan of [true, false]) {
      app.S.prefs.plan = plan;
      expect(later()).toBe('explore');
    }
  });
  it('is the part used last, also after the app was closed and on the next day', () => {
    for (const k of ['saved', 'explore', 'saved']) {
      tap('msec', k);
      expect(open()).toBe(k);
      expect(later()).toBe(k);
    }
    clock(`${TOMORROW}T08:00:00`);
    app.dayChanged(T);
    expect(open()).toBe('saved');
  });
  it('is My plan once a plan is started, and Explore again once it is paused or stopped', () => {
    tap('msec', 'plan');
    tap('mpstart', 'app');
    expect(later()).toBe('plan');
    tap('mppause');
    expect(open()).toBe('plan'); // to see that it is paused, and to go on
    expect(later()).toBe('explore');
    tap('msec', 'plan');
    tap('mpresume');
    expect(later()).toBe('plan');
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    tap('mpstop');
    t += 1000;
    tap('mpstop');
    vi.restoreAllMocks();
    expect(later()).toBe('explore');
  });
  it('is My plan for someone who keeps a grocery list there, but not after a look at an offer', () => {
    tap('msec', 'plan');
    expect(open()).toBe('plan');
    expect(later()).toBe('explore');
    app.S.shop.items = [{ id: 'i-1', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 }];
    tap('msec', 'plan');
    expect(later()).toBe('plan');
    // Their list comes before the offer of a plan, so it is two taps away, as before.
    expect(meals.vMeals().indexOf('href="#shop"')).toBeLessThan(meals.vMeals().indexOf('data-act="mpstart"'));
  });
  it('is Explore for the next person, after other data came in place of this', () => {
    tap('msec', 'saved');
    app.replaceState(defaultState());
    expect(open()).toBe('explore');
  });
  it('is My plan, not started, for someone who logged from the plan before this version, until they choose', () => {
    const old = (days: number) => (app.S.days = { [addDays(T, -days)]: { e: [{ id: 'o', slot: 'l', name: 'Dal dhokli', fid: null, g: 300, v: NKEYS.map(() => 1), plan: '17-1', t: 1 }] } });
    old(15);
    expect(later()).toBe('explore');
    old(3);
    expect(later()).toBe('plan');
    expect(app.S.mealplan).toBeUndefined();
    expect(screen()).toContain('The plan you logged from is here now. Start it to go on.');
    tap('msec', 'explore');
    expect(later()).toBe('explore');
  });
});

describe('without a plan', () => {
  beforeEach(() => tap('msec', 'plan'));
  it('My plan says what one is, shows its first day, and starts nothing by itself', () => {
    expect(screen()).toContain('Nothing counts as eaten until you log it');
    expect(screen()).toMatch(/sized for your 2,240 calories, with about \d+ g protein\. Your target is 156 g\./);
    expect(screen()).not.toContain('The plan you logged from');
    expect(meals.vMeals()).toContain('data-act="mpstart" data-k="app"');
    expect(meals.vMeals()).toContain('data-act="mpstart" data-k="own"');
    expect(meals.vMeals()).toContain('href="#shop"'); // the groceries stay in reach
    expect(app.S.mealplan).toBeUndefined();
    expect(log()).toEqual([]);
  });
  it('a dish of the preview opens as any dish does: there is no plan to change yet', () => {
    const k = meals.vMeals().match(/data-act="mdish" data-k="([^"]+)"/)![1];
    tap('mdish', k);
    expect(sheet()).toContain('Log to dinner');
    for (const w of ['Swap', 'Remove from the plan', 'Add to my plan']) expect(sheet(), w).not.toContain(w);
  });
  it('starts on a tap, with the dishes of today', () => {
    tap('mpstart', 'app');
    expect(app.S.mealplan).toEqual({ from: T });
    for (const d of plannedDay(T)) expect(meals.vMeals()).toContain(`<b>${d!.title}</b>`);
    expect(log()).toEqual([]);
  });
  it('or empty: every meal waits for a dish', () => {
    tap('mpstart', 'own');
    expect(app.S.mealplan).toEqual({ from: T, own: true });
    expect(screen().match(/Nothing planned/g)).toHaveLength(4);
    expect(meals.vMeals().match(/data-act="padd"/g)).toHaveLength(4);
  });
});

describe('a planned meal of today', () => {
  beforeEach(() => startPlan(false));
  it('is logged by Log and only by Log, once, to its own meal, and then says so', () => {
    const d = plannedDish(T, 'd')!;
    tap('pdish', 'd');
    app.closeSheet();
    expect(log()).toEqual([]);
    tap('plog', 'd');
    expect(log()).toEqual([`d ${d.name}`]);
    expect(page.message()).toContain(`${d.name} logged to dinner`);
    expect(meals.vMeals()).not.toContain('data-act="plog" data-k="d"');
    expect(screen()).toMatch(new RegExp(`${d.title}[^]*?Logged`));
    tap('plog', 'd'); // a second finger, or the keyboard
    expect(log()).toHaveLength(1);
    app.runUndo();
    expect(log()).toEqual([]);
    expect(meals.vMeals()).toContain('data-act="plog" data-k="d"');
  });
  it('is still logged when the food was renamed, and not any more when it was deleted', () => {
    tap('plog', 'l');
    const e = app.S.days[T].e[0];
    e.name = 'My lunch';
    expect(meals.vMeals()).not.toContain('data-act="plog" data-k="l"');
    app.S.days[T].e = [];
    expect(meals.vMeals()).toContain('data-act="plog" data-k="l"');
  });
  it('says what that meal already holds, and then is logged only from the opened dish', () => {
    // Lunch was logged with a photo at one. At five the plan still had it with "Log" beside it, and one tap made two.
    eat(T, 'd', 713, 31);
    expect(screen()).toContain('Dinner has 713 calories already');
    expect(meals.vMeals()).not.toContain('data-act="plog" data-k="d"');
    expect(meals.vMeals()).toContain('data-act="plog" data-k="l"');
    tap('plog', 'd');
    expect(log()).toHaveLength(1);
    tap('pdish', 'd');
    expect(sheet()).toContain('Dinner has 713 calories already');
    tap('dlog');
    expect(log()).toHaveLength(2);
  });
  it('shows what was eaten of it beside "Logged", once that is not what was planned', () => {
    const d = plannedDish(T, 'd')!;
    tap('plog', 'd');
    expect(screen()).not.toMatch(/Logged,? \d/);
    app.S.days[T].e[0].v = app.S.days[T].e[0].v.map((x) => (x == null ? null : x / 2));
    expect(screen()).toContain(`${fmt(d.kcal)} kcal, ${d.protein} g protein`);
    expect(screen()).toContain(`Logged ${fmt(Math.round(d.kcal / 2))} kcal`);
  });
  it('is not taken for eaten because the same dish was eaten at another meal it is planned for', () => {
    const d = plannedDish(T, 'l')!;
    setPlanned(T, 'd', d.name);
    tap('plog', 'l');
    expect(meals.vMeals()).toContain('data-act="plog" data-k="d"');
    tap('plog', 'd');
    expect(log()).toEqual([`l ${d.name}`, `d ${d.name}`]);
  });
});

describe('an opened dish of the plan', () => {
  beforeEach(() => startPlan(false));
  it('shows its two-line name, its numbers, what goes in, and what can be done', () => {
    const d = plannedDish(T, 'd')!;
    tap('pdish', 'd');
    for (const w of [d.title, d.rest, 'Dinner, today', `${fmt(d.kcal)} kcal Leaves ${fmt(2240 - d.kcal)} kcal today`, `Protein ${d.protein} / 156 g`, 'What goes in', 'Log to dinner', 'Swap', 'Save', 'Remove from the plan']) expect(sheet(), w).toContain(w);
    for (const [id, g] of d.meal.items) expect(sheet(), String(id)).toContain(`${g} g`);
  });
  it('once logged offers to edit or remove that food, and Log again only as a second thought', () => {
    tap('pdish', 'd');
    tap('dlog');
    expect(log()).toHaveLength(1);
    tap('pdish', 'd');
    const id = app.S.days[T].e[0].id;
    expect(sheet()).toContain('Logged to dinner');
    expect(page.html()).toMatch(/<p class="islog"><span><svg[\s\S]*?<\/svg>Logged to dinner<\/span><\/p>/); // the tick beside the words, not over them
    expect(page.html()).toContain(`data-act="entry" data-k="${id}"`);
    expect(sheet()).toContain('Log again');
    expect(sheet()).not.toContain('Log to dinner');
    // Swapped now, the row would offer the other dish, and dinner would be logged twice. The log comes first.
    for (const w of ['Swap', 'Remove from the plan']) expect(sheet(), w).not.toContain(w);
    expect(sheet()).toContain('Remove from dinner');
    tap('dswap');
    tap('dremove');
    expect(plannedDish(T, 'd')).not.toBeNull();
    tap('dunlog', id);
    expect(log()).toEqual([]);
    tap('pdish', 'd');
    expect(sheet()).toContain('Swap');
  });
  it('of a day to come cannot be logged, only changed', () => {
    tap('mpday', TOMORROW);
    expect(meals.vMeals()).not.toContain('data-act="plog"');
    tap('pdish', 'd');
    expect(page.html()).not.toContain('data-act="dlog"');
    tap('dlog');
    tap('plog', 'd');
    expect([...log(), ...log(TOMORROW)]).toEqual([]);
  });
  it('of yesterday is logged to yesterday, and says so on the button', () => {
    app.S.mealplan!.from = '2026-12-14';
    tap('mpday', YESTERDAY);
    tap('pdish', 'd');
    expect(sheet()).toContain('Log to yesterday’s dinner');
    app.closeSheet();
    tap('plog', 'l');
    expect(log(YESTERDAY)).toHaveLength(1);
    expect(log()).toEqual([]);
    expect(page.message()).toContain('yesterday’s lunch');
  });
});

describe('changing the plan', () => {
  beforeEach(() => startPlan(false));
  it('Swap offers other dishes for that meal, changes that one meal, logs nothing, and can be undone', () => {
    const was = plannedDay(T).map((d) => d!.name);
    tap('pdish', 'd');
    tap('dswap');
    expect(sheet()).toContain('Only the plan changes');
    const other = menu().find((d) => d.slots.includes('d') && d.name !== was[3])!;
    expect(page.html()).not.toContain(`data-k="${was[3]}"`); // never the dish it is already
    tap('ppick', other.name);
    expect(plannedDay(T).map((d) => d!.name)).toEqual([...was.slice(0, 3), other.name]);
    expect(log()).toEqual([]);
    expect(page.message()).toContain('Undo');
    app.runUndo();
    expect(plannedDay(T).map((d) => d!.name)).toEqual(was);
  });
  it('leads back to the dish of the plan once it was swapped, first in the list and named', () => {
    const own = plannedDish(T, 'd')!.name;
    setPlanned(T, 'd', menu().find((d) => d.slots.includes('d') && d.name !== own)!.name);
    tap('pdish', 'd');
    tap('dswap');
    expect(page.html().match(/data-act="ppick" data-k="([^"]+)"/)![1]).toBe(own);
    expect(sheet()).toContain('From the plan');
    expect(page.html().split(`data-k="${own}"`)).toHaveLength(2); // not a second time further down
    tap('ppick', own);
    expect(app.S.mealplan).toEqual({ from: T });
  });
  it('of a sheet left open past midnight is for the new day', () => {
    clock(`${T}T23:30:00`);
    tap('pdish', 'd');
    tap('dswap');
    clock(`${TOMORROW}T07:00:00`);
    for (const f of app.newDay) f(T, true); // the phone lay there all night
    const other = menu().find((d) => d.slots.includes('d') && d.name !== plannedDish(TOMORROW, 'd')!.name)!;
    tap('ppick', other.name);
    expect(plannedDish(TOMORROW, 'd')!.name).toBe(other.name);
    expect(app.S.mealplan!.days![T]).toBeUndefined();
  });
  it('lists what to swap for in the order it says: similar calories, most protein or fewest calories', () => {
    const now = plannedDish(T, 'd')!;
    tap('pdish', 'd');
    tap('dswap');
    const order = () => [...page.html().matchAll(/data-act="ppick" data-k="([^"]+)"/g)].map((m) => menuDish(m[1])!);
    const sorted = (by: (d: ReturnType<typeof menu>[number]) => number) => order().every((d, i, a) => !i || by(a[i - 1]) <= by(d));
    expect(page.html()).toContain('data-act="psort" data-k="near" aria-pressed="true"');
    expect(sorted((d) => Math.abs(d.kcal - now.kcal))).toBe(true);
    tap('psort', 'protein');
    expect(sorted((d) => -d.protein)).toBe(true);
    tap('psort', 'kcal');
    expect(sorted((d) => d.kcal)).toBe(true);
    for (const d of order()) expect(d.slots).toContain('d');
  });
  it('takes a meal out, and puts a dish into an empty one', () => {
    tap('pdish', 'l');
    tap('dremove');
    expect(plannedDish(T, 'l')).toBeNull();
    expect(screen()).toContain('Nothing planned');
    expect(log()).toEqual([]);
    tap('padd', 'l');
    expect(sheet()).toContain('Add a lunch');
    const first = page.html().match(/data-act="ppick" data-k="([^"]+)"/)![1];
    tap('ppick', first);
    expect(plannedDish(T, 'l')!.name).toBe(first);
  });
  it('from Explore puts a dish on the day and meal chosen, in place of what was there, and names both', () => {
    const d = menu().find((x) => x.slots.includes('d') && x.name !== plannedDish(TOMORROW, 'd')!.name)!,
      was = plannedDish(TOMORROW, 'd')!;
    tap('mdish', d.name);
    tap('dplan');
    tap('tpday', TOMORROW);
    tap('tpslot', 'd');
    expect(sheet()).toContain(`In place of ${was.title}`);
    tap('tpsave');
    expect(plannedDish(TOMORROW, 'd')!.name).toBe(d.name);
    expect(page.message()).toContain(`${d.title} is now tomorrow’s dinner, in place of ${was.title}`);
    expect(log()).toEqual([]);
    app.runUndo();
    expect(plannedDish(TOMORROW, 'd')!.name).toBe(was.name);
  });
  it('is not offered in Explore to someone without a plan, or while it is paused', () => {
    // One tap on "Add to my plan" gave someone a plan with a single dish, and Meals opened on it from then on.
    const d = menu().find((x) => x.slots.includes('d'))!,
      offered = () => (tap('mdish', d.name), sheet().includes('Add to my plan'));
    expect(offered()).toBe(true);
    tap('mppause');
    expect(offered()).toBe(false);
    app.S.mealplan = undefined;
    expect(offered()).toBe(false);
    tap('dplan');
    tap('tpsave');
    expect(app.S.mealplan).toBeUndefined();
  });
});

describe('a dish opened from Explore', () => {
  const d = () => menu().find((x) => x.slots.length === 1 && x.slots[0] === 'l')!;
  it('goes to the meal of this time of day, as everything that is logged does, or to one that is chosen', () => {
    tap('mdish', d().name);
    expect(sheet()).toContain('Log to dinner'); // it is 7:40 in the evening
    tap('dslot', 'l');
    expect(sheet()).toContain('Log to lunch');
    tap('dlog');
    expect(log()).toEqual([`l ${d().name}`]);
  });
  it('says when it was logged today, wherever that was', () => {
    tap('mdish', d().name);
    tap('dlog');
    tap('mdish', d().name);
    expect(sheet()).toContain('Logged to dinner');
    tap('dagain');
    expect(log()).toHaveLength(2);
  });
  it('Save keeps a copy among the person’s own meals and takes it back', () => {
    tap('mdish', d().name);
    tap('dsave');
    expect(savedDish(d().name)).toBeDefined();
    expect(sheet()).toContain('Saved');
    tap('dsave');
    expect(savedDish(d().name)).toBeUndefined();
    app.runUndo();
    expect(savedDish(d().name)).toBeDefined();
    expect(log()).toEqual([]);
  });
  it('a copy the person has changed is opened by that button, never deleted by it', () => {
    tap('mdish', d().name);
    tap('dsave');
    const f = savedDish(d().name)!;
    delete f.recipe!.dish; // as the recipe editor leaves it
    f.name = 'Mum’s way';
    tap('mdish', d().name);
    expect(sheet()).toContain('In your meals');
    tap('dsave');
    expect(app.S.myFoods).toEqual([f]);
    expect(sheet()).toContain('Mum’s way');
  });
});

describe('the numbers of the day', () => {
  beforeEach(() => startPlan(false));
  const planned = (date = T) => plannedDay(date).reduce((a, d) => [a[0] + d!.kcal, a[1] + d!.protein], [0, 0]);
  it('tells planned, eaten, left and target apart, and planned food is never eaten food', () => {
    const [k, p] = planned();
    eat(T, 'b', 1430, 94);
    // What is planned stands with the dishes. What was eaten is a sum of its own: target less eaten is left.
    expect(screen()).toContain(`Today Planned: ${fmt(k)} kcal, ${p} g protein`);
    expect(screen()).toContain('From your food log Target Eaten Left Calories 2,240 1,430 810 Protein 156 g 94 g 62 g');
    tap('plog', 'd');
    const d = plannedDish(T, 'd')!;
    expect(screen()).toContain(`Planned: ${fmt(k)} kcal, ${p} g protein`);
    expect(screen()).toContain(`Calories 2,240 ${fmt(1430 + d.kcal)} ${fmt(810 - d.kcal)} Protein 156 g ${94 + d.protein} g`);
  });
  it('says over, not left, once more was eaten than the target, and that the protein is reached', () => {
    eat(T, 'b', 2586, 170);
    expect(screen()).toContain('Calories 2,240 2,586 346 over Protein 156 g 170 g Reached');
  });
  it('says in plain words when the plan is well off the target, and leaves the target alone', () => {
    const [, p] = planned();
    expect(p).toBeLessThan(156 * 0.9);
    expect(screen()).toContain(`This day’s plan has ${156 - p} g less protein than your target.`);
    expect(screen()).not.toMatch(/warning|too little|careful/i);
    expect(app.S.targets).toEqual({ kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 });
  });
  it('says nothing about a small difference, or while a meal is still open', () => {
    const [k, p] = planned();
    app.S.targets.protein = p + 5;
    expect(Math.abs(k - 2240)).toBeGreaterThan(0);
    expect(screen()).not.toContain('than your target');
    app.S.targets.protein = 300;
    expect(screen()).toContain('less protein than your target');
    setPlanned(T, 's', null);
    expect(screen()).not.toContain('than your target');
  });
  it('judge the vitamins of a whole day only: with one dinner planned it said "0 of 20 covered"', () => {
    startPlan(false);
    expect(screen()).toMatch(/Vitamins and minerals \d+ of \d+ covered/);
    setPlanned(T, 's', null);
    expect(screen()).not.toContain('covered');
    startPlan(true);
    setPlanned(T, 'd', menu().find((d) => d.slots.includes('d'))!.name);
    expect(screen()).not.toContain('covered');
  });
  it('of a day to come are only what is planned', () => {
    tap('mpday', TOMORROW);
    const [k, p] = planned(TOMORROW);
    expect(screen()).toContain(`Tomorrow Planned: ${fmt(k)} kcal, ${p} g protein`);
    expect(screen()).not.toMatch(/Eaten|food log/);
  });
});

describe('the days and the week', () => {
  beforeEach(() => startPlan(false));
  const days = () => [...new Set([...meals.vMeals().matchAll(/data-act="mpday" data-k="([\d-]+)"/g)].map((m) => m[1]))];
  it('show seven days from today on, and the week with the dishes of each day', () => {
    expect(days()).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => addDays(T, i)));
    tap('mpweek');
    expect(days()).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => addDays(T, i)));
    expect(screen()).toContain('The next 7 days');
    for (const d of plannedDay(addDays(T, 5))) expect(screen()).toContain(d!.title);
    expect(meals.vMeals()).toContain('href="#shop"'); // the groceries are for these days
    tap('mpday', addDays(T, 5));
    expect(screen()).toContain('Mon 28 Dec');
    expect(screen()).not.toContain('The next 7 days');
  });
  it('begin with yesterday once the plan ran then, for the dinner that was not logged', () => {
    app.S.mealplan!.from = YESTERDAY;
    expect(days()).toEqual([-1, 0, 1, 2, 3, 4, 5].map((i) => addDays(T, i)));
    expect(meals.vMeals()).toMatch(new RegExp(`data-act="mpday" data-k="${T}"[^>]*aria-pressed="true"`));
  });
  it('go four weeks ahead, as far as the app’s dishes go before they come round again, and never back', () => {
    app.S.mealplan!.from = '2026-11-14';
    tap('mpweek');
    const arrow = (n: number) => meals.vMeals().match(new RegExp(`<button class="rbtn" data-act="mpshift" data-k="${n}"[^>]*>`))![0];
    expect(arrow(-1)).toContain('disabled');
    for (let i = 0; i < 9; i++) tap('mpshift', '1');
    expect(arrow(1)).toContain('disabled');
    expect(days().filter((d) => d !== T)).toEqual([21, 22, 23, 24, 25, 26, 27].map((i) => addDays(T, i))); // T: "Back to today"
    expect(screen()).toContain('13 to 19 Jan');
    tap('mpday', addDays(T, 23));
    expect(days()).toEqual([21, 22, 23, 24, 25, 26, 27].map((i) => addDays(T, i)));
    tap('mpweek');
    for (let i = 0; i < 9; i++) tap('mpshift', '-1');
    expect(days()[0]).toBe(T);
    expect(SLOTS).toHaveLength(4);
  });
  it('begin again at today when the date changes, and after leaving Meals', () => {
    tap('mpday', addDays(T, 3));
    clock(`${TOMORROW}T07:00:00`);
    app.dayChanged(T);
    const at = (d: string) => new RegExp(`data-act="mpday" data-k="${d}"[^>]*aria-pressed="true"`);
    expect(meals.vMeals()).toMatch(at(TOMORROW));
    tap('mpday', addDays(T, 3));
    // Groceries belongs to Meals: back from it, the day is still there.
    for (const f of app.leavers) f('meals', 'shop');
    expect(meals.vMeals()).toMatch(at(addDays(T, 3)));
    for (const f of app.leavers) f('meals', 'today');
    expect(meals.vMeals()).toMatch(at(TOMORROW));
  });
  it('Back goes from the week, or another day, to today before it leaves Meals', () => {
    expect(meals.mealsBack()).toBe(false);
    tap('mpday', addDays(T, 3));
    expect(meals.mealsBack()).toBe(true);
    expect(meals.vMeals()).toMatch(new RegExp(`data-act="mpday" data-k="${T}"[^>]*aria-pressed="true"`));
    tap('mpweek');
    expect(meals.mealsBack()).toBe(true);
    expect(screen()).not.toContain('The next 7 days');
    expect(meals.mealsBack()).toBe(false);
  });
});

describe('plan settings', () => {
  beforeEach(() => startPlan(true));
  it('say what fills the meals that are left open, and change it without losing a choice', () => {
    const d = menu().find((x) => x.slots.includes('d'))!;
    setPlanned(T, 'd', d.name);
    tap('mpset');
    expect(sheet()).toContain('Meals you leave open');
    tap('mpfill', 'app');
    expect(plannedDay(T).every(Boolean)).toBe(true);
    expect(plannedDish(T, 'd')!.name).toBe(d.name);
    tap('mpfill', 'own');
    expect(plannedDay(T).map((x) => x?.name ?? null)).toEqual([null, null, null, d.name]);
  });
});

describe('pausing and stopping', () => {
  beforeEach(() => startPlan(false));
  it('a paused plan says so and offers to go on, with every change kept', () => {
    setPlanned(TOMORROW, 'd', null);
    tap('mppause');
    tap('msec', 'plan');
    expect(screen()).toContain('Your plan is paused');
    expect(meals.vMeals()).not.toContain('data-act="plog"');
    tap('mpresume');
    expect(plannedDish(TOMORROW, 'd')).toBeNull();
    expect(plannedDish(TOMORROW, 'l')).not.toBeNull();
  });
  it('stopping takes two taps and leaves the log alone', () => {
    tap('plog', 'd');
    const was = JSON.stringify(app.S.days);
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    tap('mpstop');
    expect(app.S.mealplan).toBeDefined();
    t += 1000;
    tap('mpstop');
    expect(app.S.mealplan).toBeUndefined();
    expect(JSON.stringify(app.S.days)).toBe(was);
    vi.restoreAllMocks();
  });
});
