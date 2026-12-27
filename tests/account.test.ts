import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Op } from '../src/sync/records';

// Signing in and out on real phones: two of them, bad networks, sessions that run out (bug hunt, 21 December 2026).
// Supabase and Google are stood in for; the account's records are kept here with the rules of the SQL migrations.

const net = vi.hoisted(() => ({
  online: true,
  /** The access token runs out after an hour; only the network can renew it. */
  expired: false,
  rows: new Map<string, { kind: string; id: string; data: unknown; rev: number; deleted: boolean }>(),
  rev: 0,
  signedOut: [] as unknown[],
  /** No room left in the account: a batch with something new is refused, as sync_push refuses it. */
  full: false,
  /** The account was deleted on the website or on another phone. This phone's session is good for up to an hour more. */
  gone: false,
  /** What the library tells the app about the session (onAuthStateChange). */
  heard: [] as ((event: string) => void)[],
  /** The saved session cannot be renewed any more (the account is gone): the library finds out when it is asked. */
  revoked: false,
  /** The connection stalls: a request to delete the account gets no answer until it is given up. */
  stalled: false,
  /** How many more requests are answered before the signal is gone. */
  left: Infinity,
  /** How often the account was asked for what is new. */
  asked: 0,
  /** What Google's own sign-in answers with instead of a sign-in, and what it was told on signing out. */
  no: '',
  google: [] as unknown[],
}));
/** The library found that the session cannot be renewed, and has taken it off the phone. */
function sessionEnded() {
  localStorage.removeItem('calsandreps-auth');
  net.heard.forEach((f) => f('SIGNED_OUT'));
}
const user = { id: 'u1', email: 'person@example.com' };
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client' }));
vi.mock('@capacitor/core', async (orig) => {
  const m = await orig<Record<string, any>>();
  return { ...m, Capacitor: { ...m.Capacitor, isNativePlatform: () => true } };
});
vi.mock('@capgo/capacitor-social-login', () => ({ SocialLogin: { initialize: async () => {}, logout: async (o: unknown) => void net.google.push(o), login: async () => (net.no ? Promise.reject(new Error(net.no)) : { result: { idToken: 't' } }) } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithIdToken: async () => (localStorage.setItem('calsandreps-auth', JSON.stringify({ user })), { error: null }),
      getSession: async () => (net.revoked && localStorage.getItem('calsandreps-auth') && sessionEnded(), !localStorage.getItem('calsandreps-auth') || (net.expired && !net.online) ? { data: { session: null }, error: net.expired ? new Error('fetch failed') : null } : { data: { session: { user } }, error: null }),
      // As the real library does: only "local" is sure to sign this phone out with no network.
      signOut: async (o?: { scope?: string }) => {
        net.signedOut.push(o);
        if (net.online || o?.scope === 'local') {
          localStorage.removeItem('calsandreps-auth');
          net.heard.forEach((f) => f('SIGNED_OUT'));
        }
        return { error: net.online ? null : new Error('fetch failed') };
      },
      onAuthStateChange: (f: (event: string) => void) => (net.heard.push(f), { data: { subscription: { unsubscribe: () => {} } } }),
    },
    // As the real library: a request can be given a signal that ends it, and an ended one answers with an error.
    rpc: (fn: string, a: { ops?: Op[]; after_rev?: number }) => {
      let signal: AbortSignal | undefined;
      const b = {
        abortSignal: (s: AbortSignal) => ((signal = s), b),
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) =>
          (fn === 'delete_my_account' && net.stalled
            ? new Promise((res) => signal?.addEventListener('abort', () => res({ data: null, error: { message: 'AbortError: signal is aborted without reason' } })))
            : answer(fn, a)
          ).then(ok, no),
      };
      return b;
    },
  }),
}));
const answer = vi.hoisted(
  () =>
    async function answer(fn: string, a: { ops?: Op[]; after_rev?: number }) {
      if (fn === 'sync_pull') net.asked++;
      if (!net.online || net.left-- <= 0) return { data: null, error: { message: 'fetch failed' } };
      if (fn === 'delete_my_account') return (net.rows.clear(), { data: null, error: null });
      if (net.gone) return fn === 'sync_push' ? { data: null, error: { message: 'insert or update on table "sync_records" violates foreign key constraint "sync_records_user_id_fkey"', code: '23503' } } : { data: [], error: null };
      if (fn === 'sync_push' && net.full && a.ops!.some((op) => !net.rows.has(`${op.kind}/${op.id}`))) return { data: null, error: { message: 'account full', code: 'P0001' } };
      if (fn === 'sync_push')
        return {
          error: null,
          data: a.ops!.map((op) => {
            const k = `${op.kind}/${op.id}`;
            const old = net.rows.get(k);
            if (!old?.deleted || op.fresh) net.rows.set(k, { kind: op.kind, id: op.id, data: op.deleted ? null : structuredClone(op.data), rev: ++net.rev, deleted: !!op.deleted });
            const { data: _d, ...r } = net.rows.get(k)!;
            return r;
          }),
        };
      return { error: null, data: [...net.rows.values()].filter((r) => r.rev > a.after_rev!).sort((x, y) => x.rev - y.rev).map((r) => structuredClone(r)) };
    },
);

