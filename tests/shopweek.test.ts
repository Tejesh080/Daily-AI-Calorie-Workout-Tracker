import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { cleanShop, defaultState } from '../src/state';
import { mergeFirst } from '../src/sync/records';
import type { Diet } from '../src/nutrients';

// Which week the grocery list is for. Found on 22 December 2026: a list built on a Sunday still said "this week" on
// Monday, last week's ticks stayed on the new week's list, and after a change to Jain it went on asking for chicken.
const page = standIn();
const app = await import('../src/app');
const { vShop, shopLine } = await import('../src/views/shop');

const start = (day: string, prefs: { diet?: Diet; currency?: 'INR' | 'AUD' } = {}) => {
  vi.useFakeTimers({ now: new Date(`${day}T10:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: prefs.diet ?? 'nonveg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 200, fat: 60, fibre: 30 };
  if (prefs.currency) s.prefs.currency = prefs.currency;
  app.setState(s);
};
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`));
const build = () => app.ACT.splan('', {} as never, {} as never);
const words = () => vShop().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const WED = '2026-12-16', SUN = '2026-12-20', MON = '2026-12-21', TUE = '2026-12-22';
beforeEach(() => start(WED));

describe('the grocery list and its week', () => {
  it('says this week only when it is', () => {
    build();
    expect(words()).toContain("Amounts for this week's meal plan");
    on(MON);
    expect(words()).not.toContain("this week's meal plan.");
    expect(words()).toContain('This list is for the week of 14 Dec');
    expect(vShop()).toMatch(/<button class="btn" data-act="splan">Update for this week/);
    expect(shopLine()).toBe('New week: update your list');
  });
  it('on a Sunday it is for the week ahead, as the prep list is, and still right on Monday', () => {
    on(SUN);
    build();
    expect(words()).toContain("Amounts for next week's meal plan");
    const sunday = structuredClone(app.S.shop.items);
    on(MON);
    expect(words()).toContain("Amounts for this week's meal plan");
    build();
    expect(app.S.shop.items).toEqual(sunday);
  });
  it('a new week starts with nothing ticked, but the ticks on the person\'s own items stay', () => {
    build();
    app.S.shop.items.push({ id: 'i-1', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 });
    for (const i of app.S.shop.items) app.S.shop.have[i.id] = 1;
    on(TUE);
    build();
    expect(app.S.shop.have).toEqual({ 'i-1': 1 });
  });
  it('updating in the same week keeps what was got', () => {
    build();
    app.S.shop.have['plan-rice'] = 1;
    build();
    expect(app.S.shop.have).toEqual({ 'plan-rice': 1 });
  });
  it('says so when the diet or the calories changed, and drops what no longer belongs', () => {
    build();
    app.S.shop.have['plan-chicken'] = 1;
    app.S.profile!.diet = 'jain';
    expect(words()).toContain('Your plan has changed since this list was made');
    build();
    expect(words()).toContain("Amounts for this week's meal plan");
    expect(app.S.shop.items.some((i) => /chicken|egg|fish|mutton/i.test(i.name))).toBe(false);
    expect(app.S.shop.have).toEqual({});
    app.S.targets.kcal = 1700;
    expect(words()).toContain('Your plan has changed since this list was made');
  });
  it('an update can be undone, ticks, prices and week included', () => {
    build();
    app.S.shop.have['plan-rice'] = 1;
    const was = structuredClone(app.S.shop);
    on(TUE);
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
    expect(vShop()).toContain('Build my list');
    build();
    expect(vShop()).not.toContain('$');
  });
  it('a list from before this was written down offers this week, without saying which week it is', () => {
    build();
    delete app.S.shop.plan;
    expect(words()).toContain('This list may be from an earlier week');
    expect(vShop()).toContain('Update for this week');
  });
  void page;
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

describe('a list made by a version that did not note its week', () => {
  it('is not called an old one: the card on Meals says only what is known, as the list does', () => {
    build();
    delete app.S.shop.plan;
    expect(shopLine()).toBe('May be from an earlier week');
    expect(words()).toContain('This list may be from an earlier week');
    build();
    expect(shopLine()).toMatch(/got$/);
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
