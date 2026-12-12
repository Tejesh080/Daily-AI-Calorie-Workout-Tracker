import type { State } from './state';
import { STEP_GOAL_HELP, parseStepGoal } from './steps';
import { WATER_GOAL_HELP, parseWaterGoal } from './water';

/**
 * Saves the water goal (typed in litres) and the step goal from the Settings card, with the same limits as the
 * water and steps sheets. Returns the message to show when a value is refused; nothing changes then.
 */
export function saveDailyGoals(prefs: State['prefs'], litres: string, steps: string): string | null {
  const water = parseWaterGoal(`${litres.trim().replace(/,/g, '.')} l`);
  if (water == null) return WATER_GOAL_HELP;
  const st = parseStepGoal(steps);
  if (st == null) return STEP_GOAL_HELP;
  prefs.waterGoal = water;
  prefs.stepGoal = st;
  return null;
}
