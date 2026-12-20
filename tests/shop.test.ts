import { describe, expect, it, vi } from 'vitest';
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
  setState(s);
  const { vShop } = await import('../src/views/shop');
  return vShop();
}

describe('Shop text', () => {
  it('writes the amount and product with a dot, not "from"', async () => {
    const html = await render([item('plan-paneer')], []);
    expect(html).toContain('550 g · Malai paneer, 200 g packs');
    expect(html).not.toContain(' from Malai');
  });
  it('says bought, offers Untick all, and gives the price tip once', async () => {
    const html = await render([item('plan-a'), item('plan-b')], ['plan-a']);
    expect(html).toContain('1 of 2 bought');
    expect(html).toContain('Untick all');
    expect(html).toContain('Typical Nov 2026 prices. Tap a price to change it.');
    expect(html).not.toContain('Prices change weekly');
    expect(html).not.toContain('in the bag');
    expect(html).not.toContain('New week: clear ticks');
  });
  it('has one short card when the list is empty', async () => {
    const html = await render([], []);
    expect(html).toContain('Shopping list from your meal plan');
    expect(html).toContain('A week of groceries for your veg plan, with typical prices you can change.');
    expect(html).toContain('Add an item');
    expect(html).not.toContain('Add your own item');
    expect(html).not.toContain('Your weekly groceries');
    expect(html).not.toContain('Build this week');
  });
});

describe('Best protein per dollar table', () => {
  it('labels every number in every row so it reads at phone width', async () => {
    const s = defaultState();
    s.prefs.currency = 'AUD';
    setState(s);
    const { vShop } = await import('../src/views/shop');
    const html = vShop();
    const body = html.slice(html.indexOf('<table class="stack">'), html.indexOf('</table>'));
    const rows = body.split('<tbody>')[1].split('</tr>').filter((r) => r.includes('<td'));
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) {
      const cells = r.split('<td').slice(1);
      expect(cells).toHaveLength(5);
      expect(cells[1]).toContain('data-l="g per $1"');
      expect(cells[2]).toContain('data-l="$ per 30 g"');
      expect(cells[3]).toContain('data-l="% kcal protein"');
      expect(cells[4]).toContain('data-l="Why"');
      expect(cells[0]).toContain('class="h"');
    }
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
  it('lists only what is still to buy, under the store headings', async () => {
    const t = await text(
      [item('a', { name: 'Paneer', qty: '550 g' }), item('b', { name: 'Dal', qty: '1 kg', store: 'Supermarket' }), item('c', { name: 'Rice', qty: '2 kg' })],
      ['c'],
    );
    expect(t.split('\n')[0]).toBe('Shopping list');
    expect(t).toContain('Local kirana\n- Paneer, 550 g');
    expect(t).toContain('Supermarket\n- Dal, 1 kg');
    expect(t).not.toContain('Rice');
    expect(t).toMatch(/About .* a week$/);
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
  it('has a card on Meals with the week\'s cost and how much is bought, and Shop leads back to Meals', async () => {
    await render([item('plan-a'), item('plan-b')], ['plan-a']);
    const { shopLine } = await import('../src/views/shop');
    expect(shopLine()).toMatch(/^₹[\d,]+ a week · 1 of 2 bought$/);
    await render([item('plan-a')], ['plan-a']);
    expect(shopLine()).toMatch(/everything bought$/);
    await render([], []);
    expect(shopLine()).toBe('Build it from your meal plan');
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/views/meals.ts', 'utf8')).toMatch(/<a class="card shopln" href="#shop">[^`]*Shopping list[^`]*shopLine\(\)/);
    expect(readFileSync('src/views/shop.ts', 'utf8')).toMatch(/extra: `<a class="pill glass back" href="#meals">\$\{backSvg\}Meals<\/a>`/);
    // and Shop is no longer a tab of its own
    expect(readFileSync('index.html', 'utf8')).not.toContain('href="#shop"');
  });
});
