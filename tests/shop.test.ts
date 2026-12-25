import { beforeAll, describe, expect, it, vi } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import type { ShopItem } from '../src/data/shop';

vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'render' || k === 'save' || k === 'toast' ? none : t[k as string]) });
});

const item = (id: string, over: Partial<ShopItem> = {}): ShopItem => ({ id, name: id, store: 'Local kirana', qty: '550 g', product: 'Malai paneer, 200 g packs', pack: 100, use: 1, ...over });

async function render(items: ShopItem[], have: string[], profile = true) {
  const s = defaultState();
  s.prefs.currency = 'INR';
  if (profile) s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.shop.items = items;
  s.shop.have = Object.fromEntries(have.map((h) => [h, 1 as const]));
  s.mealplan = { from: '2026-12-01' }; // the plan they follow
  setState(s);
  const { planDishes, vShop } = await import('../src/views/shop');
  s.shop.plan = { week: '2026-12-16', diet: 'veg', kcal: s.targets.kcal, dishes: planDishes('2026-12-16') }; // made today
  return vShop();
}
beforeAll(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 16, 10), toFake: ['Date'] });
  return () => vi.useRealTimers();
});

describe('Shop text', () => {
  it('has the amount to buy in a column of its own, and what kind to buy under the name', async () => {
    const html = await render([item('plan-paneer', { name: 'Paneer' })], []);
    expect(html).toContain('<b>Paneer</b><small>Malai paneer, 200\u00a0g packs</small>');
    expect(html).toMatch(/data-act="sedit" data-k="plan-paneer"[^>]*><span class="sr">Change Paneer: <\/span><b class="num">550\u00a0g<\/b>/);
    expect(html).not.toContain(' · ');
  });
  it('shows what a line costs, not its price for a pack a second time', async () => {
    const html = await render([item('i-1', { name: 'Soap', qty: '1', product: '', pack: 40, checked: '2026-12-16' })], []);
    expect(html.match(/₹40/g)).toHaveLength(2); // the week's total and the line
  });
  it('is one card for each kind of food, with its name in the card and nothing counted beside it', async () => {
    const html = await render([item('plan-toor', { name: 'Dal' }), item('plan-veg', { name: 'Vegetables' }), item('plan-fruit', { name: 'Fruit' })], []);
    expect(html).toMatch(/<div class="card store"><h2>Dal, beans and soya<\/h2><ul class="sil"><li class="si /);
    // "Fruit" stood over a single line called "Fruit"
    expect(html.match(/<h2>[^<]+<\/h2>/g)).toEqual(['<h2>Dal, beans and soya</h2>', '<h2>Fruit and vegetables</h2>']);
  });
  it('says how many are bought, offers Untick all, and shows no guessed prices', async () => {
    const html = await render([item('plan-a'), item('plan-b')], ['plan-a']);
    expect(html).toContain('<b class="num">1</b><span>of 2 bought</span>');
    expect(html).toContain('aria-label="Bought plan-a"');
    expect(html).toContain('Untick all');
    // The header says which days it is for; the list needs no second line about it, and starts right away.
    const { shopSub } = await import('../src/views/shop');
    expect(shopSub()).toBe('For 16 to 22\u00a0Dec');
    expect(html).not.toContain('Amounts for');
    expect(html.indexOf('data-act="splan"')).toBeGreaterThan(html.lastIndexOf('class="si '));
    expect(html).not.toContain('Typical Nov 2026 prices');
    // the template price of each line is never shown: every row asks for the person's own
    expect(html.match(/<small class="ask">Add price<\/small>/g)).toHaveLength(2);
    expect(html).toContain('Tap Add price on an item to see what your week costs.');
    expect(html).not.toContain('Prices change weekly');
    expect(html).not.toContain('in the bag');
    expect(html).not.toContain('New week: clear ticks');
  });
  it('has one short card when the list is empty', async () => {
    const html = await render([], []);
    expect(html).toContain('A week of groceries for your veg plan, in amounts you can buy.');
    expect(html).toContain('Add an item');
    expect(html).not.toContain('Add your own item');
    expect(html).not.toContain('Your weekly groceries');
    expect(html).not.toContain('Build this week');
  });
});

describe('only the person\'s own prices', () => {
  it('adds up and shows only prices the person typed, never the template ones', async () => {
    const html = await render([item('plan-a', { checked: '2026-12-21' }), item('plan-b')], []);
    // plan-a: 100 a pack, 1 a week, priced by the person; plan-b: the template's guess, left out
    expect(html).toContain('About ₹100 a week from the price you added.');
    expect(html.match(/<small class="ask">Add price<\/small>/g)).toHaveLength(1);
  });
  // Found on 22 December 2026: with one price out of 36 the card on Meals said "About ₹40 a week", as if the week cost that.
  it('says on the card on Meals that a cost is only from the prices added, until every item has one', async () => {
    const priced = { checked: '2026-12-21' };
    const { shopLine } = await import('../src/views/shop');
    await render([item('plan-a', priced), item('plan-b')], []);
    expect(shopLine()).toBe('About ₹100 a week from the price you added, 0 of 2 bought');
    await render([item('plan-a', priced), item('plan-b', priced), item('plan-c')], ['plan-c']);
    expect(shopLine()).toBe('About ₹200 a week from the 2 prices you added, 1 of 3 bought');
    await render([item('plan-a', priced), item('plan-b', priced)], ['plan-a', 'plan-b']);
    expect(shopLine()).toBe('About ₹200 a week, all bought');
  });
  it('sends the list with the cost of what is on it, and says when some of it has no price', async () => {
    const priced = { checked: '2026-12-21' };
    const { shopText } = await import('../src/views/shop');
    await render([item('plan-a', priced), item('plan-b')], []);
    expect(shopText()).toMatch(/\n\nAbout ₹100 for the item with a price$/);
    await render([item('plan-a', priced), item('plan-b', priced), item('plan-c')], []);
    expect(shopText()).toMatch(/\n\nAbout ₹200 for the 2 items with a price$/);
    // What is bought is not on the list that is sent, so its price is not in the sum either.
    await render([item('plan-a', priced), item('plan-b', priced), item('plan-c')], ['plan-a', 'plan-c']);
    expect(shopText()).toMatch(/- plan-b, 550 g\n\nAbout ₹100 in total$/);
    await render([item('plan-a', priced), item('plan-b')], ['plan-a']);
    expect(shopText()).toMatch(/- plan-b, 550 g$/);
  });
  it('drops the Adelaide-only tables and the starter list reset', async () => {
    const s = defaultState();
    s.prefs.currency = 'AUD';
    setState(s);
    const { vShop } = await import('../src/views/shop');
    const html = vShop();
    for (const gone of ['Best protein per dollar', 'Hardcore trim', 'Trim swaps', 'sreset', 'starter list']) expect(html, gone).not.toContain(gone);
  });
});

describe('the price editor', () => {
  it('has a Cancel that closes it and changes nothing', async () => {
    const { ACT, S } = await import('../src/app');
    const { vShop } = await import('../src/views/shop');
    const el = {} as HTMLElement,
      ev = {} as Event;
    await render([item('plan-a', { checked: '2026-12-21' })], []);
    const before = JSON.stringify(S.shop);
    ACT.sedit('plan-a', el, ev);
    const form = vShop().match(/<form class="edit"[\s\S]*?<\/form>/)![0];
    const cancel = form.match(/<button type="button" class="ghost" data-act="(\w+)" data-k="([^"]*)">Cancel<\/button>/);
    expect(cancel).not.toBeNull();
    ACT[cancel![1]](cancel![2], el, ev);
    expect(vShop()).not.toContain('<form class="edit"');
    expect(JSON.stringify(S.shop)).toBe(before);
    // Save is still the wide one: it takes the room Cancel leaves
    const { readFileSync } = await import('node:fs');
    expect(form).toContain('<div class="row"><button class="btn">Save</button>');
    expect(readFileSync('src/styles.css', 'utf8')).toMatch(/\n\.edit>\.row>\.btn\{flex:1\}/);
  });
});

