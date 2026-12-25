// Reading steps from the phone. On Android this goes through Health Connect, which counts steps from the phone
// itself (Android 14 and later) and takes in watches and other apps. The app asks to read steps and nothing else.
import { Health } from '@capgo/capacitor-health';
import { noteFault } from './crash';
import { isNative } from './native';
import { stepsByDay } from './steps';

/** Whether steps can be read from the phone here: the Android app, with Health Connect present. */
export async function healthAvailable(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    return (await Health.isAvailable()).available;
  } catch {
    return false;
  }
}

/** Shows Health Connect's own permission screen for steps. True when reading steps was allowed. */
export async function askSteps(): Promise<boolean> {
  try {
    const r = await Health.requestAuthorization({ read: ['steps'], write: [] });
    return r.readAuthorized.includes('steps');
  } catch {
    return false;
  }
}

/** Whether reading steps is still allowed (the person can take it back in Health Connect at any time), or null when it could not be asked. */
export async function canReadSteps(): Promise<boolean | null> {
  try {
    const r = await Health.checkAuthorization({ read: ['steps'], write: [] });
    return r.readAuthorized.includes('steps');
  } catch {
    return null;
  }
}

/** Step counts per day for the last `days` days including today, or null when they could not be read. */
export async function readSteps(days = 14): Promise<Record<string, number> | null> {
  const end = new Date();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  try {
    // By the hour, added up per day here: a day is then the day on the phone even across a clock change.
    const r = await Health.queryAggregated({ dataType: 'steps', startDate: start.toISOString(), endDate: end.toISOString(), bucket: 'hour', aggregation: 'sum' });
    return stepsByDay(r.samples);
  } catch (e) {
    noteFault('steps', e);
    return null;
  }
}

/** Opens Health Connect, where the person can see or remove what this app may read. */
export const openHealthSettings = () => Health.openHealthConnectSettings().catch(() => undefined);
