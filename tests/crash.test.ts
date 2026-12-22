import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ErrorEvent } from '@sentry/browser';
import { maskNumbers, pageOnly, reportsAllowed, scrub } from '../src/crash';
import { migrate } from '../src/state';

describe('crash reports carry nothing personal', () => {
  it('keeps only the screen from addresses', () => {
    expect(pageOnly('https://cut-to-90.vercel.app/?q=1#today?x=2')).toBe('#today');
    expect(pageOnly('https://localhost/')).toBe('/');
    expect(pageOnly(undefined)).toBe('');
  });
  it('masks long numbers such as weights or phone numbers in messages', () => {
    expect(maskNumbers('Bad weight 103.4 for 9876543210')).toBe('Bad weight # for #');
    expect(maskNumbers('Index 12 out of range')).toBe('Index 12 out of range');
  });
  it('drops user, extra data, non-navigation breadcrumbs and full URLs', () => {
    const e = {
      type: undefined,
      user: { id: 'x', email: 'a@b.c' },
      extra: { log: 'paneer 200 g' },
      server_name: 'phone',
      request: { url: 'https://cut-to-90.vercel.app/#shop?item=5', headers: { Cookie: 'x' } },
      message: 'weight 88.5',
      exception: { values: [{ type: 'TypeError', value: 'Cannot read 12345 of undefined' }] },
      breadcrumbs: [
        { category: 'ui.input', message: 'typed 2 rotis' },
        { category: 'console', message: 'debug' },
        { category: 'navigation', data: { from: 'https://x/#today?a=1', to: 'https://x/#shop' } },
      ],
    } as unknown as ErrorEvent;
    const out = scrub(e)!;
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.server_name).toBeUndefined();
    expect(out.request).toEqual({ url: '#shop' });
    expect(out.message).toBe('weight #');
    expect(out.exception!.values![0].value).toBe('Cannot read # of undefined');
    expect(out.breadcrumbs).toEqual([{ category: 'navigation', data: { from: '#today', to: '#shop' } }]);
  });
  it('treats saves from before the switch existed as on, and keeps an off choice', () => {
    const old = migrate({ prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' }, days: {}, weights: {}, targets: {} });
    expect(old.prefs.crash !== false).toBe(true);
    const off = migrate({ prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR', crash: false }, days: {}, weights: {}, targets: {} });
    expect(off.prefs.crash).toBe(false);
  });
});

describe('where crash reports run', () => {
  it('runs in the Android app, whose internal address is https://localhost', () => {
    expect(reportsAllowed('localhost', 'android')).toBe(true);
  });
  it('runs on the live website', () => {
    expect(reportsAllowed('cut-to-90.vercel.app', 'web')).toBe(true);
  });
  it('stays off for a local dev server and inside Claude previews', () => {
    expect(reportsAllowed('localhost', 'web')).toBe(false);
    expect(reportsAllowed('127.0.0.1', 'web')).toBe(false);
    expect(reportsAllowed('abc.claudeusercontent.com', 'web')).toBe(false);
  });
});

// A screen that cannot be drawn is caught by the app, which then says so. Once the reporter had loaded, such an error
// was kept for later and never sent, so the worst fault there is stayed unseen (bug hunt, 22 December 2026).
describe('errors the app catches itself', () => {
  afterEach(() => {
    vi.doUnmock('../src/crash-sdk');
    vi.unstubAllEnvs();
  });
  async function running() {
    vi.resetModules();
    vi.stubEnv('PROD', true);
    const sent: unknown[] = [];
    vi.doMock('../src/crash-sdk', () => ({ initSentry: () => {}, captureException: (e: unknown) => sent.push(e) }));
    const crash = await import('../src/crash');
    crash.noteError('before it loaded');
    crash.startCrashReports(true, '1.0.0', 'android');
    await vi.waitFor(() => expect(sent).toEqual(['before it loaded']));
    return { ...crash, sent };
  }
  it('are sent once reporting runs, as the ones before it are', async () => {
    const { noteError, sent } = await running();
    const e = new TypeError('something this version cannot read');
    noteError(e);
    expect(sent).toEqual(['before it loaded', e]);
  });
  it('are not sent twice: one nothing caught is seen by the reporter itself', async () => {
    const { noteError, sent } = await running();
    noteError('nobody caught this', true);
    expect(sent).toHaveLength(1);
  });
  it('are not sent once the person has switched reports off', async () => {
    const { noteError, letCrashReports, sent } = await running();
    letCrashReports(false);
    noteError(new Error('off'));
    expect(sent).toHaveLength(1);
  });
});