const ls = new Map<string, string>();
const listeners: Record<string, Set<() => void>> = {};
const on = (e: string, f: () => void) => void (listeners[e] ??= new Set()).add(f);
const fire = (e: string) => [...(listeners[e] ?? [])].forEach((f) => f());
const today = () => new Date().toLocaleDateString('en-CA');

/** The app as after opening it on this phone: fresh modules, the same stores. */
async function open(s?: (d: ReturnType<typeof import('../src/state').defaultState>) => void) {
  vi.resetModules();
  Object.keys(listeners).forEach((k) => delete listeners[k]);
  const app = await import('../src/app');
  const state = await import('../src/state');
  const account = await import('../src/sync/account');
  const hook = await import('../src/sync/hook');
  const d = await state.loadState();
  s?.(d);
  app.setState(d);
  return { app, state, account, hook };
}
/** Another phone of the same person logs something and syncs. */
const other = (kind: string, id: string, data: unknown) => net.rows.set(`${kind}/${id}`, { kind, id, data, rev: ++net.rev, deleted: data === null });
const inAccount = (k: string) => (net.rows.get(k)?.deleted === false ? net.rows.get(k)!.data : undefined);
const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 90, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' as const };
/** What every lookup in the page answers with: a message is the last thing written into it. */
let page: { innerHTML: string };
const said = () => page.innerHTML.replace(/<[^>]+>/g, '');

beforeEach(() => {
  Object.assign(net, { online: true, expired: false, rev: 0, rows: new Map(), signedOut: [], full: false, gone: false, heard: [], revoked: false, stalled: false, left: Infinity, asked: 0, no: '', google: [] });
  ls.clear();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) });
  const el = { classList: { toggle: () => {}, contains: () => false, add: () => {}, remove: () => {} }, dataset: {}, style: { setProperty: () => {} }, innerHTML: '', querySelector: () => null };
  page = el;
  vi.stubGlobal('document', { addEventListener: on, removeEventListener: (e: string, f: () => void) => listeners[e]?.delete(f), getElementById: () => null, querySelector: () => el, querySelectorAll: () => [], activeElement: null, body: el, documentElement: el, visibilityState: 'visible' });
  vi.stubGlobal('window', { setTimeout, scrollTo: () => {}, scrollY: 0 });
  vi.stubGlobal('location', { hash: '#today', search: '', hostname: 'localhost' });
  vi.stubGlobal('addEventListener', on);
  vi.stubGlobal('removeEventListener', (e: string, f: () => void) => listeners[e]?.delete(f));
  vi.stubGlobal('navigator', { get onLine() { return net.online; } });
});
afterEach(() => vi.unstubAllGlobals());

