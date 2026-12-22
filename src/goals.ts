import type { State } from './state';
import { STEP_GOAL_HELP, parseStepGoal } from './steps';
import { WATER_GOAL_HELP, parseWaterGoal, waterGoal } from './water';

/** The water goal as its box in Settings shows it: litres, to two decimals. */
export const waterBox = (prefs: State['prefs']) => String(Number((waterGoal(prefs) / 1000).toFixed(2)));

/**
 * Saves the water goal (typed in litres) and the step goal from the Settings card, with the same limits as the
 * water and steps sheets. Returns the message to show when a value is refused; nothing changes then.
 */
export function saveDailyGoals(prefs: State['prefs'], litres: string, steps: string): string | null {
  // Left as shown, the goal stays as it is: the box rounds one set to the millilitre in the water sheet.
  const water = litres.trim() === waterBox(prefs) ? waterGoal(prefs) : parseWaterGoal(`${litres.trim()} l`);
  if (water == null) return WATER_GOAL_HELP;
  const st = parseStepGoal(steps);
  if (st == null) return STEP_GOAL_HELP;
  prefs.waterGoal = water;
  prefs.stepGoal = st;
  return null;
}
