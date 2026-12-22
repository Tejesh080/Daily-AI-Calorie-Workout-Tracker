import { describe, expect, it } from 'vitest';
import { INDIAN_PLANS, PLAN_FOODS, scalePlanDay } from '../src/data/plan';
import { GROCERIES, keptLines, mergePlanItems, partsFor, planShopItems, qtyText, typedUnits, weekUnits, weeklyGrams } from '../src/data/groceries';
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
    expect(qtyText(GROCERIES.oil, 950)).toBe('1 L');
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

// What each dish cannot be made without. Found on 22 December 2026: "daliya" was bought as dal, a paneer masala dosa had
// no batter, poha with curd no poha, 200 g of soya chunk curry was 200 g of dry chunks, and three egg whites two eggs.
const MADE_OF: [RegExp, string[]][] = [
  [/^paneer masala dosa$/, ['paneer', 'poha']],
  [/^paneer chilla$/, ['paneer', 'chana']],
  [/paneer/, ['paneer']],
  [/\begg|^anda |omelette/, ['eggs']],
  [/chicken/, ['chicken']],
  [/fish|^tuna$/, ['fish']],
  [/mutton|keema/, ['mutton']],
  [/^(meetha daliya|sweet dalia)$/, ['oats', 'milk']],
  [/^(namkeen daliya|dalia khichdi)$/, ['oats']],
  [/^sprouted moong daliya$/, ['oats', 'whole']],
  [/^dalia moong dal$/, ['oats', 'toor']],
  [/^(rava daliya|seviyan porridge)$/, ['poha', 'milk']],
  [/^dal suji daliya$/, ['poha', 'toor']],
  [/^dal dhokli$/, ['atta', 'toor']],
  [/^poha with curd$/, ['poha', 'curd']],
  [/^(sprouted moong poha|sprouts upma|poha and roasted chana|channa murmura)$/, ['poha', 'whole']],
  [/curd|buttermilk/, ['curd']],
  [/^moong dal chilla$/, ['toor']],
  [/chilla|dhokla|handvo|^chana dal$/, ['chana']],
  [/^chana dal pulao$/, ['rice', 'chana']],
  [/^vegetable pulao$/, ['rice', 'veg']],
  [/^quinoa khichdi$/, ['quinoa']],
  [/pulao|rice|khichdi/, ['rice']],
  [/^makki ki roti$/, ['makki']],
  [/roti|thepla|khakhra/, ['atta']],
  [/dosa|idli|uttapam|poha|upma/, ['poha']],
  [/^oatmeal porridge$/, ['oats', 'milk']],
  [/^toned milk$/, ['milk']],
  [/soya chunk|soyabean|roasted soya/, ['soya']],
  [/soybeans/, ['soybean']],
  [/tofu/, ['tofu']],
  [/whey/, ['whey']],
  [/sprout|rajma|chickpeas|boiled (matki|urad|val|lobia|whole moong|white beans|butter beans)/, ['whole']],
  [/\bdal\b/, ['toor']],
  [/almonds|peanuts|walnuts|seeds/, ['nuts']],
  [/^banana$/, ['banana']],
  [/^(orange|apple|muskmelon|grapes|guava|mango|papaya|pear|pineapple|pomegranate|watermelon)$/, ['fruit']],
];
/** The dish by its name in the plan. */
const idOf = (label: string) => Object.keys(PLAN_FOODS).find((id) => PLAN_FOODS[id].l === label)!;
const gramsOf = (label: string, gid: string) => partsFor(idOf(label)).find(([g]) => g === gid)?.[1] ?? 0;

describe('what a dish is made of', () => {
  it('is on the list for every dish in every plan', () => {
    const wrong = Object.entries(PLAN_FOODS).flatMap(([id, f]) => {
      const need = MADE_OF.find(([re]) => re.test(f.l))?.[1] ?? ['veg'];
      const has = partsFor(id).map(([g]) => g);
      const miss = need.filter((g) => !has.includes(g));
      return miss.length ? [`${f.l}: no ${miss.join(', ')} (${has.join(', ')})`] : [];
    });
    expect(wrong).toEqual([]);
  });
  it('is bought raw: a curry is not weighed as if it were all fish or dry soya, and an egg white takes a whole egg', () => {
    expect(gramsOf('soya chunks korma', 'soya')).toBeLessThan(0.15);
    expect(gramsOf('fish curry', 'fish')).toBeLessThan(0.7);
    expect(33 * gramsOf('egg white', 'eggs')).toBeCloseTo(50, 0);
  });
  it('never sends anyone to buy dal for a sweet porridge', () => {
    for (const l of ['meetha daliya', 'sweet dalia', 'rava daliya']) expect(gramsOf(l, 'toor'), l).toBe(0);
  });
  it('one of something is one: "1 egg", "1 banana"', () => {
    expect(qtyText(GROCERIES.eggs, 40)).toBe('1 egg');
    expect(qtyText(GROCERIES.banana, 100)).toBe('1 banana');
    expect(qtyText(GROCERIES.banana, 200)).toBe('2 bananas');
  });
  it('is enough: a week that uses 123 g of rice said "100 g", a fifth too little', () => {
    expect(qtyText(GROCERIES.rice, 123)).toBe('125 g');
    expect(qtyText(GROCERIES.rice, 240)).toBe('250 g');
    const short: string[] = [];
    for (const d of DIETS)
      for (const kcal of [1200, 1500, 2000, 2600, 3500])
        for (let w = 0; w < 4; w++) {
          const days = week(d, kcal, w),
            grams = weeklyGrams(days);
          for (const i of planShopItems(days, '', d)) {
            const gr = GROCERIES[i.id.slice(5)],
              need = grams.get(gr.id)!,
              [, n, unit] = /^([\d.]+) (\w+)$/.exec(i.qty)!;
            const got = +n * (unit === 'kg' ? 1000 : unit === 'g' ? 1 : unit === 'L' ? gr.grams : unit === 'ml' ? gr.grams / 1000 : unit.startsWith('egg') ? gr.grams : gr.grams / 12);
            if (need >= 50 && got < need * 0.88) short.push(`${d} ${kcal} week ${w + 1}: ${gr.name} needs ${Math.round(need)} g, the list says ${i.qty}`);
          }
        }
    expect(short).toEqual([]);
  });
});

