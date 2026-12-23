import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_WEB_CLIENT_ID, SUPABASE_ANON, SUPABASE_URL } from '../config';
import { S, flushSave, followPrefs, render, route, save } from '../app';
import { clearPhone } from '../clear';
import { prune } from '../logic';
import { today } from '../util';
import { SyncEngine, emptyMeta, type SyncMeta } from './engine';
import { recKey, recName } from './records';
import { SyncRunner } from './runner';
import { rpcServer } from './server';
import { loadBackup, loadMeta, saveBackup, saveMeta } from './store';
import { AUTH_KEY, savedUser, setSync, setSyncStatus, signedInHere } from './hook';

// Google sign-in, backup and sync (design: docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md). Loaded
// with import() only when the person signs in or is already signed in, so the free offline app never loads the
// Supabase library. Android signs in with Google's own account picker (Credential Manager) and hands Supabase the
// ID token; the website uses Supabase's Google redirect. Nothing local is deleted before the server holds a copy.

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_ANON, {
    // PKCE: the website comes back with ?code=, never tokens in the address, which the app's #routes would break.
    auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: !Capacitor.isNativePlatform(), flowType: 'pkce' },
  });
  return client;
}

async function sha256Hex(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Signs in with Google. On Android it resolves once signed in ('ok'); on the website the page goes to Google and
 * comes back ('redirect'). Any other answer is the reason it failed, in plain words.
 */
export async function signIn(): Promise<string> {
  if (!GOOGLE_WEB_CLIENT_ID) return 'Google sign-in is not set up yet';
  if (!Capacitor.isNativePlatform()) {
    const { error } = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    return error ? error.message : 'redirect';
  }
  try {
    await SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID } });
    // Google gets the hashed nonce and puts it in the token; Supabase gets the plain one and checks they match.
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
    const res = await SocialLogin.login({ provider: 'google', options: { nonce: await sha256Hex(raw) } });
    const token = (res.result as { idToken?: string | null }).idToken;
    if (!token) return 'Google didn’t finish the sign-in. Try again.';
    const { error } = await sb().auth.signInWithIdToken({ provider: 'google', token, nonce: raw });
    if (error) return error.message;
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    return /cancel/i.test(m) ? 'Sign-in cancelled' : 'Couldn’t sign in with Google. Try again.';
  }
  await startSync(true);
  return 'ok';
}

let runner: SyncRunner | null = null;
let engine: SyncEngine | null = null;
let meta: SyncMeta | null = null;
const wake = () => void runner?.syncNow();
const onVisible = () => {
  if (document.visibilityState === 'visible') wake();
};

/** Something came down from the account: settings apply now, not at the next start, and the screen shows it. */
function showPulled() {
  followPrefs();
  // Without the person's details only the welcome screen can show. Otherwise never under someone typing in a box.
  if (S.profile) render();
  else route();
}

/**
 * Starts syncing. The first time on this phone, a full copy of its data is kept first (`backup-before-sync`), and the
 * engine downloads the account's data before uploading the phone's, so the two are combined and nothing is lost.
 * Signed in but with no way to renew the session (no network), it starts all the same and tries until it can.
 */
async function startSync(first: boolean) {
  const { data } = await sb().auth.getSession();
  const user = data.session?.user ?? (signedInHere() ? savedUser() : null);
  if (!user) return;
  if (first && !(await loadBackup())) await saveBackup(S, Date.now());
  stopSync();
  let m = await loadMeta();
  // The same account as last time carries on where it stopped, so what changed while signed out goes up as a change,
  // and what was deleted elsewhere stays deleted. Another account starts afresh.
  if (m.user && user.id && m.user !== user.id) m = emptyMeta();
  if (user.id) m.user = user.id;
  // Old food logs leave the phone once the account has them, and are forgotten here first, so that going from this
  // phone is never taken for a deletion. One that still waits to go up is not in the account yet: the account may have
  // no room for it, for months.
  const waiting = new Set(m.outbox.map((o) => recKey(o.kind, o.id)));
  const gone = prune(today(), (record) => record in m.base && !waiting.has(record));
  if (gone.length) {
    for (const k of gone) delete m.base[k];
    await saveMeta(m);
    save();
  }
  meta = m;
  const e = new SyncEngine({ server: rpcServer(sb()), meta: m, getState: () => S });
  engine = e;
  const r = new SyncRunner({
    sync: () => e.sync(),
    // The app's data first, then the sync progress: if the app closes in between, or the data cannot be saved, the
    // next sync repeats the step. Signed out meanwhile, this progress is no longer the phone's.
    persist: async () => {
      if ((await flushSave()) && meta === m) await saveMeta(m);
    },
    onPulled: showPulled,
    onStatus: setSyncStatus,
    isOnline: () => navigator.onLine,
  });
  runner = r;
  setSync({ changed: () => r.changed(), now: () => r.syncNow() }, user.email ?? '');
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', onVisible);
  await r.syncNow();
}

/** At start-up on a phone with a saved session, or back from Google on the website: carry on syncing. */
export async function resumeSync(): Promise<void> {
  const { data } = await sb().auth.getSession();
  // Back from Google on the website: the one-time code has been used, so take it out of the address.
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  // No session can also mean it ran out and there is no network to renew it: the person is still signed in.
  if (data.session || signedInHere()) await startSync(!(await loadBackup()));
}

/**
 * Signs this phone out after a last sync; other phones stay signed in. With `removeLocal`, this phone's data goes
 * too, but only once the account holds all of it; otherwise the answer says why nothing was removed.
 */
export async function signOut(removeLocal: boolean): Promise<'ok' | string> {
  await runner?.syncNow();
  if (removeLocal && (!engine || engine.unsent())) {
    const big = engine?.stuck();
    if (engine?.full) return 'Your account is full, so it does not hold everything on this phone. Sign out and keep your data here.';
    return big ? `${recName(big)} is too large for your account. Shorten or delete it, then sign out again.` : 'Some changes are not uploaded yet. Connect to the internet, then sign out again.';
  }
  const m = meta;
  await sb().auth.signOut({ scope: 'local' });
  stopSync();
  if (removeLocal) await clearPhone();
  // Kept on this phone, the data also keeps its place in the account for the next time this person signs in.
  else await saveMeta(m ?? emptyMeta());
  return 'ok';
}

/** Deletes the account and everything in it on the server. This phone keeps its own copy of the data. */
export async function deleteAccount(): Promise<'ok' | string> {
  const { error } = await sb().rpc('delete_my_account', {});
  if (error) return 'Couldn’t delete the account. Check your connection and try again.';
  await sb().auth.signOut({ scope: 'local' });
  stopSync();
  await saveMeta(emptyMeta());
  return 'ok';
}

function stopSync() {
  runner?.stop();
  runner = null;
  engine = null;
  meta = null;
  removeEventListener('online', wake);
  document.removeEventListener('visibilitychange', onVisible);
  setSync(null);
}
