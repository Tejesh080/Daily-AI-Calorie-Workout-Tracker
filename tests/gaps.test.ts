import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { INDIAN_PLANS, PLAN_FOODS, mealGaps, mealNutrients, scalePlanDay } from '../src/data/plan';
import { setDB } from '../src/foods';
import { dayGaps, logQuick, scaledPlanDay, totals } from '../src/logic';
import { logDish, menuDish } from '../src/menu';
import { I, META, NKEYS, hasGap, nutrientGaps, type NKey, type NVec } from '../src/nutrients';
import { migrate, type Entry } from '../src/state';
import { microCard } from '../src/views/micro';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

/** A nutrient vector with every value 1, except the keys given. */
const vec = (o: Partial<Record<NKey, number | null>> = {}): NVec => NKEYS.map((k) => (k in o ? (o[k] ?? null) : 1));
const entry = (v: NVec, x?: NKey[]): Entry => ({ id: Math.random().toString(36), slot: 'b', name: 'test', fid: null, g: 100, v, t: 0, ...(x ? { x } : {}) });

// One Indian plan food with no B12 data, and one USDA plan food that has it.
const indbNoB12 = Object.keys(PLAN_FOODS).find((id) => id.startsWith('i-') && PLAN_FOODS[id].v[I.vitB12] == null)!;
const usdaB12 = Object.keys(PLAN_FOODS).find((id) => !id.startsWith('i-') && (PLAN_FOODS[id].v[I.vitB12] ?? 0) > 0)!;

function freshState() {
  const s = migrate(null);
  s.profile = { sex: 'm', age: 30, heightCm: 175, startKg: 85, goalKg: 75, activity: 1.375, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 1800, protein: 140, carbs: 180, fat: 50, fibre: 30 };
  setState(s);
  return s;
}

describe('missing nutrient data in totals', () => {
  it('keeps the known values in the total and flags the nutrient when any entry has no value for it', () => {
    const es = [entry(vec({ vitB12: 1.2 })), entry(vec({ vitB12: null }))];
    expect(totals(es)[I.vitB12]).toBeCloseTo(1.2);
    const gaps = nutrientGaps(es);
    expect(gaps.has('vitB12')).toBe(true);
    expect(gaps.has('protein')).toBe(false);
  });

  it('flags nutrients an entry marks as only partly known', () => {
    expect(nutrientGaps([entry(vec({ vitB12: 0.5 }), ['vitB12'])]).has('vitB12')).toBe(true);
  });

  it('reports no gaps when every entry has every value', () => {
    expect(nutrientGaps([entry(vec()), entry(vec())]).size).toBe(0);
  });

  it('treats omega-3 as incomplete when EPA or DHA is missing', () => {
    expect(hasGap(nutrientGaps([entry(vec({ dha: null }))]), 'omega3')).toBe(true);
    expect(hasGap(nutrientGaps([entry(vec())]), 'omega3')).toBe(false);
  });
});

describe('missing nutrient data in meal plans', () => {
  it('found test foods with and without B12 data', () => {
    expect(indbNoB12).toBeTruthy();
    expect(usdaB12).toBeTruthy();
  });

  it('leaves a nutrient empty when no item in the meal has data for it', () => {
    expect(mealNutrients([[indbNoB12, 100]])[I.vitB12]).toBeNull();
    expect(mealGaps([[indbNoB12, 100]])).toContain('vitB12');
  });

  it('keeps the known amount and marks the nutrient as partial when only some items have data', () => {
    const v = mealNutrients([
      [indbNoB12, 100],
      [usdaB12, 100],
    ]);
    expect(v[I.vitB12]).toBeCloseTo(PLAN_FOODS[usdaB12].v[I.vitB12]!, 3);
    expect(mealGaps([[indbNoB12, 100], [usdaB12, 100]])).toContain('vitB12');
    expect(mealGaps([[usdaB12, 100]])).not.toContain('vitB12');
  });

  it('carries gaps on every scaled plan meal that contains an Indian recipe', () => {
    for (const m of scalePlanDay(INDIAN_PLANS.veg[0], 1800, 'INR')) {
      const hasIndb = m.items.some(([id]) => String(id).startsWith('i-'));
      if (hasIndb) expect(m.x).toContain('vitB12');
    }
  });

  it('remembers the gaps on a logged plan meal and shows them for the day', () => {
    freshState();
    const e = logDish('2026-11-25', 'b', menuDish(scaledPlanDay(0)[0].name)!);
    expect(e.x).toContain('vitB12');
    expect(dayGaps('2026-11-25').has('vitB12')).toBe(true);
  });

  it('marks vitamins and minerals as unknown for the day after a quick add, but not calories', () => {
    freshState();
    logQuick('2026-11-26', 'l', 'Thali', 600, 20, 80, 20);
    const gaps = dayGaps('2026-11-26');
    expect(gaps.has('vitC')).toBe(true);
    expect(gaps.has('kcal')).toBe(false);
  });

  it('keeps the gap list on saved entries and still loads older entries without one', () => {
    const s = migrate({
      v: 2,
      days: { '2026-11-20': { e: [entry(vec({ vitB12: 0.4 }), ['vitB12']), entry(vec())] } },
      targets: { kcal: 1800, protein: 140, carbs: 180, fat: 50, fibre: 30 },
    });
    const [a, b] = s.days['2026-11-20'].e;
    expect(a.x).toEqual(['vitB12']);
    expect(b.x).toBeUndefined();
    expect(nutrientGaps(s.days['2026-11-20'].e).has('vitB12')).toBe(true);
  });
});

describe('missing nutrient data on screen', () => {
  const rowFor = (html: string, key: NKey) => html.replace(/&nbsp;/g, ' ').match(new RegExp(`<div class="mi ([a-z]*)"><span>${META[key].label}</span><small>([^<]*)</small>`));

  it('says "maybe more" for a nutrient with missing data and does not call it low', () => {
    freshState();
    const tot = vec({ vitB12: 0.5 });
    const plain = rowFor(microCard(tot), 'vitB12')!;
    expect(plain[1]).toBe('low');
    const partial = rowFor(microCard(tot, false, 'Vitamins and minerals', new Set<NKey>(['vitB12'])), 'vitB12')!;
    expect(partial[1]).toBe('part');
    expect(partial[2]).toMatch(/^0\.50 of .*, maybe more$/);
  });

  it('still shows a nutrient as on target when the known amount alone meets it', () => {
    freshState();
    const row = rowFor(microCard(vec({ vitB12: 3 }), false, 'Vitamins and minerals', new Set<NKey>(['vitB12'])), 'vitB12')!;
    expect(row[1]).toBe('ok');
  });

});
