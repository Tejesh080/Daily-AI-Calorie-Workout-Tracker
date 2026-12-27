import { describe, expect, it, vi } from 'vitest';

// The phone can hide the app, or bring it back, in the moment between start-up and the saved data being read.
describe('before the saved data has loaded', () => {
  it('saving does nothing and does not fail', async () => {
    vi.resetModules();
    const { flushSave } = await import('../src/app');
    await expect(flushSave()).resolves.toBe(true);
  });
  it('reading from Health Connect does nothing and does not fail', async () => {
    vi.resetModules();
    const { syncHealth } = await import('../src/views/healthconnect');
    await expect(syncHealth()).resolves.toEqual({ weights: 0, workouts: 0 });
  });
});

// A screen that cannot be drawn used to leave the last screen, or "Loading…", with no way on (bug hunt, 21 December 2026).
describe('a screen that cannot be drawn', () => {
  it('says so and offers a backup, and the other screens still work', async () => {
    vi.resetModules();
    const v = { innerHTML: '<p class="boot">Loading…</p>', querySelector: () => null, querySelectorAll: () => [] };
    const el = { classList: { toggle: () => {}, contains: () => false, add: () => {}, remove: () => {} }, dataset: {} as Record<string, string>, style: { setProperty: () => {} } };
    vi.stubGlobal('document', { querySelector: (s: string) => (s === '#view' ? v : s === '#toastbox' ? { innerHTML: '' } : null), querySelectorAll: () => [], addEventListener: () => {}, activeElement: null, body: el, documentElement: el });
    vi.stubGlobal('window', { setTimeout: () => 0, scrollTo: () => {}, scrollY: 0 });
    vi.stubGlobal('location', { hash: '#progress', hostname: 'localhost' });
    try {
      const app = await import('../src/app');
      const { defaultState } = await import('../src/state');
      app.setState({ ...defaultState(), profile: { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' } });
      app.view('progress', () => {
        throw new TypeError('something this version cannot read');
      });
      app.view('today', () => 'TODAY');
      expect(() => app.route()).not.toThrow();
      expect(v.innerHTML).toContain('This screen couldn’t be shown');
      expect(v.innerHTML).toContain('data-act="export"');
      expect(app.recentErrors()).toHaveLength(1);
      location.hash = '#today';
      app.route();
      expect(v.innerHTML).toBe('TODAY');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
