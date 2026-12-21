import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_WEB_CLIENT_ID, SUPABASE_ANON, SUPABASE_URL } from '../config';
import { S, flushSave, render, setState } from '../app';
import { defaultState } from '../state';
import { SyncEngine, emptyMeta, type SyncMeta } from './engine';
import { SyncRunner } from './runner';
import { rpcServer } from './server';
import { loadBackup, loadMeta, saveBackup, saveMeta } from './store';
import { AUTH_KEY, setSync, setSyncStatus } from './hook';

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
    const raw = crypto.randomUUID();
    const res = await SocialLogin.login({ provider: 'google', options: { nonce: await sha256Hex(raw) } });
    const token = (res.result as { idToken?: string | null }).idToken;
    if (!token) return 'Google did not finish the sign-in';
    const { error } = await sb().auth.signInWithIdToken({ provider: 'google', token, nonce: raw });
    if (error) return error.message;
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    return /cancel/i.test(m) ? 'Sign-in cancelled' : 'Could not sign in with Google. Try again.';
  }
  await startSync(true);
  return 'ok';
}

let runner: SyncRunner | null = null;
let meta: SyncMeta | null = null;
const wake = () => void runner?.syncNow();
const onVisible = () => {
  if (document.visibilityState === 'visible') wake();
};

/**
 * Starts syncing. The first time on this phone, a full copy of its data is kept first (`backup-before-sync`), and the
 * engine downloads the account's data before uploading the phone's, so the two are combined and nothing is lost.
 */
async function startSync(first: boolean) {
  const { data } = await sb().auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  if (first && !(await loadBackup())) await saveBackup(S, Date.now());
  runner?.stop();
  meta = await loadMeta();
  const engine = new SyncEngine({ server: rpcServer(sb()), meta, getState: () => S });
  const m = meta;
  runner = new SyncRunner({
    sync: () => engine.sync(),
    // The app's data first, then the sync progress: if the app closes in between, the next sync repeats the step.
    persist: async () => {
      await flushSave();
      await saveMeta(m);
    },
    onPulled: () => render(true),
    onStatus: setSyncStatus,
    isOnline: () => navigator.onLine,
  });
  const r = runner;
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
  if (data.session) await startSync(!(await loadBackup()));
}

/** What is still waiting to be uploaded (0 once the account holds everything from this phone). */
export const pendingChanges = () => meta?.outbox.length ?? 0;

/**
 * Signs out after a last sync. With `removeLocal`, this phone's data goes too, but only once the account holds all
 * of it; otherwise the answer says why nothing was removed. The sync progress starts again at the next sign-in.
 */
export async function signOut(removeLocal: boolean): Promise<'ok' | string> {
  await runner?.syncNow();
  if (removeLocal && pendingChanges() > 0) return 'Some changes are not uploaded yet. Connect to the internet, then sign out again.';
  await sb().auth.signOut();
  stopSync();
  await saveMeta(emptyMeta());
  if (removeLocal) {
    setState(defaultState());
    await flushSave();
  }
  return 'ok';
}

/** Deletes the account and everything in it on the server. This phone keeps its own copy of the data. */
export async function deleteAccount(): Promise<'ok' | string> {
  const { error } = await sb().rpc('delete_my_account', {});
  if (error) return 'Could not delete the account. Check the connection and try again.';
  await sb().auth.signOut();
  stopSync();
  await saveMeta(emptyMeta());
  return 'ok';
}

function stopSync() {
  runner?.stop();
  runner = null;
  meta = null;
  removeEventListener('online', wake);
  document.removeEventListener('visibilitychange', onVisible);
  setSync(null);
}
