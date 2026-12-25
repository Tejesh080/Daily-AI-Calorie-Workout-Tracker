import { touched, type DayLog, type State } from './state';
import { addDays } from './util';

// Steps as a number against a goal the person sets. The count is typed in, or read from the phone.
// Days ticked as "10,000 done" before counts existed stay done.

export const STEP_GOAL = 10000;
const MIN_GOAL = 1000;
const MAX_GOAL = 100000;
const MAX_STEPS = 250000;

/** The daily goal: the person's own if set, kept within sensible limits, else 10,000. */
export function stepGoal(prefs: Pick<State['prefs'], 'stepGoal'>): number {
  const g = prefs.stepGoal;
  if (g == null || !Number.isFinite(g)) return STEP_GOAL;
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(g)));
}

/** A typed step count as a whole number, or null when it is not a believable count. */
export function parseSteps(input: string): number | null {
  const t = input.replace(/[\s,]/g, '');
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_STEPS ? n : null;
}

/** A typed daily step goal, or null when it is outside 1,000 to 100,000. The steps sheet and Settings both use it. */
export function parseStepGoal(input: string): number | null {
  const n = parseSteps(input);
  return n != null && n >= MIN_GOAL && n <= MAX_GOAL ? n : null;
}
export const STEP_GOAL_HELP = 'Set a goal between 1,000 and 100,000 steps';

/** The step count for a day, or null when none was typed or read. */
export const stepsOf = (L: DayLog | undefined): number | null => (typeof L?.st === 'number' ? L.st : null);

/** Whether the goal was reached that day. A real count decides; without one, an old tick still counts. */
export function stepsDone(L: DayLog | undefined, goal: number): boolean {
  const n = stepsOf(L);
  return n != null ? n >= goal : !!L?.steps;
}

/** The number to show for a day: its count, or the goal for a day ticked as done before counts existed, else 0. */
export function stepsShown(L: DayLog | undefined, goal: number): number {
  return stepsOf(L) ?? (stepsDone(L, goal) ? goal : 0);
}

/** Removes the steps of a day: the count and an old tick, so the day no longer shows as done. */
export function clearSteps(L: DayLog | undefined): void {
  if (!L) return;
  delete L.st;
  delete L.typed;
  delete L.steps;
}

/** The seven days ending on a day, oldest first, each with its count (if any) and whether the goal was reached. */
export function stepWeek(end: string, days: Record<string, DayLog>, goal: number): { date: string; n: number | null; done: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    return { date, n: stepsOf(days[date]), done: stepsDone(days[date], goal) };
  });
}

// ---------- counts read from the phone (Health Connect) ----------

/** Adds hourly step counts into one total per day, using the day on the phone. Empty or broken hours are left out. */
export function stepsByDay(samples: { startDate: string; value: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of samples) {
    const t = new Date(s.startDate);
    if (Number.isNaN(t.getTime()) || !(s.value > 0)) continue;
    const day = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    out[day] = (out[day] ?? 0) + s.value;
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
  return out;
}

/**
 * Puts the phone's counts into the saved days. A day the phone has a count for takes it (replacing an older count or
 * tick), unless the person typed one; a day it has nothing for is left alone. Returns how many days changed.
 */
export function applySteps(days: Record<string, DayLog>, byDay: Record<string, number>): number {
  let changed = 0;
  for (const [day, n] of Object.entries(byDay)) {
    if (!(n > 0)) continue;
    const L = (days[day] ??= { e: [] });
    if (L.typed || (L.st === n && L.steps == null)) continue;
    L.st = n;
    delete L.steps;
    touched.add(day);
    changed++;
  }
  return changed;
}