describe('signing out', () => {
  it('and removing the data is refused while something was not uploaded, network or not', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.online = false;
    p.app.S.weights[today()] = 84.6;
    expect(await p.account.signOut(true)).toMatch(/not uploaded yet/);
    expect(p.app.S.weights[today()]).toBe(84.6);
    net.online = true;
    expect(await p.account.signOut(true)).toBe('ok');
    expect(p.app.S.profile).toBeNull();
    expect(inAccount(`weight/${today()}`)).toEqual({ kg: 84.6 });
  });

  // "Connect to the internet, then sign out again" was the answer every time, with a connection.
  it('and removing the data names what is too large for the account, and goes on once that is gone', async () => {
    const p = await open((d) => {
      d.profile = profile;
      d.myFoods = [{ id: 'u-1', name: 'Mum\'s poha', src: 'u', v: [180], portions: [['x'.repeat(70_000), 100]] }];
    });
    await p.account.signIn();
    expect(await p.account.signOut(true)).toBe('Mum\'s poha is too large for your account. Shorten or delete it, then sign out again.');
    expect(p.app.S.myFoods).toHaveLength(1);
    net.online = false;
    p.app.S.weights[today()] = 84.6;
    expect(await p.account.signOut(true)).toMatch(/Connect to the internet/);
    net.online = true;
    p.app.S.myFoods = [];
    expect(await p.account.signOut(true)).toBe('ok');
  });

  it('signs out this phone only, also with no network', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.online = false;
    expect(await p.account.signOut(false)).toBe('ok');
    expect(net.signedOut).toEqual([{ scope: 'local' }]);
    expect(p.hook.signedInHere()).toBe(false);
  });

  it('also tells Google’s part of the app, which keeps a token of its own', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    expect(await p.account.signOut(false)).toBe('ok');
    await vi.waitFor(() => expect(net.google).toEqual([{ provider: 'google' }]));
  });

  it('and removing the data leaves no copy of it on the phone', async () => {
    const p = await open((d) => ((d.profile = profile), (d.weights['2026-12-01'] = 91.4)));
    await p.account.signIn();
    const { loadBackup } = await import('../src/sync/store');
    expect((await loadBackup())?.state.weights).toEqual({ '2026-12-01': 91.4 });
    await p.account.signOut(true);
    expect(await loadBackup()).toBeNull();
    expect((await p.state.loadState()).weights).toEqual({});
  });

  it('leaves the photos of meals, which are in no account, for the day the person comes back', async () => {
    const p = await open((d) => (d.profile = profile)),
      kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    await p.account.signIn();
    expect(await p.account.signOut(true)).toBe('ok');
    expect(+kept.get('cutto90.photoswait')! - Date.now()).toBeGreaterThan(29 * 86_400_000);
    const { clearPhone } = await import('../src/clear');
    await clearPhone(); // "Delete all my data" waits for nobody
    expect(kept.has('cutto90.photoswait')).toBe(false);
  });

  it('then signing in to the same account again sends what was changed meanwhile, and brings no deleted food back', async () => {
    const p = await open((d) => {
      d.profile = profile;
      d.weights['2026-12-20'] = 85;
      d.days['2026-12-20'] = { e: [{ id: 'x1', slot: 'b', name: 'Dal', fid: null, g: null, v: [300], t: 1 }] };
    });
    await p.account.signIn();
    await p.account.signOut(false);
    p.app.S.weights['2026-12-20'] = 84; // corrected on this phone while signed out
    other('entry', 'x1', null); // deleted on the other phone
    await p.account.signIn();
    expect(p.app.S.weights['2026-12-20']).toBe(84);
    expect(inAccount('weight/2026-12-20')).toEqual({ kg: 84 });
    expect(p.app.S.days['2026-12-20'].e).toEqual([]);
    expect(inAccount('entry/x1')).toBeUndefined();
  });
});

// Signed out, the app starts without the sync code, and old food logs leave the phone all the same. At the next sign-in
// the account was told that they had been deleted.
describe('an account with no room left', () => {
  it('says so, keeps what is logged on the phone, and sends it once there is room', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.full = true;
    p.app.S.weights[today()] = 84.6;
    await p.hook.syncNow();
    expect(p.hook.syncStatus()).toEqual({ state: 'full' });
    expect(p.app.S.weights[today()]).toBe(84.6);
    expect(inAccount(`weight/${today()}`)).toBeUndefined();
    net.full = false;
    await p.hook.syncNow();
    expect(p.hook.syncStatus()?.state).toBe('synced');
    expect(inAccount(`weight/${today()}`)).toEqual({ kg: 84.6 });
  });

  it('never has this phone\'s data removed at sign-out, and says why', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.full = true;
    p.app.S.weights[today()] = 84.6;
    expect(await p.account.signOut(true)).toBe('Your account is full, so it does not hold everything on this phone.');
    expect(p.app.S.weights[today()]).toBe(84.6);
    expect(p.hook.syncRunning()).toBe(true);
    expect(await p.account.signOut(false)).toBe('ok');
    expect(p.app.S.weights[today()]).toBe(84.6);
  });

  // A food log leaves the phone 13 months later, "once the account has it". One that only waits to go up is not there yet.
  it('keeps old food logs on the phone for as long as they could not go up', async () => {
    const old = new Date(Date.now() - 500 * 864e5).toLocaleDateString('en-CA');
    const p = await open((d) => {
      d.profile = profile;
      for (let i = 0; i < 400; i++) d.days[new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA')] = { e: [], w: 250 };
    });
    await p.account.signIn();
    net.full = true;
    p.app.S.days[old] = { e: [{ id: 'old1', slot: 'b', name: 'Dal', fid: null, g: null, v: [300], t: 1 }], w: 500 };
    await p.hook.syncNow();
    await p.app.flushSave();
    expect(inAccount('entry/old1')).toBeUndefined();
    const again = await open();
    await again.account.resumeSync();
    expect(again.app.S.days[old]?.e.map((e) => e.id)).toEqual(['old1']);
    expect(again.hook.syncStatus()).toEqual({ state: 'full' });
    net.full = false;
    await again.hook.syncNow();
    expect(inAccount('entry/old1')).toBeTruthy();
    // now the account has it, so it may leave the phone at the next start
    await again.app.flushSave();
    const later = await open();
    await later.account.resumeSync();
    expect(later.app.S.days[old]).toBeUndefined();
    expect(inAccount('entry/old1')).toBeTruthy();
  });
});