describe('One-line add', () => {
  it('shows a one-line form beside Add, and rows still open the editor', async () => {
    const html = await render([item('plan-a')], []);
    expect(html).toContain('data-form="shopquick"');
    expect(html).toContain('placeholder="Add an item"');
    expect(html).not.toContain('data-act="sadd"');
    expect(html).toContain('data-act="sedit" data-k="plan-a"');
  });
  it('adds a named item with no price, and the totals stay as they were', async () => {
    vi.stubGlobal('CSS', { escape: (x: string) => x });
    vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
    vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => null, getElementById: () => null });
    await render([item('plan-a')], []);
    const { quickAdd, vShop } = await import('../src/views/shop');
    const { S } = await import('../src/app');
    const { weeklyCost } = await import('../src/data/shop');
    const before = S.shop.items.reduce((n, i) => n + weeklyCost(i), 0);
    expect(quickAdd('  Eggs, 12 ')).toBe(true);
    const it = S.shop.items[S.shop.items.length - 1];
    expect(it.name).toBe('Eggs, 12');
    expect(it.pack).toBe(0);
    expect(weeklyCost(it)).toBe(0);
    expect(S.shop.items.reduce((n, i) => n + weeklyCost(i), 0)).toBe(before);
    const html = vShop();
    expect(html).toContain('Eggs, 12');
    expect(html).toContain('Add price');
  });
  it('adds nothing for an empty or blank name', async () => {
    await render([item('plan-a')], []);
    const { quickAdd } = await import('../src/views/shop');
    const { S } = await import('../src/app');
    expect(quickAdd('')).toBe(false);
    expect(quickAdd('   ')).toBe(false);
    expect(S.shop.items.length).toBe(1);
  });
});

