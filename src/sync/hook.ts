import type { SyncStatus } from './runner';
import { GOOGLE_WEB_CLIENT_ID } from '../config';

// The small part of sign-in and sync that loads with the app: whether this phone is signed in (from the saved
// session, without loading the Supabase library), and a hand-off the sync code fills in once it is running, so a
// save can tell it something changed. Everything else is in ./account, loaded only when needed.

/** The key in the app's store for how far sync got (./store). */
export const META_KEY = 'sync';
/** Where Supabase keeps this phone's session (localStorage). */
export const AUTH_KEY = 'calsandreps-auth';

/** What signing in says without a connection. */
export const NO_NET = 'You’re offline. Connect to the internet to sign in.';
/** Whether there are accounts at all: without Google's client id nobody can sign in. */
export const accountsHere = () => !!GOOGLE_WEB_CLIENT_ID;

/** Whether a session is saved on this phone, so sync starts after the app has opened. */
export function signedInHere(): boolean {
  try {
    return !!localStorage.getItem(AUTH_KEY);
  } catch {
    return false;
  }
}

/** Takes the saved session off this phone, whatever the library made of it. */
export function forgetSession() {
  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {
    /* a browser that keeps nothing has nothing to take away */
  }
}

/** The account whose session is saved on this phone, read without the Supabase library or the network. */
export function savedUser(): { id?: string; email?: string } {
  try {
    const u = (JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null') as { user?: { id?: string; email?: string } } | null)?.user;
    return { id: u?.id, email: u?.email };
  } catch {
    return {};
  }
}

interface SyncApi {
  changed(): void;
  now(): Promise<void>;
}
let api: SyncApi | null = null;
let coming = false;
/** Whether the account may hold more than has come down to this phone yet: signed in, and its first download is not over. */
export const stillComing = () => coming || (!api && signedInHere());
/** Told by ./account. */
export const setComing = (x: boolean) => void (coming = x);
let status: SyncStatus | null = null;
let full = false;
/** Whether the account has no room. It stays true while a round runs, so that a line about it does not blink. */
export const accountFull = () => full;
let email = '';
let onStatus: (() => void) | null = null;

/** Set by ./account while sync runs, cleared on sign-out. */
export function setSync(a: SyncApi | null, who = '') {
  api = a;
  email = a ? who : '';
  if (!a) {
    status = null;
    full = false;
  }
}
/** Called after every save: sync picks the change up 2 seconds later. */
export const syncChanged = () => api?.changed();
/** Runs a sync round now, when signed in. */
export const syncNow = () => api?.now() ?? Promise.resolve();
export const syncRunning = () => !!api;
export const syncEmail = () => email;
export const syncStatus = () => status;
/** The screen to redraw when the status changes (Settings shows it). */
export const onSyncStatus = (f: (() => void) | null) => {
  onStatus = f;
};
export function setSyncStatus(s: SyncStatus) {
  status = s;
  if (s.state === 'full') full = true;
  else if (s.state === 'synced') full = false;
  onStatus?.();
}

/** The sync status in a few words for Settings: "Synced 2 min ago", "Syncing", "You’re offline. Your data syncs when you’re back.". */
export function statusLine(s: SyncStatus | null, now = Date.now()): string {
  if (!s) return 'Starting';
  if (s.state === 'syncing') return 'Syncing';
  if (s.state === 'offline') return 'You’re offline. Your data syncs when you’re back.';
  if (s.state === 'error') return 'Couldn’t sync. It tries again by itself.';
  if (s.state === 'full') return 'Your account is full. What you log from now on stays on this phone only. Save a backup under Your data to keep a second copy.';
  const min = Math.floor((now - s.at) / 60000);
  return min < 1 ? 'Synced just now' : min < 60 ? `Synced ${min} min ago` : `Synced ${Math.floor(min / 60)} h ago`;
}

/**
 * Asked when the log on this phone belongs to another account than the one that has just signed in: `add` puts it into this
 * one as well, `aside` leaves it to its own. Settings has the sheet that asks.
 */
let ask: (() => Promise<'add' | 'aside'>) | null = null;
export const onOtherLog = (f: typeof ask) => void (ask = f);
export const whoseLog = () => ask?.() ?? Promise.resolve('aside' as const);
/** Everything on this phone went because it was deleted on another one: the welcome says so until it is filled in. */
export const wentElsewhere = { yes: false };
