import { describe, expect, it, vi } from 'vitest';
import { fitSaid } from '../src/ai';
import { fromOFF } from '../src/foods';
import { applyImport, readImport } from '../src/importcsv';
import { defaultState, migrate, type State } from '../src/state';
import { cut, shortId } from '../src/util';
import { sanitizeReply } from '../supabase/functions/ai-food/sanitize';

// An emoji is two characters to a computer, so a name cut at a set length can end in half of one. It shows as an empty
// box, and the account's database refuses it together with everything sent beside it (found on 22 December 2026).
const HALF = /[\ud800-\udfff]/u; // only halves: a whole emoji counts as one here
const longer = (n: number) => 'x'.repeat(n - 1) + '🍕 and more';

describe('text that is cut to a length', () => {
  it('never ends in half an emoji', () => {
    expect(cut('Pizza 🍕', 7)).toBe('Pizza ');
    expect(cut('Pizza 🍕', 8)).toBe('Pizza 🍕');
    expect(cut('Dal', 60)).toBe('Dal');
    expect(HALF.test(longer(60).slice(0, 60))).toBe(true); // what it was
  });

  it('in the name and the serving of a scanned pack', () => {
    const f = fromOFF('8901058000290', { product_name: longer(80), serving_size: longer(20), serving_quantity: 30, nutriments: { 'energy-kcal_100g': 100, proteins_100g: 5 } })!;
    expect(f.name).toBe('x'.repeat(79));
    expect(f.portions.map((p) => p[0]).filter((n) => HALF.test(n))).toEqual([]);
  });

  it('in what the AI wrote, and in what is sent to it', () => {
    const r = sanitizeReply({ items: [{ name: longer(60), search: longer(40), portion: longer(40), grams: 100, kcal: 200 }], note: `${longer(1200)}` })!;
    expect([r.items[0].name, r.items[0].search, r.items[0].portion, r.note].filter((x) => HALF.test(x))).toEqual([]);
    expect(sanitizeReply({ items: [{ name: 'Pizza \ud83c', grams: 100, kcal: 200 }], note: '' })!.items[0].name).toBe('Pizza');
    expect(HALF.test(fitSaid(longer(500)))).toBe(false);
    expect(HALF.test(fitSaid('2 rotis', longer(500)))).toBe(false);
    expect(HALF.test(fitSaid(longer(490), 'no ghee'))).toBe(false);
  });

  it('in a meal brought over from MyFitnessPal', () => {
    const s = defaultState();
    const r = readImport(`Date,Meal,Calories\n2026-12-01,${longer(30)},400`);
    if (!r || 'error' in r) throw new Error('not read');
    applyImport(s, r);
    const names = Object.values(s.days).flatMap((d) => d.e.map((e) => e.name));
    expect(names).toHaveLength(1);
    expect(HALF.test(names[0])).toBe(false);
  });

  it('and a save that holds halves already is made whole when it is opened', () => {
    const s = migrate({ ...defaultState(), days: { '2026-12-01': { e: [{ id: 'e1', slot: 'b', name: 'Pizza \ud83c', fid: null, g: null, v: [300], t: 1, plan: undefined }] } }, prog: { order: ['a'], s: { a: { n: longer(40), t: longer(40), x: [['squat', 3, '8-12', 90]] } } } } as unknown as State);
    expect(s.days['2026-12-01'].e[0].name).toBe('Pizza ');
    expect([s.prog!.s.a.n, s.prog!.s.a.t].filter((x) => HALF.test(x))).toEqual([]);
  });

  it('in an id that is shortened, which goes to the account too', () => {
    expect(HALF.test(shortId('u-' + longer(49)))).toBe(false);
    expect(shortId('u-pizza-\ud83c')).toBe('u-pizza-');
    expect(shortId('u-🍕')).toBe('u-🍕');
  });

  it('in an item typed on the shopping list', async () => {
    const { standIn } = await import('./page');
    standIn();
    const app = await import('../src/app');
    const { quickAdd } = await import('../src/views/shop');
    app.setState(defaultState());
    vi.stubGlobal('CSS', { escape: (x: string) => x });
    quickAdd(longer(60));
    expect(HALF.test(app.S.shop.items.at(-1)!.name)).toBe(false);
  });
});
