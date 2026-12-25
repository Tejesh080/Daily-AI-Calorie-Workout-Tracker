import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '../src/crash-clean';

/** The app's part of the reporter, with a stand-in for the Sentry client that keeps what it is given. */
async function fresh(build = 'cut-to-90@3.0.0+1.abc production 245') {
  vi.resetModules();
  vi.stubGlobal('location', { hostname: 'cut-to-90.vercel.app', origin: 'https://cut-to-90.vercel.app', pathname: '/', hash: '#today' });
  vi.stubGlobal('navigator', { userAgent: 'Chrome/143.0.0.0', onLine: true });
  vi.stubGlobal('document', { querySelector: (q: string) => (q === 'meta[name=build]' ? { getAttribute: () => build } : null) });
  const got: [unknown, boolean][] = [];
  let now: (() => Moment | null) | null = null,
    loads = 0;
  const where: string[][] = [];
  const mock = () => vi.doMock('../src/crash-sdk', () => (loads++, { initSentry: (_dsn: string, f: () => Moment | null) => (now = f), report: (e: unknown, uncaught: boolean) => (got.push([e, uncaught]), where.push(now!()!.screens)) }));
  mock();
  const crash = await import('../src/crash');
  /** Gives the reporter's own file the time to load. */
  const settle = async () => { await vi.dynamicImportSettled(); await new Promise((r) => setTimeout(r, 0)); }; // prettier-ignore
  return { ...crash, got, where, mock, settle, now: () => now?.() ?? null, loads: () => loads };
}
afterEach(() => {
  vi.doUnmock('../src/crash-sdk');
  vi.unstubAllGlobals();
});

describe('where error reports come from', () => {
  it('is the website and the apps people use, and no preview, branch or copy on a computer', async () => {
    for (const [build, can] of [['r production', true], ['r production 7', true], ['r test-app 575', true], ['r preview', false], ['r preview 576', false], ['r development', false], ['', false]] as const) {
      const c = await fresh(build);
      expect(c.canReport(), build).toBe(can);
      c.letCrashReports(true);
      c.startCrashReports('web');
      await c.settle();
      expect(c.loads(), build).toBe(can ? 1 : 0);
    }
  });
});

describe('nothing is sent before the person says yes', () => {
  it('is a yes only when they said it, not when they were never asked', async () => {
    const { crashWanted } = await fresh();
    expect([{ crash: true }, { crash: false }, {}, { crash: 'yes' }].map((prefs) => crashWanted({ profile: {}, prefs } as never))).toEqual([true, false, false, false]);
    expect(crashWanted({ profile: {} } as never)).toBe(false);
    // Everything was deleted from another phone: the welcome asks again, with the switch off.
    expect(crashWanted({ profile: null, prefs: { crash: true } } as never)).toBe(false);
  });
  it('does not even load the reporter without a yes', async () => {
    const c = await fresh();
    c.letCrashReports(false);
    c.startCrashReports('web');
    c.noteError(new Error('x'));
    await c.settle();
    expect([c.loads(), c.got]).toEqual([0, []]);
  });
  it('forgets what went wrong before a no, so that a later yes does not send it', async () => {
    const c = await fresh();
    c.noteError(new Error('before the settings were read'));
    c.letCrashReports(false);
    c.startCrashReports('web');
    c.letCrashReports(true);
    await c.settle();
    expect([c.loads(), c.got]).toEqual([1, []]);
  });
  it('forgets the screens from before a yes', async () => {
    const c = await fresh();
    c.noteScreen('progress body');
    c.letCrashReports(false);
    c.noteScreen('today');
    c.letCrashReports(true);
    c.startCrashReports('web');
    c.noteScreen('settings app');
    expect((await c.settle(), c.now()!.screens)).toEqual(['settings app']);
  });
  // A no emptied both lists with one and the same new one, so a yes after it took the names of screens for errors.
  it('keeps screens and errors apart when a yes follows a no', async () => {
    const c = await fresh();
    c.letCrashReports(false);
    c.startCrashReports('web');
    c.letCrashReports(true);
    c.noteScreen('settings app');
    const e = new Error('x');
    c.noteError(e);
    await c.settle();
    expect([c.got, c.where]).toEqual([[[e, false]], [['settings app']]]);
  });
  it('sends nothing more from the moment they take it back', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    c.startCrashReports('web');
    await c.settle();
    expect(c.now()).not.toBeNull();
    c.letCrashReports(false);
    c.noteError(new Error('off'));
    expect(c.now()).toBeNull();
    expect(c.got).toEqual([]);
  });
});

