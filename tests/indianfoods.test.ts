import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { search, setDB } from '../src/foods';
import plan from '../src/data/plan.json';

// The audit of 31 December 2026: numbers of Indian dishes that were two to three times too high, or a third of the real
// plate. The sums of the recipe tables took the whole pot for eaten: gravy as if it had been fried, water that is poured away.
const raw = JSON.parse(readFileSync('public/foods.json', 'utf8')) as { n: string[]; f: [number | string, string, string, (number | null)[], [string, number][]][] };
const all = setDB(raw as never);
const named = (name: string) => {
  const f = all.find((x) => x.name.startsWith(name));
  if (!f) throw new Error(name);
  return f;
};
/** The calories and the fat of what a tap on the + logs. */
const helping = (name: string) => {
  const f = named(name),
    g = f.portions[0][1];
  return { kcal: (f.v[0]! * g) / 100, fat: (f.v[raw.n.indexOf('fat')]! * g) / 100, g };
};

describe('a fried thing in gravy', () => {
  it.each([
    ['Besan kadhi with pakodies', 200, 480],
    ['Dum aloo', 200, 450],
    ['Vegetable yakhni', 150, 420],
    ['Paneer kofta curry', 300, 560],
    ['Ghiya/Lauki Kofta Curry', 200, 420],
    ['Potato kofta curry', 150, 350],
    ['Shahi keema kofta curry', 300, 620],
    ['Boondi raita', 60, 190],
    ['Gunjia', 80, 190],
  ])('counts the oil of what was fried, not of the gravy: %s', (name, least, most) => {
    const h = helping(name);
    expect(h.kcal, `${h.kcal} in ${h.g} g`).toBeGreaterThan(least);
    expect(h.kcal, `${h.kcal} in ${h.g} g`).toBeLessThan(most);
  });
  it('leaves none of the oil of the pan in what is only fried', () => {
    const fat = raw.n.indexOf('fat');
    // What a batter or a dough takes up is 0.15 g of oil a gram. Before, 20 to 40 g of the pan stayed in every recipe.
    for (const [name, most] of [['Poori', 17], ['Masala vada', 16], ['Potato pakora', 16], ['Banana chips (Kele', 15]] as const) expect(named(name).v[fat], name).toBeLessThan(most);
  });
});

describe('water that is poured away or boils under the food', () => {
  it.each([
    ['Khaman (dhokla)', 140, 200],
    ['Rice puttu', 240, 300],
    ['Lasagne with vegetables', 80, 130],
    ['Gobi 65', 180, 280],
  ])('is not weighed with %s', (name, least, most) => {
    const kcal = named(name).v[0]!;
    expect(kcal).toBeGreaterThan(least);
    expect(kcal).toBeLessThan(most);
  });
  it('is not in the dishes of the app either', () => {
    const p = plan as unknown as { foods: Record<string, { v: (number | null)[] }>; plans: Record<string, { name: string; text: string; items: [string | number, number][]; v: number[] }[][]> },
      dishes = Object.values(p.plans).flat(2);
    expect(dishes.filter((m) => m.items.some(([id]) => id === 'i-BFP439'))).toHaveLength(6);
    // Every dish shows what its foods come to in the list today: two with sprouts upma said 200 to 300 calories too many.
    const of = new Map(raw.f.map((f) => [String(f[0]), f[3]]));
    for (const m of dishes) expect(Math.abs(m.v[0] - m.items.reduce((t, [id, g]) => t + (of.get(String(id))![0]! * g) / 100, 0)), m.name).toBeLessThan(1);
    for (const m of dishes) for (const [, g] of m.items) expect(m.text, m.name).toContain(`${g} g`);
  });
});

describe('everyday plates', () => {
  it('pav bhaji is the plate with its two pav', () => {
    const h = helping('Pav bhaji');
    expect(h.kcal).toBeGreaterThan(480);
    expect(h.kcal).toBeLessThan(620);
  });
  it('chicken biryani is the one made at home, no lighter than one with vegetables', () => {
    const f = search('chicken biryani')[0];
    expect(f.name).toMatch(/^Chicken biryani/);
    const kcal = (f.v[0]! * f.portions[0][1]) / 100;
    expect(f.portions[0][0]).toMatch(/plate/);
    expect(kcal).toBeGreaterThan(430);
    expect(kcal).toBeLessThan(560);
  });
});
