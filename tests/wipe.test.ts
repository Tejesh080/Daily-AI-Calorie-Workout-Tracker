import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, migrate, type State } from '../src/state';
import { standIn } from './page';

// "Delete all my data", restoring a backup and signing out with "remove it from this phone". Found on 22 December 2026:
// the home screen widget went on showing the numbers, the backups and food logs written for the share sheet stayed in
// the app's files, the next person had the last one's AI logging, prices stayed in dollars, and error reports went
// on being sent after a backup had switched them off. The privacy policy says everything stored on the device goes.
const phone = vi.hoisted(() => ({
  files: new Map<string, string>(),
  widget: null as Record<string, unknown> | null,
  display: 'granted' as string,
  answer: 'granted' as string,
  asked: 0,
  planned: [] as number[],
}));
vi.mock('@capacitor/core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true },
  registerPlugin: () => ({ update: async (d: Record<string, unknown>) => void (phone.widget = d) }),
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async (o: { path: string; data: string }) => (phone.files.set(o.path, o.data), { uri: `file:///cache/${o.path}` }),
    readdir: async () => ({ files: [...phone.files.keys()].map((name) => ({ name, type: 'file' })) }),
    deleteFile: async (o: { path: string }) => void phone.files.delete(o.path),
  },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: async () => ({}) } }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: phone.display }),
    requestPermissions: async () => (phone.asked++, { display: (phone.display = phone.answer) }),
    getPending: async () => ({ notifications: phone.planned.map((id) => ({ id })) }),
    cancel: async (o: { notifications: { id: number }[] }) => void (phone.planned = phone.planned.filter((id) => !o.notifications.some((n) => n.id === id))),
    schedule: async (o: { notifications: { id: number }[] }) => void phone.planned.push(...o.notifications.map((n) => n.id)),
  },
}));

const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' as const };
const person = (prefs: Partial<State['prefs']> = {}): State => ({ ...defaultState(), profile, weights: { '2026-12-21': 99.4 }, prefs: { ...defaultState().prefs, ...prefs } });
const keys = () =>
  new Promise<string[]>((res) => {
    const q = indexedDB.open('cutto90', 1);
    q.onsuccess = () => {
      const all = q.result.transaction('kv').objectStore('kv').getAllKeys();
      all.onsuccess = () => (q.result.close(), res(all.result.map(String)));
    };
  });

type Mods = { app: typeof import('../src/app'); ai: typeof import('../src/ai'); crash: typeof import('../src/crash'); native: typeof import('../src/native'); store: typeof import('../src/sync/store'); hook: typeof import('../src/sync/hook'); state: typeof import('../src/state'); util: typeof import('../src/util') };
let m: Mods;
let page: ReturnType<typeof standIn>;
let now = 0;
/** The app as it runs on a phone: a page, saving, the widget and the reminders. */
// Deleting all data also forgets what this phone had counted (src/tally.ts).
const forgot = vi.hoisted(() => ({ n: 0 }));
vi.mock('../src/tally', async (orig) => ({ ...(await orig<Record<string, unknown>>()), forgetTally: () => void forgot.n++ }));
beforeEach(async () => {
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  const ls = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) });
  page = standIn();
  vi.stubGlobal('HTMLInputElement', class {});
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  Object.assign(phone, { files: new Map(), widget: null, display: 'granted', answer: 'granted', asked: 0, planned: [] });
  m = {
    app: await import('../src/app'),
    ai: await import('../src/ai'),
    crash: await import('../src/crash'),
    native: await import('../src/native'),
    store: await import('../src/sync/store'),
    hook: await import('../src/sync/hook'),
    state: await import('../src/state'),
    util: await import('../src/util'),
  };
  await import('../src/views/settings');
  const { pushWidget } = await import('../src/widget');
  m.app.setAfterSave((s) => pushWidget(s, '2026-12-22'));
});
afterEach(() => {
  vi.restoreAllMocks();
  m.app.closeSheet();
});
const settled = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 5));
};
const wipe = async () => {
  m.app.ACT.wipe('', {} as never, {} as never);
  now += 1000;
  m.app.ACT.wipe('', {} as never, {} as never);
  await settled();
};
const restore = async (s: State) => {
  page.fire('change', { target: { id: 'importf', files: [{ size: 10, text: async () => JSON.stringify(migrate(s)) }], value: '' } });
  await settled();
  m.app.ACT.restoreok('', {} as never, {} as never);
  await settled();
};

describe('the question before a backup is restored', () => {
  const ask = async () => {
    page.fire('change', { target: { id: 'importf', files: [{ size: 10, text: async () => JSON.stringify(migrate(person())) }], value: '' } });
    await settled();
    return page.html();
  };
  // Restored on one phone, an old backup replaced what was newer in the account and on every other phone, unannounced.
  it('says that the account and the other phones change too, for someone signed in', async () => {
    m.app.setState(person());
    expect(await ask()).not.toContain('account');
    localStorage.setItem('calsandreps-auth', JSON.stringify({ user: { id: 'u1' } }));
    expect(await ask()).toContain('You’re signed in, so it also replaces everything in your account and on your other phones.');
  });
});