describe('what the person typed on a plan line', () => {
  it('comes back with it when the line is not in every week', () => {
    for (const d of DIETS) {
      const lists = [0, 1, 2, 3].map((w) => planShopItems(week(d, 2000, w), '', d));
      for (let w = 0; w < 4; w++) {
        const typed = lists[w].map((i) => ({ ...i, name: `My ${i.name}`, product: 'Mandi', pack: 999, checked: '2026-12-21' }));
        const mid = lists[(w + 1) % 4],
          kept = keptLines(typed, mid);
        const after = mergePlanItems(mergePlanItems(typed, mid), lists[(w + 2) % 4], kept);
        for (const i of after) if (typed.some((t) => t.id === i.id)) expect(i, `${d} week ${w + 1}`).toMatchObject({ name: expect.stringMatching(/^My /), product: 'Mandi', pack: 999, checked: '2026-12-21' });
      }
    }
  });
  it('is kept once, and only when there is something of theirs', () => {
    const [a, b] = [0, 1].map((w) => planShopItems(week('nonveg', 2000, w), '', 'nonveg'));
    expect(keptLines(a, b)).toEqual([]);
    const gone = { ...a[0], id: 'plan-mutton', pack: 750, checked: '2026-12-21' };
    expect(keptLines([gone], [], [{ ...gone, pack: 700 }])).toEqual([gone]);
    expect(keptLines([], [gone], [gone])).toEqual([]);
  });
  it('a line the app has renamed since still takes the new words', () => {
    const old = [{ ...planShopItems(week('veg'), '', 'veg').find((i) => i.id === 'plan-nuts')!, name: 'Almonds and peanuts', product: 'Almonds 250 g, roasted peanuts' }];
    expect(mergePlanItems(old, planShopItems(week('veg'), '', 'veg')).find((i) => i.id === 'plan-nuts')).toMatchObject({ name: GROCERIES.nuts.name, product: GROCERIES.nuts.product });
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
    expect(html).toContain('of 2 bought</span>');
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('data-act="sclear"');
  });
});

describe('what a line of the list costs', () => {
  it('goes by the amount it shows: 175 g at 1,450 a kg is 254, not the 270 of the 186 g behind it', () => {
    const cost = (id: string, grams: number, price: number) => Math.round(weekUnits(GROCERIES[id], grams) * price);
    expect(qtyText(GROCERIES.rice, 186)).toBe('175 g');
    expect(cost('rice', 186, 1450)).toBe(254);
    expect(qtyText(GROCERIES.paneer, 1380)).toBe('1.5 kg');
    expect(cost('paneer', 1380, 400)).toBe(600);
    expect(qtyText(GROCERIES.eggs, 280)).toBe('6 eggs');
    expect(cost('eggs', 280, 8)).toBe(48);
    expect(qtyText(GROCERIES.banana, 660)).toBe('7 bananas');
    expect(cost('banana', 660, 60)).toBe(35);
    expect(qtyText(GROCERIES.milk, 803)).toBe('780 ml');
    expect(weekUnits(GROCERIES.milk, 803)).toBe(0.78);
  });
  it('holds for every line of every plan', () => {
    for (const diet of DIETS)
      for (const w of [0, 1, 2, 3])
        for (const kcal of [1200, 1750, 2600])
          for (const i of planShopItems(week(diet, kcal, w), '', diet)) {
            const n = parseFloat(i.qty),
              shown = /( g| ml)$/.test(i.qty) ? n / 1000 : / banana/.test(i.qty) ? n / 12 : n;
            expect(i.use, `${diet}: ${i.name}, ${i.qty}`).toBeCloseTo(shown, 2);
          }
  });
  it('follows another amount typed for a line of the plan, when it can be read', () => {
    const units = (id: string, text: string) => typedUnits('plan-' + id, text);
    expect(units('atta', '1 kg')).toBe(1);
    expect(units('atta', '750 g')).toBe(0.75);
    expect(units('atta', '1.5kg')).toBe(1.5);
    expect(units('milk', '1.5 L')).toBe(1.5);
    expect(units('milk', '500 ml')).toBe(0.5);
    expect(units('eggs', '12 eggs')).toBe(12);
    expect(units('eggs', '12')).toBe(12);
    expect(units('banana', '6 bananas')).toBe(0.5);
    expect(units('banana', '1 dozen')).toBe(1);
    expect(units('eggs', '2 dozen')).toBe(24);
    // no guessing: another kind of amount, words, or a line that is not from the plan
    for (const [id, text] of [['atta', '2 bags'], ['atta', 'some'], ['atta', ''], ['atta', '2'], ['milk', '1 kg'], ['eggs', '500 g']]) expect(units(id, text), `${id} ${text}`).toBeNull();
    expect(typedUnits('i-1', '1 kg')).toBeNull();
  });
});