// 23 December 2026, with the web page for deleting an account: the phone used to say "Couldn’t sync. It tries again by
// itself." for ever, with the deleted account's email still on the card.
describe('an account that was deleted somewhere else', () => {
  afterEach(() => void vi.useRealTimers());
  it('signs this phone out at the next upload, keeps everything on it, and says so', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.gone = true;
    p.app.S.weights[today()] = 84.6;
    await p.hook.syncNow();
    expect(p.hook.syncRunning()).toBe(false);
    await vi.waitFor(() => expect(p.hook.signedInHere()).toBe(false));
    expect(p.app.S.weights[today()]).toBe(84.6);
    expect(p.app.S.profile).toEqual(profile);
    expect(said()).toBe('Your account was deleted, so this phone is signed out. Everything you logged is still on this phone.');
    // nothing is taken to be in an account any more: with one made later, everything goes up again
    const { loadMeta } = await import('../src/sync/store');
    await vi.waitFor(async () => expect(await loadMeta()).toEqual({ cursor: 0, outbox: [], base: {}, started: false }));
    // and the next time the app is opened it is simply signed out
    await p.app.flushSave();
    const again = await open();
    await again.account.resumeSync();
    expect(again.hook.syncRunning()).toBe(false);
    expect(again.app.S.weights[today()]).toBe(84.6);
  });

  it('signs this phone out when its session can no longer be renewed, and keeps everything on it', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    p.app.S.weights[today()] = 84.6;
    vi.useFakeTimers();
    sessionEnded();
    await vi.advanceTimersByTimeAsync(3000);
    vi.useRealTimers();
    expect(p.hook.syncRunning()).toBe(false);
    expect(p.app.S.weights[today()]).toBe(84.6);
    expect(said()).toBe('This phone was signed out of your account. Everything you logged is still on this phone.');
  });

  // The likeliest way: the account is deleted on the website, and the app on the phone is opened the next day.
  it('says so when the app is opened after its session ended while it was closed', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    p.app.S.weights[today()] = 84.6;
    await p.app.flushSave();
    net.revoked = true;
    const again = await open();
    page.innerHTML = '';
    await again.account.resumeSync();
    expect(again.hook.syncRunning()).toBe(false);
    expect(again.hook.signedInHere()).toBe(false);
    expect(again.app.S.weights[today()]).toBe(84.6);
    expect(said()).toBe('This phone was signed out of your account. Everything you logged is still on this phone.');
  });

  it('says nothing at the start of a phone that is signed out, or one whose session only waits for a network', async () => {
    const p = await open((d) => (d.profile = profile));
    page.innerHTML = '';
    await p.account.resumeSync();
    expect(said()).toBe('');
    await p.account.signIn();
    await p.app.flushSave();
    Object.assign(net, { expired: true, online: false });
    const again = await open();
    page.innerHTML = '';
    await again.account.resumeSync();
    expect(said()).not.toContain('signed out');
    expect(again.hook.syncRunning()).toBe(true);
  });

  // Two windows of the website: "Sign out and remove it from this phone" in one ends the session of both, and then
  // empties the phone. The other window must not say meanwhile that everything is still there.
  it('does not say that everything is still here when another window took it off the phone', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    page.innerHTML = '';
    vi.useFakeTimers();
    sessionEnded();
    await vi.advanceTimersByTimeAsync(100);
    expect(p.hook.syncRunning()).toBe(false);
    expect(said()).not.toContain('still on this phone');
    p.app.setState((await import('../src/state')).defaultState()); // what the other window saved arrives
    await vi.advanceTimersByTimeAsync(3000);
    expect(said()).not.toContain('signed out of your account');
  });

  it('is not what signing out on this phone looks like', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    page.innerHTML = '';
    expect(await p.account.signOut(false)).toBe('ok');
    expect(said()).toBe('');
    await p.account.signIn();
    expect(await p.account.deleteAccount()).toBe('ok');
    expect(said()).toBe('');
  });
});

