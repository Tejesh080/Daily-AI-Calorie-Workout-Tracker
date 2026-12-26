import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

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
});
