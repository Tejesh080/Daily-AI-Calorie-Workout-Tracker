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
  gone: false as boolean | 'words',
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
  /** Told at each of those requests. */
  onPull: null as (() => void) | null,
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
/** Who Google signs in on this phone, and each person's records at the server while somebody else is on. */
const who = vi.hoisted(() => ({ now: { id: 'u1', email: 'person@example.com' }, rows: new Map<string, unknown>() }));
function nowIs(u: typeof user) {
  who.rows.set(who.now.id, net.rows);
  who.now = u;
  net.rows = (who.rows.get(u.id) as typeof net.rows) ?? new Map();
}
const mum = { id: 'u2', email: 'mum@example.com' };
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client' }));
vi.mock('@capacitor/core', async (orig) => {
  const m = await orig<Record<string, any>>();
  return { ...m, Capacitor: { ...m.Capacitor, isNativePlatform: () => true } };
});
vi.mock('@capgo/capacitor-social-login', () => ({ SocialLogin: { initialize: async () => {}, logout: async (o: unknown) => void net.google.push(o), login: async () => (net.no ? Promise.reject(new Error(net.no)) : { result: { idToken: 't' } }) } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithIdToken: async () => (localStorage.setItem('calsandreps-auth', JSON.stringify({ user: who.now })), { error: null }),
      getSession: async () => (net.revoked && localStorage.getItem('calsandreps-auth') && sessionEnded(), !localStorage.getItem('calsandreps-auth') || (net.expired && !net.online) ? { data: { session: null }, error: net.expired ? new Error('fetch failed') : null } : { data: { session: { user: who.now } }, error: null }),
      getUser: async () => (!net.online ? { data: { user: null }, error: new Error('fetch failed') } : net.gone ? { data: { user: null }, error: net.gone === 'words' ? { message: 'User from sub claim in JWT does not exist', status: 403 } : { code: 'user_not_found', status: 403 } } : { data: { user: who.now }, error: null }),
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
    rpc: (fn: string, a: { ops?: Op[]; after_rev?: number; max_rows?: number }) => {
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
    async function answer(fn: string, a: { ops?: Op[]; after_rev?: number; max_rows?: number }) {
      if (fn === 'sync_pull') {
        net.asked++;
        net.onPull?.();
      }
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
      return { error: null, data: [...net.rows.values()].filter((r) => r.rev > a.after_rev!).sort((x, y) => x.rev - y.rev).slice(0, a.max_rows).map((r) => structuredClone(r)) };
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
/** Enough weigh-ins at the server that the first page of a download ends with them. */
const years = (n = 499) => {
  for (let i = 0; i < n; i++) other('weight', new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), { kg: 90 });
};
const inAccount = (k: string) => (net.rows.get(k)?.deleted === false ? net.rows.get(k)!.data : undefined);
const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 90, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' as const };
/** What every lookup in the page answers with: a message is the last thing written into it. */
let page: { innerHTML: string };
const said = () => page.innerHTML.replace(/<[^>]+>/g, '');

beforeEach(() => {
  Object.assign(net, { online: true, expired: false, rev: 0, rows: new Map(), signedOut: [], full: false, gone: false, heard: [], revoked: false, stalled: false, left: Infinity, asked: 0, onPull: null, no: '', google: [] });
  who.now = user;
  who.rows.clear();
  ls.clear();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) });
  const el = { classList: { toggle: () => {}, contains: () => false, add: () => {}, remove: () => {} }, dataset: {}, style: { setProperty: () => {} }, innerHTML: '', querySelector: () => null, closest: () => null, setAttribute: () => {} };
  page = el;
  vi.stubGlobal('document', { addEventListener: on, removeEventListener: (e: string, f: () => void) => listeners[e]?.delete(f), getElementById: () => null, querySelector: () => el, querySelectorAll: () => [], activeElement: null, body: el, documentElement: el, visibilityState: 'visible' });
  vi.stubGlobal('window', { addEventListener: on, setTimeout, scrollTo: () => {}, scrollY: 0 });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }));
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
    await vi.waitFor(async () => expect(await loadMeta()).toEqual({ cursor: 0, outbox: [], base: {}, started: false, who: expect.any(String) })); // nothing of the account, only whose it was
    // and the next time the app is opened it is simply signed out
    await p.app.flushSave();
    const again = await open();
    await again.account.resumeSync();
    expect(again.hook.syncRunning()).toBe(false);
    expect(again.app.S.weights[today()]).toBe(84.6);
  });

  // 27 December 2026: it said "Synced just now" for up to an hour, and signing out then took the only copy there was.
  it('is noticed with nothing to send, when the person syncs or the app is opened', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.gone = true;
    await p.hook.syncNow();
    expect(p.hook.syncRunning()).toBe(false);
    expect(p.app.S.profile).toEqual(profile);
    expect(said()).toContain('Your account was deleted');
  });
  it('never takes the last copy with it: signing out asks first whether the account is there', async () => {
    const p = await open((d) => ((d.profile = profile), (d.weights['2026-12-01'] = 91)));
    await p.account.signIn();
    await p.hook.syncNow();
    expect(p.hook.syncStatus()?.state).toBe('synced');
    // Deleted a moment after the last look, so nothing on this phone knows of it.
    const real = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(real + 1000);
    net.gone = true;
    expect(await p.account.signOut(true)).toBe('gone');
    vi.restoreAllMocks();
    expect(p.app.S.weights).toEqual({ '2026-12-01': 91 });
    expect(p.hook.syncRunning()).toBe(false);
    expect(said()).toContain('Everything you logged is still on this phone');
  });
  it('is known by the words of the server too, where the library has no code for them', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.gone = 'words';
    expect(await p.account.signOut(true)).toBe('gone');
    expect(p.app.S.profile).toEqual(profile);
  });
  it('is not taken for one when the server does not answer: then nothing goes either', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.online = false;
    expect(await p.account.signOut(true)).toMatch(/Couldn’t reach your account/);
    expect(p.app.S.profile).toEqual(profile);
    expect(p.hook.syncRunning()).toBe(true);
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

  it('keeps a change made without a signal to a food log older than 13 months until the account has it', async () => {
    const old = new Date(Date.now() - 500 * 864e5).toLocaleDateString('en-CA');
    const p = await open((d) => {
      d.profile = profile;
      d.days[old] = { e: [{ id: 'old1', slot: 'b', name: 'Dal', fid: null, g: 100, v: [300], t: 1 }] };
      for (let i = 0; i < 400; i++) d.days[new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA')] = { e: [], w: 250 };
    });
    await p.account.signIn();
    net.online = false;
    p.app.S.days[old].e[0].g = 250;
    p.app.save();
    await p.app.flushSave();
    const again = await open();
    await again.account.resumeSync();
    expect(again.app.S.days[old]?.e[0].g).toBe(250);
    net.online = true;
    await again.hook.syncNow();
    expect((inAccount('entry/old1') as { g: number }).g).toBe(250);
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
  // 2 January 2027: on a slow line the questions come up before the account has arrived.
  it('opens Today as soon as the account says who it is, while the rest still comes', async () => {
    other('profile', 'profile', { value: profile });
    years();
    other('weight', '2026-12-01', { kg: 84 });
    const p = await open();
    p.app.route();
    const seen: string[] = [];
    net.onPull = () => void seen.push(p.app.tab);
    expect(await p.account.signIn()).toBe('ok');
    expect(seen.slice(0, 2)).toEqual(['welcome', 'today']);
    expect(p.app.S.weights['2026-12-01']).toBe(84);
  });
  it('keeps the targets and the settings of the account when the questions are answered before all of it is here', async () => {
    const mine = { kcal: 1730, protein: 120, carbs: 180, fat: 50, fibre: 30, custom: true };
    other('profile', 'targets', { value: mine });
    other('profile', 'prefs', { value: { gymDays: [2, 5], move: 'gym' } });
    years();
    other('profile', 'profile', { value: profile });
    net.left = 1;
    const p = await open();
    p.app.route();
    expect(await p.account.signIn()).toBe('ok');
    expect(p.hook.syncStatus()?.state).toBe('error');
    expect(p.app.tab).toBe('welcome');
    const { applyWelcome } = await import('../src/views/welcome');
    applyWelcome({ ...profile, startKg: 60 }, 'veg', false);
    net.left = Infinity;
    await p.hook.syncNow();
    expect(p.hook.syncStatus()?.state).toBe('synced');
    expect(p.app.S.profile?.startKg).toBe(90);
    expect(p.app.S.targets).toMatchObject({ kcal: 1730, custom: true });
    expect([p.app.S.prefs.gymDays, p.app.S.prefs.move]).toEqual([[2, 5], 'gym']);
    expect(inAccount('profile/targets')).toEqual({ value: mine });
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

// 27 December 2026: Priya signed out and kept her log on the family's phone, Mum signed in, and Priya's whole log went into
// Mum's account without a question, and from there to Mum's own phone.
describe('two people on one phone', () => {
  const weights = () => Object.keys(Object.fromEntries([...net.rows].filter(([k, r]) => k.startsWith('weight/') && !r.deleted)));
  /** Priya logs, signs out and keeps it open; then Mum signs in, and says whose log it is. */
  async function mumSignsIn(says: 'add' | 'aside', unsent = false, also: (s: ReturnType<typeof import('../src/state').defaultState>) => void = () => {}) {
    nowIs(mum);
    other('profile', 'profile', { value: { ...profile, startKg: 70 } });
    other('weight', '2026-12-05', { kg: 70 });
    nowIs(user);
    const p = await open((d) => ((d.profile = profile), (d.weights['2026-12-01'] = 90)));
    await p.account.signIn();
    await p.account.signOut(false);
    if (unsent) p.app.S.weights['2026-12-02'] = 89.5;
    if (unsent) also(p.app.S);
    nowIs(mum);
    const asked = vi.fn(async () => says);
    p.hook.onOtherLog(asked);
    await p.account.signIn();
    expect(asked).toHaveBeenCalledTimes(1);
    return p;
  }
  it('keep their logs apart, and what the first one never sent waits for them', async () => {
    const p = await mumSignsIn('aside', true);
    expect(p.app.S.weights).toEqual({ '2026-12-05': 70 });
    expect(p.app.S.profile?.startKg).toBe(70);
    expect(weights()).toEqual(['weight/2026-12-05']);
    // Mum signs out, which takes her own from the phone and not what waits here for Priya.
    expect(await p.account.signOut(true)).toBe('ok');
    nowIs(user);
    await p.account.signIn();
    expect(p.app.S.weights).toEqual({ '2026-12-01': 90, '2026-12-02': 89.5 });
    expect(weights().sort()).toEqual(['weight/2026-12-01', 'weight/2026-12-02']);
    const { loadAside } = await import('../src/sync/store');
    expect(await loadAside('u1')).toBeNull();
  });
  // 2 January 2027: there is no profile yet, so nobody was asked whose it is, and it went up into the next account.
  it('never get what had come of the other one’s account when its first download broke off', async () => {
    other('profile', 'targets', { value: { kcal: 1730, protein: 120, carbs: 180, fat: 50, fibre: 30, custom: true } });
    years();
    other('profile', 'profile', { value: profile });
    net.left = 1;
    const p = await open();
    p.app.route();
    await p.account.signIn();
    expect(Object.keys(p.app.S.weights)).toHaveLength(499);
    await p.account.signOut(false);
    net.left = Infinity;
    nowIs(mum);
    const asked = vi.fn(async () => 'aside' as const);
    p.hook.onOtherLog(asked);
    await p.account.signIn();
    expect(asked).not.toHaveBeenCalled();
    expect([p.app.S.weights, p.app.S.targets.kcal === 1730, net.rows.size]).toEqual([{}, false, 0]);
    // Its own person gets all of it, here too.
    await p.account.signOut(true);
    nowIs(user);
    await p.account.signIn();
    expect([Object.keys(p.app.S.weights).length, p.app.S.targets.kcal, p.app.S.profile?.startKg]).toEqual([499, 1730, 90]);
  });
  it('need nothing kept when the first account has it all', async () => {
    const p = await mumSignsIn('aside');
    expect(p.app.S.weights).toEqual({ '2026-12-05': 70 });
    const { asideWaits } = await import('../src/sync/aside');
    expect(asideWaits()).toBe(false);
  });
  it('are one person with two accounts when they say so', async () => {
    const p = await mumSignsIn('add');
    expect(p.app.S.weights).toEqual({ '2026-12-01': 90, '2026-12-05': 70 });
    expect(weights().sort()).toEqual(['weight/2026-12-01', 'weight/2026-12-05']);
  });
  it('give back what waits also to a phone that has a log of its own by then', async () => {
    const p = await mumSignsIn('aside', true);
    await p.account.signOut(true);
    p.app.S.profile = profile;
    p.app.S.weights['2026-12-10'] = 88; // started without an account
    nowIs(user);
    await p.account.signIn();
    expect(Object.keys(p.app.S.weights).sort()).toEqual(['2026-12-01', '2026-12-02', '2026-12-10']);
  });
  it('give back the workouts saved and the notes that waited, beside what the log has by then', async () => {
    const p = await mumSignsIn('aside', true, (s) => (s.prefs = { ...s.prefs, mine: [{ id: 'my1', n: 'Push day', x: [['bench', 3, '8-12', 90]] }], out: ['egg'], notes: { bench: 'Elbows in' } }));
    await p.account.signOut(true);
    p.app.S.profile = profile; // started without an account
    nowIs(user);
    await p.account.signIn();
    expect([p.app.S.prefs.mine?.map((m) => m.n), p.app.S.prefs.out, p.app.S.prefs.notes]).toEqual([['Push day'], ['egg'], { bench: 'Elbows in' }]);
  });
  it('give back the lines typed that waited, in the typed workout the log has for that day by then', async () => {
    const lifted = (k: string) => ({ id: '2026-12-22-line-0', day: 'own', date: '2026-12-22', ex: { [k]: [{ kg: 40, r: 8, ok: 1 as const }] }, name: k, plan: [[k, 1, '8-12', 90] as [string, number, string, number]], t0: 1, done: 1 as const });
    const p = await mumSignsIn('aside', true, (s) => (s.lifts['2026-12-22-line-0'] = lifted('bench')));
    await p.account.signOut(true);
    p.app.S.profile = profile; // started without an account
    p.app.S.lifts['2026-12-22-line-0'] = lifted('squat');
    nowIs(user);
    await p.account.signIn();
    expect(Object.keys(p.app.S.lifts['2026-12-22-line-0'].ex).sort()).toEqual(['bench', 'squat']);
  });
  it('have what came back saved before the copy that waited is let go', async () => {
    const p = await mumSignsIn('aside', true);
    await p.account.signOut(true);
    p.app.S.profile = profile;
    nowIs(user);
    const store = await import('../src/sync/store');
    const drop = store.dropAside;
    let saved: string[] | undefined;
    vi.spyOn(store, 'dropAside').mockImplementation(async (u) => ((saved = Object.keys((await p.state.loadState()).weights)), drop(u)));
    await p.account.signIn();
    expect(saved).toContain('2026-12-02');
  });
  it('are not asked about when it is the same account again, and "Delete all my data" leaves nothing behind', async () => {
    const p = await mumSignsIn('aside', true);
    const asked = vi.fn(async () => 'add' as const);
    p.hook.onOtherLog(asked);
    await p.account.signOut(false);
    await p.account.signIn();
    expect(asked).not.toHaveBeenCalled();
    const { clearPhone } = await import('../src/clear');
    await clearPhone();
    const { loadAside } = await import('../src/sync/store');
    expect(await loadAside('u1')).toBeNull();
  });
});

// The audit of 31 December 2026: an account deleted on the website or on another phone, and the same person signing in here
// again. Google's address is the same and the account is a new one, so the phone asked whose log it was, as of a stranger.
// Its main button, the X and Back all took the only copy there was off the phone.
describe('the same person after the account was deleted elsewhere', () => {
  const again = { id: 'u9', email: 'Person@Example.com' }; // a new account, and a capital letter more
  const log = { '2026-12-01': 90, '2026-12-02': 89.5 };
  /** Signed in with everything in the account. */
  async function signedIn() {
    const p = await open((d) => ((d.profile = profile), Object.assign(d.weights, log)));
    await p.account.signIn();
    await p.app.flushSave();
    return p;
  }
  const ends: Record<string, (p: Awaited<ReturnType<typeof open>>) => Promise<Awaited<ReturnType<typeof open>>>> = {
    'the session ends while the app is open': async (p) => (sessionEnded(), await new Promise((r) => setTimeout(r, 5)), p),
    'the session ended while the app was closed': async () => {
      net.revoked = true;
      const p = await open();
      await p.account.resumeSync();
      net.revoked = false;
      return p;
    },
    'a round finds the account gone': async (p) => {
      net.gone = true;
      p.app.S.weights['2026-12-02'] = 89.5;
      (await import('../src/sync/hook')).syncChanged();
      p.app.S.weights['2026-12-03'] = 89;
      await p.hook.syncNow();
      await vi.waitFor(() => expect(p.hook.signedInHere()).toBe(false));
      delete p.app.S.weights['2026-12-03'];
      net.gone = false;
      return p;
    },
    'the account was deleted from this phone': async (p) => (expect(await p.account.deleteAccount()).toBe('ok'), p),
  };
  /** Signs in, and answers the question about the log, if it comes, as a closed sheet does. */
  async function signInAs(p: Awaited<ReturnType<typeof open>>, u: typeof user) {
    nowIs(u);
    const asked = vi.fn(async () => 'aside' as const);
    p.hook.onOtherLog(asked);
    expect(await p.account.signIn()).toBe('ok');
    return asked;
  }
  for (const [how, end] of Object.entries(ends)) {
    it(`is asked nothing and keeps the log, which goes into the new account: ${how}`, async () => {
      const p = await end(await signedIn());
      expect(p.app.S.weights).toEqual(log);
      const asked = await signInAs(p, again);
      expect(asked).not.toHaveBeenCalled();
      expect(p.app.S.weights).toEqual(log);
      expect(inAccount('weight/2026-12-01')).toEqual({ kg: 90 });
    });
    it(`gets the log back after somebody else used the phone: ${how}`, async () => {
      const p = await end(await signedIn());
      const asked = await signInAs(p, mum);
      expect(asked).toHaveBeenCalledTimes(1);
      expect(p.app.S.weights).toEqual({});
      expect(inAccount('weight/2026-12-01')).toBeUndefined();
      expect(await p.account.signOut(true)).toBe('ok');
      expect(await signInAs(p, again)).not.toHaveBeenCalled();
      expect(p.app.S.weights).toEqual(log);
      expect(inAccount('weight/2026-12-01')).toEqual({ kg: 90 });
    });
  }
  it('also gets it back into a log that was begun meanwhile, whose own numbers stay', async () => {
    const p = await ends['the session ends while the app is open'](await signedIn());
    await signInAs(p, mum);
    await p.account.signOut(true);
    p.app.S.profile = profile;
    p.app.S.weights['2026-12-02'] = 70;
    await signInAs(p, again);
    expect(p.app.S.weights).toEqual({ '2026-12-01': 90, '2026-12-02': 70 });
  });
  it('is known too where the notes are from a version that did not keep whose they were', async () => {
    await signedIn();
    const store = await import('../src/sync/store');
    const { who: _w, ...old } = (await store.loadMeta()) as unknown as Record<string, unknown>;
    await store.saveMeta(old as never);
    const p = await ends['the session ended while the app was closed'](null as never);
    expect(await signInAs(p, again)).not.toHaveBeenCalled();
    expect(p.app.S.weights).toEqual(log);
  });
  it('is noted without the address itself', async () => {
    const p = await signedIn();
    await p.account.deleteAccount();
    const { loadMeta } = await import('../src/sync/store');
    expect(JSON.stringify(await loadMeta())).not.toMatch(/person|example/i);
  });
});

describe('what happens on another phone', () => {
  it('is said when everything was deleted there, instead of a welcome without a word', async () => {
    const p = await open((d) => ((d.profile = profile), (d.weights['2026-12-01'] = 90)));
    await p.account.signIn();
    for (const r of [...net.rows.values()]) other(r.kind, r.id, null);
    await p.hook.syncNow();
    expect(p.app.S.profile).toBeNull();
    expect(p.hook.wentElsewhere.yes).toBe(true);
  });
  it('a full account is said once, at the moment it is full, and the line about it stays until there is room', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    net.full = true;
    p.app.S.weights[today()] = 84;
    page.innerHTML = '';
    await p.hook.syncNow();
    expect(said()).toContain('Your account is full');
    expect(p.hook.accountFull()).toBe(true);
    page.innerHTML = '';
    await p.hook.syncNow();
    expect(said()).not.toContain('Your account is full');
    net.full = false;
    await p.hook.syncNow();
    expect(p.hook.accountFull()).toBe(false);
  });
});

describe('the key for the AI', () => {
  it('says that there is no network, not that nobody is signed in, when a session that ran out cannot be renewed', async () => {
    const p = await open((d) => (d.profile = profile));
    await p.account.signIn();
    Object.assign(net, { online: false, expired: true });
    await expect(p.account.accessToken()).rejects.toThrow();
    Object.assign(net, { online: true, expired: false });
    await p.account.signOut(false);
    expect(await p.account.accessToken()).toBeNull();
  });
});