describe('old food logs leaving a phone that is signed out', () => {
  const old = new Date(Date.now() - 500 * 864e5).toLocaleDateString('en-CA');
  const signedOut = async () => {
    const p = await open((d) => {
      d.profile = profile;
      d.days[old] = { e: [{ id: 'old1', slot: 'b', name: 'Dal', fid: null, g: null, v: [300], t: 1 }], w: 500 };
      for (let i = 0; i < 400; i++) d.days[new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA')] = { e: [], w: 250 };
    });
    await p.account.signIn();
    await p.account.signOut(false);
    const again = await open();
    return { ...again, clear: await import('../src/clear') };
  };
  it('stay in the account when the same person signs in again', async () => {
    const p = await signedOut();
    await p.clear.pruneSignedOut();
    expect(p.app.S.days[old]).toBeUndefined();
    await p.app.flushSave();
    await p.account.signIn();
    await p.hook.syncNow();
    expect(inAccount('entry/old1')).toBeTruthy();
    expect(inAccount(`day/${old}`)).toBeTruthy();
  });
  it('stay on the phone for now when that cannot be noted', async () => {
    const p = await signedOut();
    const works = globalThis.indexedDB;
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('refused'); } });
    await p.clear.pruneSignedOut();
    vi.stubGlobal('indexedDB', works);
    expect(p.app.S.days[old].e).toHaveLength(1);
  });
  it('leave a phone that never signed in as before', async () => {
    const p = await open((d) => {
      d.days[old] = { e: [], w: 500 };
      for (let i = 0; i < 400; i++) d.days[new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA')] = { e: [], w: 250 };
    });
    await (await import('../src/clear')).pruneSignedOut();
    expect(p.app.S.days[old]).toBeUndefined();
    expect(Object.keys(p.app.S.days)).toHaveLength(400);
  });
});

