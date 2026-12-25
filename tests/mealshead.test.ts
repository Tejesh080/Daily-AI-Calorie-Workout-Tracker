import { expect, it } from 'vitest';
import { PLAN, planFactorFor } from '../src/data/plan';

// The Indian plans are sized for the person's calories, whatever the currency. The Adelaide plan is a fixed week.
it('sizes a day of the plan for the target, but never the Adelaide plan', () => {
  expect(planFactorFor(PLAN[0], 2240, 'AUD', true)).toBe(1);
  expect(planFactorFor(PLAN[0], 2240, 'AUD')).toBe(planFactorFor(PLAN[0], 2240, 'INR'));
  expect(planFactorFor(PLAN[0], 3000, 'INR')).toBeGreaterThan(planFactorFor(PLAN[0], 1500, 'INR'));
});