describe('Send list', () => {
  async function text(items: ShopItem[], have: string[]) {
    await render(items, have);
    const { shopText } = await import('../src/views/shop');
    return shopText();
  }
  it('lists only what is still to get, under kitchen headings, with no store and no guessed total', async () => {
    const t = await text(
      [item('plan-paneer', { name: 'Paneer', qty: '550 g' }), item('plan-toor', { name: 'Dal', qty: '1 kg', store: 'Supermarket' }), item('plan-rice', { name: 'Rice', qty: '2 kg' }), item('i-x', { name: 'Soap', qty: '' })],
      ['plan-rice'],
    );
    expect(t.split('\n')[0]).toBe('Groceries');
    expect(t).toContain('Dal, beans and soya\n- Dal, 1 kg');
    expect(t).toContain('Dairy, eggs and tofu\n- Paneer, 550 g');
    expect(t).toContain('Your items\n- Soap');
    expect(t.indexOf('Dal, beans and soya')).toBeLessThan(t.indexOf('Dairy, eggs and tofu'));
    expect(t).not.toContain('Rice');
    expect(t).not.toContain('Supermarket');
    expect(t).not.toMatch(/a week/);
  });
  it('lists everything when every item is ticked, as plain text', async () => {
    const t = await text([item('a', { name: 'Tom & Jerry <b>', qty: '' }), item('b', { name: 'Dal' })], ['a', 'b']);
    expect(t).toContain('- Tom & Jerry <b>');
    expect(t).toContain('- Dal, 550 g');
  });
  it('shows the button only with a list, as an outline button', async () => {
    const withList = await render([item('a')], []);
    expect(withList).toMatch(/<button class="ghost" data-act="sshare"[^>]*>[\s\S]*Send list/);
    expect(withList).not.toMatch(/class="btn[^"]*"[^>]*data-act="sshare"/);
    const none = await render([], []);
    expect(none).not.toContain('sshare');
  });
});

describe('the shopping list lives in Meals', () => {
  it('has a Groceries card on Meals with how much is bought, and Groceries leads back to Meals', async () => {
    await render([item('plan-a'), item('plan-b')], ['plan-a']);
    const { shopLine } = await import('../src/views/shop');
    expect(shopLine()).toBe('1 of 2 bought');
    await render([item('plan-a')], ['plan-a']);
    expect(shopLine()).toBe('All bought');
    await render([item('plan-a')], []);
    expect(shopLine()).toBe('0 of 1 bought');
    await render([], []);
    expect(shopLine()).toBe('Make a list from your meal plan');
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/views/myplan.ts', 'utf8')).toMatch(/<a class="card shopln" href="#shop">[^`]*Groceries[^`]*shopLine\(\)/);
    expect(readFileSync('src/views/shop.ts', 'utf8')).toMatch(/extra: `<a class="pill glass back" href="#meals">\$\{backSvg\}<span class="sr">Back to <\/span>Meals<\/a>`/);
    // and Shop is no longer a tab of its own
    expect(readFileSync('index.html', 'utf8')).not.toContain('href="#shop"');
  });
});
