import { describe, expect, it } from 'vitest';
import { INDIAN_PLANS, PLAN_FOODS, scalePlanDay } from '../src/data/plan';
import { GROCERIES, mergePlanItems, partsFor, planShopItems, qtyText, weekUnits, weeklyGrams } from '../src/data/groceries';
import { weeklyCost, type ShopItem } from '../src/data/shop';
import type { Diet } from '../src/nutrients';

const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain'];
const week = (diet: Diet, kcal = 2000, w = 0) => INDIAN_PLANS[diet].slice(w * 7, w * 7 + 7).map((d) => scalePlanDay(d, kcal, 'INR'));

describe('plan to groceries', () => {
  it('turns every food in every Indian plan into something you can buy, not a guess', () => {
    const ids = new Set(DIETS.flatMap((d) => INDIAN_PLANS[d].flat().flatMap((m) => m.items.map(([id]) => String(id)))));
    const unmatched = [...ids].filter((id) => {
      const p = partsFor(id);
      return p.length === 1 && p[0][0] === 'veg' && p[0][1] === 1;
    });
    expect(unmatched.map((id) => PLAN_FOODS[id]?.l)).toEqual([]);
    for (const id of ids) for (const [gid] of partsFor(id)) expect(GROCERIES[gid], gid).toBeDefined();
  });

  it('keeps Jain lists free of eggs, meat and fish, and veg lists free of eggs', () => {
    for (const d of ['veg', 'jain'] as Diet[]) {
      const gr = weeklyGrams(week(d));
      expect(gr.get('eggs') ?? 0, d).toBe(0);
      expect(gr.get('chicken') ?? 0, d).toBe(0);
      expect(gr.get('fish') ?? 0, d).toBe(0);
    }
    expect(weeklyGrams(week('nonveg')).get('chicken')).toBeGreaterThan(0);
  });

  it('never suggests onion, garlic or roots on a Jain list', () => {
    // What a line asks you to buy, leaving out a note of what not to buy, such as "(no onion or roots)".
    const says = (i: ShopItem) => `${i.name} ${i.product}`.replace(/\(no [^)]*\)/g, '');
    const ROOTS = /onion|garlic|potato|aloo|carrot|beetroot|radish|ginger/i;
    const jain = planShopItems(week('jain'), '', 'jain');
    expect(jain.filter((i) => ROOTS.test(says(i))).map(says)).toEqual([]);
    expect(jain.find((i) => i.id === 'plan-veg')!.product).toMatch(/no onion or roots/);
    for (const d of ['veg', 'egg', 'nonveg'] as Diet[]) expect(planShopItems(week(d), '', d).find((i) => i.id === 'plan-veg')!.product, d).toMatch(/onion/i);
  });

  it('gives a Jain list built before the fix the Jain vegetables on update, but keeps a product the person typed', () => {
    const old = planShopItems(week('jain'), '', 'jain').map((i) => (i.id === 'plan-veg' ? { ...i, product: 'Onion, tomato, greens, seasonal sabzi' } : i));
    const veg = (items: ShopItem[]) => items.find((i) => i.id === 'plan-veg')!.product;
    expect(veg(mergePlanItems(old, planShopItems(week('jain'), '', 'jain')))).toMatch(/no onion or roots/);
    const typed = old.map((i) => (i.id === 'plan-veg' ? { ...i, product: 'Mandi sabzi mix' } : i));
    expect(veg(mergePlanItems(typed, planShopItems(week('jain'), '', 'jain')))).toBe('Mandi sabzi mix');
    // Moving from Jain to another plan brings the usual vegetables back.
    expect(veg(mergePlanItems(planShopItems(week('jain'), '', 'jain'), planShopItems(week('veg'), '', 'veg')))).toMatch(/^Onion/);
  });

  it('turns cooked staples back into raw amounts', () => {
    expect(partsFor('i-ASC096')).toEqual([['atta', 0.75], ['oil', 0.02]]); // roti
    expect(partsFor('i-ASC113')[0]).toEqual(['rice', 0.35]); // boiled rice
    expect(partsFor('172421')[0]).toEqual(['toor', 0.3]); // cooked dal
  });

  it('gives a believable weekly bill for one person', () => {
    for (const d of DIETS) {
      const items = planShopItems(week(d, 2200), '2026-11-26', d);
      const total = items.reduce((a, i) => a + weeklyCost(i), 0);
      expect(total, d).toBeGreaterThan(700);
      expect(total, d).toBeLessThan(3000);
      expect(items.every((i) => i.id.startsWith('plan-') && i.pack! > 0 && i.use > 0)).toBe(true);
    }
  });

  it('shows amounts you would weigh or count out, and pro-rates the cost', () => {
    expect(qtyText(GROCERIES.eggs, 520)).toBe('10 eggs');
    expect(qtyText(GROCERIES.paneer, 262)).toBe('250 g');
    expect(qtyText(GROCERIES.whey, 61)).toBe('60 g');
    expect(qtyText(GROCERIES.veg, 2240)).toBe('2.25 kg');
    expect(qtyText(GROCERIES.milk, 803)).toBe('780 ml');
    expect(qtyText(GROCERIES.banana, 400)).toBe('4 bananas');
    expect(weekUnits(GROCERIES.whey, 60)).toBe(0.06); // a 1 kg tub lasts about 4 months
  });

  it('refreshes plan lines but keeps the user prices, stores and own items', () => {
    const fresh = planShopItems(week('veg'), '2026-11-26', 'veg');
    const mine: ShopItem = { id: 'i-x', name: 'Masala chai', qty: '250 g', store: 'Local kirana', product: '', pack: 140, use: 0.25 };
    const edited = fresh.map((i) => (i.id === 'plan-paneer' ? { ...i, pack: 420, store: 'DMart' } : i));
    const merged = mergePlanItems([...edited, mine], planShopItems(week('veg', 2600), '2026-12-03', 'veg'));
    const paneer = merged.find((i) => i.id === 'plan-paneer')!;
    expect(paneer.pack).toBe(420);
    expect(paneer.store).toBe('DMart');
    expect(merged.find((i) => i.id === 'i-x')).toEqual(mine);
    expect(merged.filter((i) => i.id === 'plan-paneer')).toHaveLength(1);
  });
});

describe('shop screen', () => {
  const item = (id: string): ShopItem => ({ id, name: id, store: 'Local kirana', note: '', price: 100, unit: 'kg', per: 1 }) as unknown as ShopItem;
  const setup = async (items: ShopItem[], have: string[]) => {
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const s = defaultState();
    s.prefs.currency = 'INR';
    s.shop.items = items;
    s.shop.have = Object.fromEntries(have.map((h) => [h, 1 as const]));
    setState(s);
    const { vShop } = await import('../src/views/shop');
    return vShop();
  };
  it('leaves out the empty total and the clear button when the list is empty', async () => {
    const html = await setup([], []);
    expect(html).not.toContain('Weekly shop, pro-rated');
    expect(html).not.toContain('data-act="sclear"');
  });
  it('shows how much is bought once there is a list', async () => {
    const html = await setup([item('a'), item('b')], ['a']);
    expect(html).toContain('1 of 2 bought');
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('data-act="sclear"');
  });
});