describe('opening the app signed in', () => {
  it('with no network and a session that has run out still syncs once the network is back', async () => {
    const first = await open((d) => (d.profile = profile));
    await first.account.signIn();
    await first.app.flushSave();

    net.online = false;
    net.expired = true;
    const p = await open();
    await p.account.resumeSync();
    expect(p.hook.syncRunning()).toBe(true);
    expect(p.hook.syncEmail()).toBe('person@example.com');
    expect(p.hook.syncStatus()).toEqual({ state: 'offline' });
    p.app.S.weights[today()] = 84.6;
    net.online = true;
    fire('online');
    await p.hook.syncNow();
    expect(inAccount(`weight/${today()}`)).toEqual({ kg: 84.6 });
  });

  it('applies the vibration chosen on another phone at once', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    const native = await import('../src/native');
    const vibrate = vi.fn();
    Object.assign(navigator, { vibrate });
    other('profile', 'prefs', { value: { ...p.app.S.prefs, haptics: false } });
    await p.hook.syncNow();
    native.haptic('tap');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('keeps food logs older than 13 months in the account when they leave the phone', async () => {
    const old = new Date(Date.now() - 500 * 864e5).toLocaleDateString('en-CA');
    const p = await open((d) => {
      d.profile = profile;
      d.days[old] = { e: [{ id: 'old1', slot: 'b', name: 'Dal', fid: null, g: null, v: [300], t: 1 }], w: 500 };
      for (let i = 0; i < 400; i++) d.days[new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA')] = { e: [], w: 250 };
    });
    await p.account.signIn();
    await p.app.flushSave();
    const again = await open();
    await again.account.resumeSync();
    expect(again.app.S.days[old]).toBeUndefined();
    await again.hook.syncNow();
    expect(inAccount('entry/old1')).toBeTruthy();
    expect(inAccount(`day/${old}`)).toBeTruthy();
  });
});

// The welcome has had "Sign in with Google" since 26 December 2026, so a phone can sign in before it has anything of its own.
describe('signing in on a new phone', () => {
  const theirs = () => {
    other('profile', 'targets', { value: { kcal: 1730, protein: 120, carbs: 180, fat: 50, fibre: 30, custom: true } });
    other('profile', 'profile', { value: profile });
    other('weight', '2026-12-01', { kg: 84 });
  };
  it('shows Today with what is in the account', async () => {
    theirs();
    const p = await open();
    p.app.route();
    expect(p.app.tab).toBe('welcome');
    const told: string[] = [];
    expect(await p.account.signIn(() => told.push(p.app.tab))).toBe('ok');
    expect(told).toEqual(['welcome']); // the person hears that it worked before the data is there
    expect(p.app.tab).toBe('today');
    expect([p.app.S.targets.kcal, p.app.S.weights]).toEqual([1730, { '2026-12-01': 84 }]);
  });
  it('shows what has come when the signal goes in the middle, and gets the rest later', async () => {
    theirs();
    const p = await open();
    p.app.route();
    net.left = 1;
    expect(await p.account.signIn()).toBe('ok');
    expect(p.hook.syncStatus()?.state).toBe('error');
    expect(p.app.tab).toBe('today');
    net.left = Infinity;
    await p.hook.syncNow();
    expect(p.hook.syncStatus()?.state).toBe('synced');
  });
  it('stays at the welcome when the account is empty, and puts nothing into it', async () => {
    const p = await open();
    p.app.route();
    expect(await p.account.signIn()).toBe('ok');
    expect(p.app.tab).toBe('welcome');
    expect(net.rows.size).toBe(0);
  });
});

describe('why nobody is signed in', () => {
  it('is said in plain words', async () => {
    const p = await open((d) => (d.profile = profile));
    const why = async (no: string) => ((net.no = no), p.account.signIn());
    expect(await why('Google Sign-In cancelled by user')).toBe('Sign-in cancelled');
    expect(await why('Google Sign-In failed: [16] Account reauth failed.')).toBe('Couldn’t sign in with Google. Try again.');
    // The key a build was signed with is not in the project at Google, or not for long.
    expect(await why('Google Sign-In failed: Google Cloud OAuth is not configured for this installed build ([28444] Developer console is not set up correctly.).')).toBe('Google doesn’t know this version of the app yet. Try again in a few hours.');
    net.online = false;
    expect(await why('')).toBe('You’re offline. Connect to the internet to sign in.');
    expect(p.hook.signedInHere()).toBe(false);
  });
});

// A window of the website that is looked at again starts syncing when another one has signed in, and so does the start itself.
describe('two starts at the same time', () => {
  it('make one engine, not two side by side on the same log', async () => {
    const first = await open((d) => (d.profile = profile));
    await first.account.signIn();
    await first.app.flushSave();
    net.asked = 0;
    const p = await open();
    await Promise.all([p.account.resumeSync(), p.account.resumeSync()]);
    expect(net.asked).toBe(1);
    expect(p.hook.syncStatus()?.state).toBe('synced');
  });
});

// Found while reading the page for deleting an account (23 December 2026): the request had no time limit, so on a
// connection that stalls the button said nothing for minutes.
describe('deleting the account on a connection that stalls', () => {
  const timeout = AbortSignal.timeout;
  afterEach(() => {
    AbortSignal.timeout = timeout;
    vi.useRealTimers();
  });
  it('gives up after 20 seconds, says so, and leaves the phone signed in', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.stalled = true;
    (AbortSignal as { timeout?: unknown }).timeout = undefined; // as a phone before Chrome 103 does it, with a clock the test can turn
    vi.useFakeTimers();
    let answer: string | undefined;
    void p.account.deleteAccount().then((r) => (answer = r));
    await vi.advanceTimersByTimeAsync(19_999);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe('Couldn’t delete the account. Check your connection and try again.');
    expect(p.hook.syncRunning()).toBe(true);
    vi.useRealTimers();
    net.stalled = false;
    expect(await p.account.deleteAccount()).toBe('ok');
    expect(p.hook.syncRunning()).toBe(false);
  });
});
