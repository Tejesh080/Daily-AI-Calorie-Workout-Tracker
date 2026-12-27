// What the phone, a watch or a scale has measured, read through Health Connect on Android (14 and later count steps
// themselves). The app reads and never writes, and only what one of its screens shows: steps for the daily goal, weight for
// the weigh-ins, and workouts with how far they went and what they burned (owner, 27 December 2026: "in different app we
// get so many options"). Google Play refuses an app that asks for more than it shows, so a new kind needs a screen first,
// and the same in AndroidManifest.xml, scripts/check-permissions.mjs and the privacy policy.
import { Health } from '@capgo/capacitor-health';
import { noteFault } from './crash';
import type { HcWeight, HcWorkout } from './healthin';
import { isNative, onIos } from './native';
import { stepsByDay } from './steps';

export type Kind = 'steps' | 'weight' | 'workouts' | 'distance' | 'calories';
/** In the order of Health Connect's own screen as far as it has one. */
export const KINDS: readonly Kind[] = ['steps', 'weight', 'workouts', 'distance', 'calories'];
const ASK = { read: [...KINDS], write: [] };
const allowed = (r: { readAuthorized: string[] }) => KINDS.filter((k) => r.readAuthorized.includes(k));

/** Whether the phone has something to read here: the Android app, with Health Connect present. */
export async function healthAvailable(): Promise<boolean> {
  if (!isNative() || onIos()) return false;
  try {
    return (await Health.isAvailable()).available;
  } catch {
    return false;
  }
}

/** Shows Health Connect's own permission screen, where each kind can be allowed or not. What is allowed after it. */
export async function askHealth(): Promise<Kind[]> {
  try {
    return allowed(await Health.requestAuthorization(ASK));
  } catch {
    return [];
  }
}

/** What may still be read (the person can take it back in Health Connect at any time), or null when it could not be asked. */
export async function canRead(): Promise<Kind[] | null> {
  try {
    return allowed(await Health.checkAuthorization(ASK));
  } catch {
    return null;
  }
}

/** Midnight at the start of the day `days - 1` days ago, so that today is one of the `days`. */
function since(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d.toISOString();
}

/** Step counts per day for the last `days` days including today, or null when they could not be read. */
export async function readSteps(days = 14): Promise<Record<string, number> | null> {
  try {
    // By the hour, added up per day here: a day is then the day on the phone even across a clock change.
    const r = await Health.queryAggregated({ dataType: 'steps', startDate: since(days), endDate: new Date().toISOString(), bucket: 'hour', aggregation: 'sum' });
    return stepsByDay(r.samples);
  } catch (e) {
    noteFault('steps', e);
    return null;
  }
}

/** The weigh-ins of the last `days` days, or null when they could not be read. */
export async function readWeights(days: number): Promise<HcWeight[] | null> {
  try {
    const r = await Health.readSamples({ dataType: 'weight', startDate: since(days), endDate: new Date().toISOString(), limit: 500, ascending: true });
    return r.samples.map((x) => ({ at: Date.parse(x.startDate), kg: x.value }));
  } catch (e) {
    noteFault('steps', e);
    return null;
  }
}

/** The workouts of the last `days` days, or null when they could not be read. */
export async function readWorkouts(days: number): Promise<HcWorkout[] | null> {
  try {
    const r = await Health.queryWorkouts({ startDate: since(days), endDate: new Date().toISOString(), limit: 200, ascending: true });
    return r.workouts.map((w) => ({ id: w.platformId ?? w.startDate, type: w.workoutType, from: Date.parse(w.startDate), to: Date.parse(w.endDate), km: (w.totalDistance ?? 0) / 1000, kcal: w.totalEnergyBurned ?? 0 }));
  } catch (e) {
    noteFault('steps', e);
    return null;
  }
}

/** Opens Health Connect, where the person can see or change what this app may read. */
export const openHealthSettings = () => Health.openHealthConnectSettings().catch(() => undefined);