describe('Delete all my data', () => {
  it('takes everything the app put on the phone', async () => {
    m.app.setState(person({ currency: 'AUD', remind: { log: '20:30' } }));
    await m.app.flushSave();
    m.ai.setAiTransport(async () => ({ items: [], note: '' }));
    await m.store.saveBackup(m.app.S, 1);
    await m.native.saveText('cals-and-reps-backup-2026-12-01.json', '{"weights":{"2026-12-21":99.4}}', 'application/json');
    await m.native.saveText('cals-and-reps-food-log-2026-12-02.csv', 'food', 'text/csv');
    phone.planned = [9200, 9201];
    expect(phone.widget).toMatchObject({ kcal: expect.stringContaining('left') });

    await wipe();
    expect(m.app.S.profile).toBeNull();
    expect((await keys()).sort()).toEqual(['state', 'stateRev']);
    expect([...phone.files.keys()]).toEqual([]);
    expect(phone.planned).toEqual([]);
    expect(m.ai.aiReady()).toBe(false);
    // The widget has nothing to show, today or tomorrow: it asks to open the app (TodayWidget.java).
    expect(phone.widget).toMatchObject({ kcal: '', protein: '', water: '', emptyKcal: '', emptyProtein: '', emptyWater: '', pct: 0 });
  });
  it('sends no error report until the welcome has asked again', async () => {
    const said = vi.spyOn(m.crash, 'letCrashReports');
    m.app.setState(person({ crash: true }));
    expect(said).toHaveBeenLastCalledWith(true);
    await wipe();
    expect(m.app.S.prefs.crash).toBeUndefined();
    expect(said).toHaveBeenLastCalledWith(false);
  });
  it('signed in, keeps what sync needs to clear the account as well', async () => {
    m.app.setState(person());
    await m.app.flushSave();
    await m.store.saveMeta({ cursor: 4, outbox: [], base: { 'weight/2026-12-21': 'h' }, started: true, user: 'u1' });
    m.hook.setSync({ changed() {}, now: async () => {} }, 'person@example.com');
    await wipe();
    expect((await m.store.loadMeta()).base).toEqual({ 'weight/2026-12-21': 'h' });
    m.hook.setSync(null);
  });
  it('signed out, forgets the account, so signing in again brings its data back instead of deleting it', async () => {
    m.app.setState(person());
    await m.app.flushSave();
    await m.store.saveMeta({ cursor: 4, outbox: [], base: { 'weight/2026-12-21': 'h' }, started: true, user: 'u1' });
    await wipe();
    expect((await m.store.loadMeta()).base).toEqual({});
  });
  it('drops a recipe half written with the old data', async () => {
    await import('../src/views/recipe');
    m.app.setState(person());
    m.app.ACT.recipe('', {} as never, {} as never);
    page.type('rname', "Meera's khichdi");
    m.app.closeSheet();
    await wipe();
    m.app.setState(person());
    m.app.ACT.recipe('', {} as never, {} as never);
    expect(page.html()).not.toContain('khichdi');
  });
});

describe('a backup restored', () => {
  // A yes on one phone is no yes on another one, and a file must not undo a no.
  it('leaves the answer about error reports as it is on this phone', async () => {
    const said = vi.spyOn(m.crash, 'letCrashReports');
    for (const mine of [true, false, undefined])
      for (const theirs of [true, false, undefined]) {
        m.app.setState(person({ crash: mine }));
        await restore(person({ crash: theirs }));
        // Who has not answered here is asked here, unless they said no before.
        expect(m.app.S.prefs.crash, `${mine} here, ${theirs} in the backup`).toBe(mine ?? (theirs === false ? false : undefined));
        expect(said).toHaveBeenLastCalledWith(mine === true);
      }
  });
  it('asks for notifications when its reminders are on, and plans them', async () => {
    phone.display = 'prompt';
    m.app.setState(defaultState());
    await restore(person({ remind: { log: '20:30' } }));
    expect(phone.asked).toBe(1);
    expect(phone.planned.length).toBeGreaterThan(0);
  });
  it('does not ask when no reminder is on', async () => {
    phone.display = 'prompt';
    m.app.setState(defaultState());
    await restore(person());
    expect(phone.asked).toBe(0);
  });
  it('leaves the connection to Health Connect as it is on this phone', async () => {
    m.app.setState(person({ health: true }));
    await restore(person());
    expect(m.app.S.prefs.health).toBe(true);
    m.app.setState(person());
    await restore(person({ health: true }));
    expect(m.app.S.prefs.health).toBeUndefined();
  });
});

describe('files written for the share sheet', () => {
  it('leave when the next one is written', async () => {
    await m.native.saveText('cals-and-reps-backup-2026-12-01.json', 'old', 'application/json');
    phone.files.set('someone-elses.jpg', 'x');
    await m.native.saveText('cals-and-reps-backup-2026-12-22.json', 'new', 'application/json');
    expect([...phone.files.keys()].sort()).toEqual(['cals-and-reps-backup-2026-12-22.json', 'someone-elses.jpg']);
  });
});

describe('reminders with notifications off', () => {
  it('say so on the card, with a way to turn them on', async () => {
    phone.display = phone.answer = 'denied';
    m.app.setState(person({ remind: { log: '20:30' } }));
    const { syncReminders, remindCard } = await import('../src/views/remind');
    await syncReminders();
    expect(remindCard()).toContain('Notifications are off for this app');
    expect(remindCard()).toContain('data-act="remindon"');
    // Turned on in Android's settings: the next look puts it right.
    phone.display = 'granted';
    await syncReminders();
    expect(remindCard()).not.toContain('Notifications are off');
    expect(phone.planned.length).toBeGreaterThan(0);
  });
  it('are quiet when no reminder is on', async () => {
    phone.display = 'denied';
    m.app.setState(person());
    const { syncReminders, remindCard } = await import('../src/views/remind');
    await syncReminders();
    expect(remindCard()).not.toContain('Notifications are off');
  });
});

describe('counting', () => {
  it('forgets what was counted when all data is deleted', async () => {
    forgot.n = 0;
    await wipe();
    expect(forgot.n).toBe(1);
  });
});