// A screen that cannot be drawn is caught by the app, which then says so. Once the reporter had loaded, such an error
// was kept for later and never sent, so the worst fault there is stayed unseen (bug hunt, 22 December 2026).
describe('errors with a yes', () => {
  async function running() {
    const c = await fresh();
    c.noteError('before it loaded', true);
    c.letCrashReports(true);
    c.startCrashReports('android');
    await c.settle();
    return c;
  }
  it('are sent once reporting runs, as the ones before it are, each with whether the app caught it', async () => {
    const { noteError, got } = await running();
    const e = new TypeError('something this version cannot read');
    noteError(e);
    expect(got).toEqual([['before it loaded', true], [e, false]]);
  });
  it('are sent once, those that nothing caught too: the app hears them itself', async () => {
    const { noteError, got } = await running();
    noteError('nobody caught this', true);
    expect(got.slice(1)).toEqual([['nobody caught this', true]]);
  });
  it('are kept in small number until it runs', async () => {
    const c = await fresh();
    for (let i = 0; i < 50; i++) c.noteError(i);
    c.letCrashReports(true);
    c.startCrashReports('web');
    await c.settle();
    expect(c.got).toHaveLength(5);
  });
  it('say the screen they came up on, not the one in front when the reporter was ready', async () => {
    const c = await fresh();
    c.noteScreen('progress food');
    c.noteError(new Error('early'));
    c.noteScreen('today');
    c.letCrashReports(true);
    c.startCrashReports('web');
    await c.settle();
    expect(c.where).toEqual([['progress food']]);
    c.noteError(new Error('later'));
    expect(c.where[1]).toEqual(['progress food', 'today']);
  });
  it('ask for the reporter again when it did not arrive, for example without a network', async () => {
    const c = await fresh();
    vi.doMock('../src/crash-sdk', () => { throw new Error('offline'); }); // prettier-ignore
    c.letCrashReports(true);
    c.startCrashReports('web');
    c.noteError(new Error('x'));
    await c.settle();
    expect(c.got).toEqual([]);
    c.mock();
    c.letCrashReports(true);
    await c.settle();
    expect(c.got).toHaveLength(1);
  });
  it('never break the app when the reporter cannot be loaded or started', async () => {
    const c = await fresh();
    vi.doMock('../src/crash-sdk', () => ({ initSentry: () => { throw new Error('no'); }, report: () => {} })); // prettier-ignore
    c.letCrashReports(true);
    c.startCrashReports('web');
    await c.settle();
    expect(() => c.noteError(new Error('x'))).not.toThrow();
  });
});

describe('what the app says about the moment', () => {
  it('is which build it is, the kind of phone, the screens and whether there is a network', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    c.startCrashReports('android');
    await c.settle();
    c.noteScreen('today');
    c.noteScreen('today');
    c.noteScreen('today > food');
    expect(c.now()).toEqual({ release: 'cut-to-90@3.0.0+1.abc', env: 'production', dist: '245', app: 'android', screens: ['today', 'today > food'], base: 'https://cut-to-90.vercel.app/', agent: 'Chrome/143.0.0.0', online: true });
    for (let i = 0; i < 30; i++) c.noteScreen(`s${i}`);
    expect(c.now()!.screens).toEqual(Array.from({ length: 10 }, (_, i) => `s${20 + i}`));
  });
});
