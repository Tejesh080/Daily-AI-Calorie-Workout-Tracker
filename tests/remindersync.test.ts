import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session } from '../src/state';
import { today } from '../src/util';

// Reminders come with the account since 26 December 2026. On the new phone they were on in Settings, and nothing had ever
// asked for its permission, so none was shown.
const phone = vi.hoisted(() => ({ allowed: false, asked: [] as boolean[], plans: [] as { kind: string }[][] }));
vi.mock('../src/native', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  isNative: () => true,
  notificationsAllowed: async (ask: boolean) => (phone.asked.push(ask), ask && (phone.allowed = true), phone.allowed),
  scheduleReminders: async (p: { kind: string }[]) => void phone.plans.push(p),
}));
standIn();
const app = await import('../src/app');
await import('../src/views/today');
const { syncReminders } = await import('../src/views/remind');
const fromAccount = async () => {
  app.pulled.forEach((f) => f());
  await new Promise((r) => setTimeout(r, 5));
};
beforeEach(async () => {
  Object.assign(phone, { allowed: false });
  app.setState(defaultState());
  await syncReminders();
  Object.assign(phone, { asked: [], plans: [] });
});

describe('reminders that come with the account', () => {
  it('ask for this phone’s permission once, and are planned', async () => {
    app.S.prefs.remind = { weigh: '07:30' };
    await fromAccount();
    expect(phone.asked).toContain(true);
    expect(phone.plans.at(-1)!.length).toBeGreaterThan(5);
    phone.asked = [];
    await fromAccount();
    expect(phone.asked).not.toContain(true);
  });
  it('ask for nothing when there are none', async () => {
    await fromAccount();
    expect(phone.asked).not.toContain(true);
  });
  it('are planned again when the day changed on another phone', async () => {
    app.S.prefs.remind = { log: '23:59' };
    await fromAccount();
    const before = phone.plans.at(-1)!.length;
    const d = new Date().toLocaleDateString('en-CA');
    app.S.days[d] = { e: [1, 2, 3].map((n) => ({ id: `e${n}`, slot: 'b' as const, name: 'Dal', fid: null, g: 100, v: [100], t: Date.now() })) };
    await fromAccount();
    expect(phone.plans.at(-1)!.length).toBe(before - 1);
  });
  // The phone notes every walk to the shop, and one of them called off that day's workout (29 December 2026).
  it('to train is not called off by a walk the phone counted by itself, and is by a sport or a workout', async () => {
    const T = today(),
      planned = async (x?: Partial<Session>) => {
        app.S.lifts = x ? { a: { id: 'a', day: 'other', date: T, ex: {}, t0: Date.now(), done: 1, ...x } } : {};
        await fromAccount();
        return phone.plans.at(-1)!.length;
      };
    app.S.prefs.gymDays = [0, 1, 2, 3, 4, 5, 6];
    app.S.prefs.remind = { gym: '23:59' };
    const all = await planned();
    expect(all).toBeGreaterThan(5);
    expect(await planned({ name: 'Walk', min: 12, hc: 1 })).toBe(all);
    expect(await planned({ name: 'Walk', min: 40 })).toBe(all - 1); // typed in: this is what they did today
    expect(await planned({ name: 'Badminton', min: 60, hc: 1 })).toBe(all - 1);
    expect(await planned({ day: 'UA', plan: [['bench', 3, '5-8', 150]] })).toBe(all - 1);
  });
});
