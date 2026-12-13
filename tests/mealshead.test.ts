import { describe, expect, it } from 'vitest';
import { PLAN, planFactorFor, planSubtitle } from '../src/data/plan';

// The meal plan screen must only say the plan is scaled to the calorie target when it is: the Indian plans are
// scaled to the target, the dollar plan is a fixed week.
describe('meal plan subtitle', () => {
  it('says an Indian plan is scaled to the target', () => {
    expect(planSubtitle(2240, 'INR')).toBe('Scaled to 2,240 kcal a day');
  });
  it('says it for dollars too, because prices are all the currency changes', () => {
    expect(planSubtitle(2240, 'AUD')).toBe('Scaled to 2,240 kcal a day');
  });
  it('does not say the Adelaide plan is scaled, because it is not', () => {
    expect(planFactorFor(PLAN[0], 2240, 'AUD', true)).toBe(1);
    expect(planSubtitle(2240, 'AUD', true)).toBe('A week of meal ideas');
  });
});
