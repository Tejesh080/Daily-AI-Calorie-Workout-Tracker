import { beforeEach, expect, it, vi } from 'vitest';
import { standIn } from './page';

// The owner, 27 December 2026: "it still stays on the same page and I can access everything even after logging out". The
// first of two buttons kept everything open. What signing out does to the data has its tests in account.test.ts, and the
// whole way there and back is tried in a browser by scripts/signin-check.mjs.
const acc = vi.hoisted(() => ({ says: 'ok', asked: [] as boolean[] }));
vi.mock('../src/sync/account', () => ({ signOut: async (gone: boolean) => (acc.asked.push(gone), acc.says) }));
const page = standIn();
const app = await import('../src/app');
await import('../src/views/settings');
const { defaultState } = await import('../src/state');
const tap = async (a: string) => {
  app.ACT[a]('', {} as HTMLElement, {} as Event);
  await new Promise((r) => setTimeout(r, 30));
};
beforeEach(() => {
  Object.assign(acc, { says: 'ok', asked: [] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
});

it('has one way out, which leads to the start page and leaves nothing open', async () => {
  await tap('signout');
  expect(page.html()).toContain('This phone goes back to the start page');
  expect(page.html()).not.toContain('signoutkeep');
  await tap('signoutclear');
  expect(acc.asked).toEqual([true]);
  expect(app.sheet).toBeNull();
  expect(location.hash.replace('#', '')).toBe('welcome');
});
it('takes nothing away that the account does not hold, says why, and leaves the person signed in', async () => {
  acc.says = 'Some changes are not uploaded yet. Connect to the internet, then sign out again.';
  await tap('signout');
  await tap('signoutclear');
  expect(app.sheet).toBe('signout');
  expect(page.html()).toMatch(/not uploaded yet[\s\S]*Nothing was removed, and you’re still signed in[\s\S]*Try again[\s\S]*Stay signed in/);
  expect(page.html()).not.toMatch(/without an account|signoutkeep/); // Google is the only way in
  acc.says = 'ok';
  await tap('closesheet');
  expect(acc.asked).toEqual([true]);
  expect(app.S.profile).not.toBeNull();
  // The next time it starts with the question again, not with the old reason.
  await tap('signout');
  expect(page.html()).not.toContain('not uploaded yet');
});
it('waits for a workout in progress, which is in no account yet', async () => {
  app.S.lifts = { g: { id: 'g', day: 'upperA', date: '2026-12-21', ex: {}, t0: Date.now(), done: 0 } };
  app.S.active = 'g';
  await tap('signout');
  await tap('signoutclear');
  expect(acc.asked).toEqual([]);
  expect(page.message()).toContain('A workout is in progress');
});
