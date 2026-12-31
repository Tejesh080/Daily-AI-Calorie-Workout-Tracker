import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';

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
    const note = 'General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.';
    const at = (part: 'explore' | 'saved') => ((S.prefs.meals = part), resetMeals());
    at('explore');
    expect(mealsSub()).toBe(`${fmt(S.targets.kcal)}\u00a0kcal and ${S.targets.protein}\u00a0g\u00a0protein left`);
    expect(vMeals()).toContain(note);
    // Whoever had My plan open last, before it went, gets the dishes.
    S.prefs.meals = 'plan' as never;
    resetMeals();
    expect(vMeals()).toContain('class="xstage"');
    expect(vMeals()).not.toMatch(/My plan|Groceries|#shop/);
    at('saved');
    expect(mealsSub()).toBe('Your own meals and dishes');
    S.profile!.diet = 'jain';
    at('explore');
    const { menu } = await import('../src/menu');
    expect(menu()).toHaveLength(112);
    // The Sunday prep chores (hang 2 kg curd, cube 600 g tofu) are gone.
    for (const old of ['Sunday prep', 'data-act="prep"', 'Suggest on Today', 'Suggestions, not rules', 'Indian Nutrient Databank', 'meal template']) expect(vMeals()).not.toContain(old);
  });
  // The header has two buttons now (owner, 31 December 2026, on the look with it: "Yes this looks good").
  it('leaves the protein that is left out of the line under the title on a page under 400 px', async () => {
    const { mealsSub, resetMeals } = await views();
    const { fmt } = await import('../src/util');
    S.prefs.meals = 'explore';
    resetMeals();
    for (const [width, protein] of [[399, false], [320, false], [400, true]] as const) {
      vi.stubGlobal('window', { innerWidth: width });
      expect(mealsSub(), `${width} px`).toBe(`${fmt(S.targets.kcal)}\u00a0kcal${protein ? ` and ${S.targets.protein}\u00a0g\u00a0protein` : ''} left`);
      vi.unstubAllGlobals();
    }
  });
  it('says which nutrients a food list can only estimate, in short lines', async () => {
    const { microList, microNote } = await views();
    const { zero, I } = await import('../src/nutrients');
    const v = zero();
    v[I.vitB12] = 1;
    const note = microNote(microList(v, new Set(['vitB12' as const])));
    expect(note).toContain('Targets: the official ones for India (ICMR-NIN, 2020), for your age and sex.');
    expect(note).toContain('Maybe more: for some foods this is not known.');
    expect(note).toContain('Not known for Indian dishes: omega-3, sugar and vitamin B12.');
    expect(note).not.toContain('Green means');
  });
});
