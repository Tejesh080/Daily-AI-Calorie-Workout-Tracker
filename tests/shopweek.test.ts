import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { cleanShop, defaultState, migrate } from '../src/state';
import { mergeFirst } from '../src/sync/records';
import type { Diet } from '../src/nutrients';

// Which week the grocery list is for. Found on 22 December 2026: a list built on a Sunday still said "this week" on
// Monday, last week's ticks stayed on the new week's list, and after a change to Jain it went on asking for chicken.
const page = standIn();
const app = await import('../src/app');
const { vShop, shopLine, shopSub: sub } = await import('../src/views/shop');
const shopSub = () => sub().replace(/\u00a0/g, ' ');
await import('../src/views/meals');
const { pausePlan, plannedDay, resumePlan, setPlanned, startPlan, stopPlan } = await import('../src/mealplan');
const { findDishes, plannedByDate } = await import('../src/menu');
const { planLine, planShopItems } = await import('../src/data/groceries');
const { addDays } = await import('../src/util');

const start = (day: string, prefs: { diet?: Diet; currency?: 'INR' | 'AUD' } = {}) => {
  vi.useFakeTimers({ now: new Date(`${day}T10:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: prefs.diet ?? 'nonveg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 200, fat: 60, fibre: 30 };
  if (prefs.currency) s.prefs.currency = prefs.currency;
  s.mealplan = { from: '2026-12-01' }; // the app's plan, started by them
  app.setState(s);
};
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`));
const build = () => app.ACT.splan('', {} as never, {} as never);
const words = () => vShop().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const WED = '2026-12-16', THU = '2026-12-17', TUE = '2026-12-22', NEXT = '2026-12-23';
const item = (id: string) => app.S.shop.items.find((i) => i.id === id)!;
const press = (a: string, k = '') => app.ACT[a](k, {} as never, {} as never);
beforeEach(() => start(WED));

describe('the grocery list and its days', () => {
  const lines = () => app.S.shop.items.filter(planLine).map((i) => [i.id, i.qty]);
  const of = (from: string) => planShopItems([0, 1, 2, 3, 4, 5, 6].map((i) => plannedDay(addDays(from, i)).flatMap((d) => (d ? [d.meal] : []))), '', 'nonveg').map((i) => [i.id, i.qty]);
  // My plan showed seven days from today, and the list was for Monday to Sunday: food for days that were over, or that no
  // plan had, and none for half of what My plan showed.
  it('is for the seven days My plan shows on the day it is made, whatever day that is, and names them', () => {
    for (const day of [WED, '2026-12-19', '2026-12-20', '2026-12-21']) {
      start(day);
      build();
      expect(lines(), day).toEqual(of(day));
      expect(app.S.shop.plan!.week).toBe(day);
    }
    start(WED);
    build();
    expect(shopSub()).toBe('For 16 to 22 Dec');
    start('2026-12-29');
    build();
    expect(shopSub()).toBe('For 29 Dec to 4 Jan');
  });
  it('holds nothing for the days before a plan was started', () => {
    stopPlan();
    startPlan(false);
    build();
    expect(lines()).toEqual(of(WED));
  });
  it('is right until its last day is over, and then says so', () => {
    build();
    on(TUE);
    expect(shopSub()).toBe('For 16 to 22 Dec');
    expect(words()).not.toMatch(/has changed|was for/);
    on(NEXT);
    expect(shopSub()).toBe('From your meal plan');
    expect(words()).toContain('This list was for 16 to 22 Dec');
    expect(vShop()).toMatch(/<button class="btn" data-act="splan">List the next 7 days/);
    expect(shopLine()).toBe('Time for a new list');
    build();
    expect(shopSub()).toBe('For 23 to 29 Dec');
  });
  it('a new list starts with nothing ticked, but the ticks on the person\'s own items stay', () => {
    build();
    app.S.shop.items.push({ id: 'i-1', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 });
    for (const i of app.S.shop.items) app.S.shop.have[i.id] = 1;
    on(THU); // the button at the foot of a list that is right: seven days from today on
    expect(vShop()).toContain('List the next 7 days');
    build();
    expect(shopSub()).toBe('For 17 to 23 Dec');
    expect(app.S.shop.have).toEqual({ 'i-1': 1 });
  });
  it('made again on the same day keeps what was bought', () => {
    build();
    app.S.shop.have['plan-rice'] = 1;
    build();
    expect(app.S.shop.have).toEqual({ 'plan-rice': 1 });
  });
  it('an update can be undone, ticks, prices and days included', () => {
    build();
    app.S.shop.have['plan-rice'] = 1;
    const was = structuredClone(app.S.shop);
    on(NEXT);
    build();
    expect(app.S.shop).not.toEqual(was);
    app.runUndo();
    expect(app.S.shop).toEqual(was);
  });
  it('a price typed for something that leaves the list is there when it comes back', () => {
    build();
    const priced = app.S.shop.items.map((i) => i.id);
    for (const i of app.S.shop.items) Object.assign(i, { pack: 123, checked: WED });
    for (const d of ['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13']) {
      on(d);
      build();
      for (const i of app.S.shop.items) if (priced.includes(i.id)) expect(i.pack, `${d} ${i.id}`).toBe(123);
    }
  });
  it('can be built with prices in dollars too', () => {
    start(WED, { currency: 'AUD' });
    expect(vShop()).toContain('Make my list');
    build();
    expect(vShop()).not.toContain('$');
  });
  it('one made before this version says only what is known, and offers a new one', () => {
    // Made for a calendar week, from the plan everyone had: nothing says what was on it.
    for (const plan of [undefined, { week: '2026-12-14', diet: 'nonveg' as const, kcal: 2000 }]) {
      build();
      app.S.shop.plan = plan;
      expect(words()).toContain('This list may be from an earlier week');
      expect(vShop()).toContain('List the next 7 days');
      expect(shopLine()).toBe('May be from an earlier week');
      build();
      expect(shopLine()).toMatch(/bought$/);
    }
  });
  void page;
});

describe('a plan that changes after the list was made', () => {
  const TOFU = () => findDishes('tofu')[0].name;
  it('is told by the list, which is updated for the same days', () => {
    build();
    setPlanned('2026-12-18', 'd', TOFU());
    expect(words()).toContain('Your plan has changed since this list was made');
    on(THU);
    press('splan', 'same');
    expect(shopSub()).toBe('For 16 to 22 Dec');
    expect(words()).not.toContain('has changed');
    // Putting the app's own dish back is a change too.
    setPlanned('2026-12-18', 'd', plannedByDate('2026-12-18', 'd')!.name);
    expect(words()).toContain('Your plan has changed since this list was made');
  });
  it('does not mind a change on another day', () => {
    build();
    setPlanned(NEXT, 'd', TOFU());
    expect(shopSub()).toBe('For 16 to 22 Dec');
    expect(words()).not.toContain('has changed');
  });
  it('keeps the ticks of what is enough, and takes away those of what more is needed of', () => {
    // It said "All bought" though 350 g of tofu were still to buy.
    build();
    for (const i of app.S.shop.items) app.S.shop.have[i.id] = 1;
    const was = Object.fromEntries(app.S.shop.items.map((i) => [i.id, i.use]));
    for (const d of ['2026-12-18', '2026-12-19']) setPlanned(d, 'd', TOFU());
    expect(words()).toContain('What you need more of loses its tick');
    press('splan', 'same');
    const more = app.S.shop.items.filter((i) => i.use > (was[i.id] ?? 0)).map((i) => i.id);
    expect(more).toContain('plan-tofu');
    expect(app.S.shop.items.filter((i) => !app.S.shop.have[i.id]).map((i) => i.id)).toEqual(more);
    expect(shopLine()).not.toBe('All bought');
  });
  it('says so when the diet or the calories changed, and drops what no longer belongs', () => {
    build();
    app.S.shop.have['plan-chicken'] = 1;
    app.S.profile!.diet = 'jain';
    expect(words()).toContain('Your plan has changed since this list was made');
    press('splan', 'same');
    expect(words()).not.toContain('has changed');
    expect(app.S.shop.items.some((i) => /chicken|egg|fish|mutton/i.test(i.name))).toBe(false);
    expect(app.S.shop.have).toEqual({});
    app.S.targets.kcal = 1700;
    expect(words()).toContain('Your plan has changed since this list was made');
  });
  it('is not said to have changed by closing and opening the app', () => {
    // The changes are kept in the order they were made, and come back in the order of the day.
    setPlanned('2026-12-18', 'd', TOFU());
    setPlanned('2026-12-18', 'b', null);
    build();
    const again = migrate(JSON.parse(JSON.stringify(app.S)));
    app.setState(again);
    expect(words()).not.toContain('has changed');
    expect(shopSub()).toBe('For 16 to 22 Dec');
  });
});

// Stage 2 of the new Meals, 25 December 2026: the plan is the person's own to start, change, pause and stop.
describe('the grocery list and the plan the person follows', () => {
  it('is made from what is planned: the foods of a swapped dish, and none for an empty meal', () => {
    build();
    const use = (id: string) => item(id)?.use ?? 0,
      was = [use('plan-tofu'), use('plan-rice')];
    for (let i = 0; i < 7; i++) {
      setPlanned(addDays(WED, i), 'd', findDishes('tofu')[0].name);
      setPlanned(addDays(WED, i), 'l', null);
    }
    build();
    expect(use('plan-tofu')).toBeGreaterThan(was[0]);
    expect(use('plan-rice')).toBeLessThan(was[1]);
  });
  it('without a plan offers no list to make, and calls none out of date', () => {
    stopPlan();
    expect(vShop()).not.toContain('data-act="splan"');
    expect(words()).toContain('Start a meal plan to list its groceries here, or add what you need below.');
    expect(vShop()).toContain('data-act="openplan"');
    expect(app.ACT.openplan).toBeTypeOf('function');
    expect(shopLine()).toBe('Nothing on the list yet');
    expect(shopSub()).toBe('Your own list');
    // A list from when there was a plan stays as it is, prices and ticks included.
    startPlan(false);
    build();
    app.S.shop.have['plan-rice'] = 1;
    const was = structuredClone(app.S.shop);
    stopPlan();
    on('2027-02-10');
    expect(vShop()).toContain('data-k="plan-rice"');
    for (const w of ['has changed', 'This list was for', 'earlier week', 'data-act="splan"']) expect(vShop(), w).not.toContain(w);
    expect(shopLine()).toMatch(/^1 of \d+ bought$/);
    expect(shopSub()).toBe('From a meal plan');
    expect(app.S.shop).toEqual(was);
  });
  it('without a plan the lines it left can go in one tap, with an Undo, and their prices are kept', () => {
    build();
    app.S.shop.items.push({ id: 'i-1', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 });
    app.S.shop.have = { 'plan-rice': 1, 'i-1': 1 };
    Object.assign(item('plan-rice'), { pack: 90, checked: WED });
    expect(vShop()).not.toContain('data-act="splanoff"');
    stopPlan();
    expect(words()).toContain('Remove the plan’s items');
    const was = structuredClone(app.S.shop);
    press('splanoff');
    expect(app.S.shop.items.map((i) => i.id)).toEqual(['i-1']);
    expect(app.S.shop.have).toEqual({ 'i-1': 1 });
    expect(app.S.shop.kept!.map((i) => [i.id, i.pack])).toContainEqual(['plan-rice', 90]);
    expect(vShop()).not.toContain('data-act="splanoff"');
    app.runUndo();
    expect(app.S.shop).toEqual(was);
  });
  it('waits while the plan is paused, and goes on after it', () => {
    build();
    pausePlan();
    expect(vShop()).not.toContain('data-act="splan"');
    expect(vShop()).not.toContain('data-act="splanoff"'); // it will be back
    resumePlan();
    expect(shopSub()).toBe('For 16 to 22 Dec');
    expect(vShop()).toContain('data-act="splan"');
  });
  it('of a plan that began empty holds what was put into it, and says so while that is nothing', () => {
    stopPlan();
    startPlan(true);
    expect(words()).toContain('Nothing is planned for the next 7 days.');
    expect(vShop()).not.toContain('data-act="splan"');
    setPlanned('2026-12-18', 'd', findDishes('tofu')[0].name);
    expect(vShop()).toContain('Make my list');
    build();
    expect(app.S.shop.items.map((i) => i.id)).toContain('plan-tofu');
    // Emptied again: an update would take every line away and say "Updated". Tonight's dinner is still to be bought.
    setPlanned('2026-12-18', 'd', null);
    expect(vShop()).not.toContain('data-act="splan"');
    expect(vShop()).toContain('data-k="plan-tofu"');
    on(NEXT);
    expect(vShop()).not.toContain('data-act="splan"');
  });
  it('keeps what it was made for through a backup', () => {
    setPlanned('2026-12-18', 'd', findDishes('tofu')[0].name);
    build();
    app.S.shop = cleanShop(JSON.parse(JSON.stringify(app.S.shop)));
    expect(shopSub()).toBe('For 16 to 22 Dec');
    expect(words()).not.toContain('has changed');
  });
});

describe('the new parts of the saved list', () => {
  it('are kept when they can be read and left out when not', () => {
    const plan = { week: '2026-12-14', diet: 'veg', kcal: 2000 };
    const line = { id: 'plan-rice', name: 'Rice', qty: '1 kg', store: '', product: '', pack: 60, use: 1, checked: '2026-12-21' };
    expect(cleanShop({ items: [], have: {}, plan, kept: [line, null, 5] })).toMatchObject({ plan, kept: [line] });
    for (const bad of [null, 5, [], { week: 'x', diet: 'veg', kcal: 1 }, { week: '2026-12-14', diet: 'meat', kcal: 1 }, { week: '2026-12-14', diet: 'veg', kcal: 'x' }]) expect(cleanShop({ items: [], have: {}, plan: bad, kept: bad }).plan).toBeUndefined();
    expect('kept' in cleanShop({ items: [], have: {}, kept: 'x' })).toBe(false);
  });
  it('a first sign-in keeps the prices of both', () => {
    const line = (id: string, pack: number) => ({ id, name: id, qty: '', store: '', product: '', pack, use: 1, checked: '2026-12-21' });
    const s = defaultState();
    s.shop.kept = [line('plan-mutton', 750), line('plan-fish', 300)];
    expect(mergeFirst(s, 'shop', 'shop', { items: [], have: {}, kept: [line('plan-fish', 280)] }).kept).toEqual([line('plan-fish', 280), line('plan-mutton', 750)]);
  });
});

describe('the price of a line from the plan', () => {
  const save = (id: string, qty: string, price: string) => {
    const i = app.S.shop.items.find((x) => x.id === id)!;
    const v: Record<string, string> = { name: i.name, store: i.store, product: i.product, qty, pack: price, use: String(i.use) }; // the boxes, and the hidden one
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
    app.FORMS.shopitem({ dataset: { k: id } } as never);
  };
  it('is for the amount typed for it, not for what the plan had', () => {
    build();
    save('plan-milk', '2 L', '55');
    expect(words()).toContain('₹110');
    expect(shopLine()).toContain('About ₹110 a week');
    save('plan-milk', '500 ml', '55');
    expect(words()).toContain('₹28');
  });
  it('stays with the plan when the amount is in words of their own', () => {
    build();
    const was = app.S.shop.items.find((x) => x.id === 'plan-rice')!.use;
    save('plan-rice', '1 small bag', '100');
    expect(app.S.shop.items.find((x) => x.id === 'plan-rice')).toMatchObject({ qty: '1 small bag', use: was });
  });
});
