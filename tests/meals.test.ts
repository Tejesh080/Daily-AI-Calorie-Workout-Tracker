import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { INDIAN_PREP, PREP } from '../src/data/plan';

async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return { ...(await import('../src/views/meals')), ...(await import('../src/views/today')), ...(await import('../src/views/micro')) };
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('Meals text', () => {
  it('says on every part whose dishes these are, and that they are ideas and no medical advice', async () => {
    const { mealsSub, resetMeals, vMeals } = await views();
    const { fmt } = await import('../src/util');
    const { startPlan } = await import('../src/mealplan');
    const note = 'General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.';
    const at = (part: 'explore' | 'plan' | 'saved') => ((S.prefs.meals = part), resetMeals());
    at('explore');
    // Without a plan nobody is told that they are on one.
    expect(mealsSub()).toBe(`${fmt(S.targets.kcal)}\u00a0kcal and ${S.targets.protein}\u00a0g\u00a0protein left`);
    expect(vMeals()).toContain(note);
    startPlan(false);
    at('plan');
    expect(mealsSub()).toBe(`Veg plan, ${fmt(S.targets.kcal)} kcal a day`);
    expect(vMeals()).toContain(note);
    S.mealplan = { from: S.mealplan!.from, own: true };
    expect(mealsSub()).toBe(`Your own plan, ${fmt(S.targets.kcal)} kcal a day`);
    S.mealplan.off = S.mealplan.from;
    expect(mealsSub()).toBe('Paused');
    delete S.mealplan;
    S.shop.items = [{ id: 'i-1', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 }];
    at('plan');
    expect(mealsSub()).toBe('Planning is up to you');
    expect(vMeals()).toContain(note);
    at('saved');
    expect(mealsSub()).toBe('Your own meals and dishes');
    S.profile!.diet = 'jain';
    at('explore');
    const { menu } = await import('../src/menu');
    expect(menu()).toHaveLength(112);
    // The Sunday prep chores (hang 2 kg curd, cube 600 g tofu) are gone: the groceries list does the planning.
    for (const old of ['Sunday prep', 'data-act="prep"', 'Suggest on Today', 'Suggestions, not rules', 'Indian Nutrient Databank', 'meal template']) expect(vMeals()).not.toContain(old);
  });
  it('says which nutrients a food list can only estimate, in short lines', async () => {
    const { microRows } = await views();
    const { zero, I } = await import('../src/nutrients');
    const v = zero();
    v[I.vitB12] = 1;
    const m = microRows(v, new Set(['vitB12' as const]))!;
    expect(m.note).toContain('Targets: the official ones for India (ICMR-NIN, 2020), for your age and sex.');
    expect(m.note).toContain('Maybe more: for some foods this is not known.');
    expect(m.note).toContain('Not known for Indian dishes: omega-3, sugar and vitamin B12.');
    expect(m.note).not.toContain('Green means');
  });
  it('keeps the prep ticks to a short line each', () => {
    for (const list of [PREP, ...Object.values(INDIAN_PREP).flat()]) for (const p of list) expect(p.split(' ').length, p).toBeLessThanOrEqual(10);
  });
});
