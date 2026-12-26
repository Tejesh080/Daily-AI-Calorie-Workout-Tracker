import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '../src/crash-clean';

/** The app's part of the reporter, with a stand-in for the Sentry client that keeps what it is given. */
async function fresh(build = 'cals-and-reps@3.0.0+1.abc production 245') {
  vi.resetModules();
  vi.stubGlobal('location', { hostname: 'calsandreps.vercel.app', origin: 'https://calsandreps.vercel.app', pathname: '/', hash: '#today' });
  vi.stubGlobal('navigator', { userAgent: 'Chrome/143.0.0.0', onLine: true });
  vi.stubGlobal('document', { querySelector: (q: string) => (q === 'meta[name=build]' ? { getAttribute: () => build } : null) });
  const got: [unknown, boolean][] = [];
  let now: (() => Moment | null) | null = null,
    loads = 0;
  const where: string[][] = [],
    kinds: (string | undefined)[] = [];
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  const mock = () => vi.doMock('../src/crash-sdk', () => (loads++, { initSentry: (_dsn: string, f: () => Moment | null) => (now = f), report: (e: unknown, uncaught: boolean, what?: string) => (got.push([e, uncaught]), kinds.push(what), where.push(now!()!.screens)) }));
  mock();
  const crash = await import('../src/crash');
  /** Gives the reporter's own file the time to load. */
  const settle = async () => { await vi.dynamicImportSettled(); await new Promise((r) => setTimeout(r, 0)); }; // prettier-ignore
  return { ...crash, got, where, kinds, kept, mock, settle, now: () => now?.() ?? null, loads: () => loads };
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
    expect(c.now()).toEqual({ release: 'cals-and-reps@3.0.0+1.abc', env: 'production', dist: '245', app: 'android', screens: ['today', 'today > food'], base: 'https://calsandreps.vercel.app/', agent: 'Chrome/143.0.0.0', online: true });
    for (let i = 0; i < 30; i++) c.noteScreen(`s${i}`);
    expect(c.now()!.screens).toEqual(Array.from({ length: 10 }, (_, i) => `s${20 + i}`));
  });
});

// What nobody notices: a save the phone refused, a part that did not load. The person sees little or nothing of it.
describe('silent faults', () => {
  it('are sent with what kind they are, each kind once in a run', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    c.noteFault('foods', new Error('early'));
    c.startCrashReports('android');
    await c.settle();
    for (let i = 0; i < 5; i++) c.noteFault('save-spare', new Error('a'));
    c.noteFault('foods', new Error('again'));
    expect(c.kinds).toEqual(['foods', 'save-spare']);
  });
  it('are none while the website has no connection: what is not on the phone cannot load then', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    c.startCrashReports('web');
    await c.settle();
    vi.stubGlobal('navigator', { userAgent: '', onLine: false });
    c.noteFault('part', new Error('x'));
    c.noteFault('foods', new Error('x'));
    expect(c.kinds).toEqual([]);
    c.noteFault('save-lost', new Error('x'));
    expect(c.kinds).toEqual(['save-lost']);
    // The Android app has all its files with it, so there it is a fault.
    c.startCrashReports('android');
    c.noteFault('part', new Error('x'));
    expect(c.kinds).toEqual(['save-lost', 'part']);
  });
  it('are not sent without a yes, and do not use up their one time', async () => {
    const c = await fresh();
    c.letCrashReports(false);
    c.startCrashReports('web');
    c.noteFault('save-lost', new Error('x'));
    c.letCrashReports(true);
    await c.settle();
    c.noteFault('save-lost', new Error('x'));
    expect(c.kinds).toEqual(['save-lost']);
  });
});

// The yes lies in the database, so the one fault that mattered most, a database that does not open, was never reported.
describe('when the saved data does not open', () => {
  it('goes by the yes that was noted outside the database', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    expect([...c.kept]).toEqual([['cutto90.reports', '1']]);
    const again = await fresh();
    again.kept.set('cutto90.reports', '1');
    again.noteClosed(new Error('no answer'), 'android');
    await again.settle();
    expect([again.got.length, again.kinds]).toEqual([1, ['database']]);
  });
  it('says nothing for who never said yes, or took it back', async () => {
    const c = await fresh();
    c.letCrashReports(true);
    c.kept.set('cutto90.waiting', '[]');
    c.letCrashReports(false);
    expect([...c.kept]).toEqual([]);
    c.noteClosed(new Error('x'), 'android');
    await c.settle();
    expect([c.loads(), c.got]).toEqual([0, []]);
  });
  it('is no fault of its own where nothing can be noted', async () => {
    const c = await fresh();
    const no = () => { throw new Error('blocked'); }; // prettier-ignore
    vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no });
    expect(() => (c.letCrashReports(true), c.letCrashReports(false), c.noteClosed(new Error('x'), 'web'))).not.toThrow();
  });
});
