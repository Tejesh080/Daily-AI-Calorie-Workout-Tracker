import type { DayLog, State } from './state';
import { addDays, num } from './util';

// Water drunk in a day, in millilitres, against a goal the person sets. Logged a glass at a time, or as any amount.

export const WATER_GOAL = 2000;
export const GLASS = 250;
const MIN_GOAL = 500;
const MAX_GOAL = 6000;
/** The most a day holds, in ml. */
export const MAX_DAY = 10000;

/** The daily goal: the person's own if set, kept within sensible limits, else 2,000 ml. */
export function waterGoal(prefs: Pick<State['prefs'], 'waterGoal'>): number {
  const g = prefs.waterGoal;
  if (g == null || !Number.isFinite(g)) return WATER_GOAL;
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(g)));
}

/** The millilitres logged for a day, 0 when none. A broken value from an old backup counts as none. */
export function waterOf(L: DayLog | undefined): number {
  const w = L?.w;
  return typeof w === 'number' && Number.isFinite(w) && w > 0 ? Math.min(MAX_DAY, Math.round(w)) : 0;
}

/** Adds (or, with a negative amount, takes away) water for a day and returns the new total. 0 removes it. */
export function addWater(L: DayLog, ml: number): number {
  const n = Math.min(MAX_DAY, Math.max(0, waterOf(L) + Math.round(ml)));
  if (n) L.w = n;
  else delete L.w;
  return n;
}

/**
 * A typed amount as whole millilitres: "300", "1,500", "330 ml", "1.5 l", "0,5 l". The number pad has no letters, and
 * nobody drinks 2 ml, so a bare number under 10 is litres. Null when it is not a believable amount.
 */
export function parseMl(input: string): number | null {
  const m = /^([\d.,]+)\s*(ml|l)?$/i.exec(input.trim()),
    v = m && num(m[1]);
  if (!m || v == null) return null;
  const litres = m[2] ? m[2].toLowerCase() === 'l' : v < 10;
  const n = Math.round(v * (litres ? 1000 : 1));
  return n >= 1 && n <= MAX_DAY ? n : null;
}

/** A typed daily goal in millilitres, or null when it is outside 500 to 6,000 ml. The water sheet and Settings both use it. */
export function parseWaterGoal(input: string): number | null {
  const n = parseMl(input);
  return n != null && n >= MIN_GOAL && n <= MAX_GOAL ? n : null;
}
export const WATER_GOAL_HELP = 'Set a goal between 500 and 6,000 ml';

/** The seven days ending on a day, oldest first, each with its water and whether the goal was reached. */
export function waterWeek(end: string, days: Record<string, DayLog>, goal: number): { date: string; ml: number; done: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    const ml = waterOf(days[date]);
    return { date, ml, done: waterDone(ml, goal) };
  });
}

/** "750 ml" below a litre, "1.25 L" from a litre up. */
export const mlText = (ml: number) => (ml < 1000 ? `${ml} ml` : `${Number((ml / 1000).toFixed(2))} L`);
/** Whether the goal is reached, going by the amounts as they are shown: 1,998 ml reads "2 L of 2 L". */
export const waterDone = (ml: number, goal: number) => ml >= goal || mlText(ml) === mlText(goal);
