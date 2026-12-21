import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

// Reminders and "Rest over" on Android. Found on 22 December 2026: from version 8.3 the notifications plugin asks for
// exact alarms by default. This app does not have that permission, so on Android 12 and later nothing was scheduled:
// the phone's "Alarms & reminders" page opened instead, again each time the app was left with a reminder on.

const calls: { method: string; o: { notifications: Record<string, unknown>[] } }[] = [];
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true } }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [] }),
    cancel: async () => {},
    schedule: async (o: { notifications: Record<string, unknown>[] }) => void calls.push({ method: 'schedule', o }),
  },
}));
beforeEach(() => void (calls.length = 0));

describe('notifications on Android', () => {
  it('reminders never ask for an exact alarm', async () => {
    const { scheduleReminders } = await import('../src/native');
    const { planReminders } = await import('../src/reminders');
    const plan = planReminders(new Date(2026, 11, 21, 9), { log: '20:30', weigh: '07:30' }, [], 'Upper A', () => ({ weighed: false, logged: 0, trained: false }));
    await scheduleReminders(plan);
    expect(calls).toHaveLength(1);
    expect(calls[0].o.notifications).toHaveLength(plan.length);
    for (const n of calls[0].o.notifications) expect(n).toMatchObject({ isExactNotification: false, schedule: { allowWhileIdle: true } });
  });
  it('nor does the end of a rest', async () => {
    const { scheduleRestAlert } = await import('../src/native');
    await scheduleRestAlert({ at: Date.now() + 90_000, title: 'Rest over', body: 'Next: Bench press' });
    expect(calls[0].o.notifications[0]).toMatchObject({ isExactNotification: false });
  });
  it('the app still leaves the exact alarm permission out', () => {
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toMatch(/SCHEDULE_EXACT_ALARM" tools:node="remove"/);
  });
});
