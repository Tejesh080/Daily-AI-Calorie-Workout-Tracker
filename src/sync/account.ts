import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_WEB_CLIENT_ID, HANDOVER_FN, SUPABASE_ANON, SUPABASE_URL } from '../config';
import { S, drawAdopted, flushSave, followPrefs, pulled, render, replaceState, save, toast } from '../app';
import { clearPhone } from '../clear';
import { noteError } from '../crash';
import { inProgress, prune } from '../logic';
import { timeLimit, today } from '../util';
import { SyncEngine, emptyMeta, hashData, type SyncMeta } from './engine';
import { applyRecord, holdsParts, recKey, recName, toRecords, mergeRecord, type Op } from './records';
import { SyncRunner } from './runner';
import { rpcServer } from './server';
import { dropAside, loadAside, loadBackup, loadMeta, saveAside, saveBackup, saveMeta } from './store';
import { followAi } from '../aiaccount';
import { goesDirect, sha256Hex, toGoogle, type Back } from './google';
import { dropCode, leaveCode, leavesCode } from './handover';
import { AUTH_KEY, NO_NET, accountFull, forgetSession, savedUser, setComing, setSync, setSyncStatus, signedInHere, wentElsewhere, whoseLog } from './hook';

// Google sign-in, backup and sync (design: docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md). Loaded
// with import() only when the person signs in or is already signed in, so the free offline app never loads the
// Supabase library. Android signs in with Google's own account picker (Credential Manager) and hands Supabase the
// ID token; the website uses Supabase's Google redirect. Nothing local is deleted before the server holds a copy.

let client: SupabaseClient | null = null;
/** This phone is signing out by itself, so the end of its session is no news. */
let leaving = false;
function sb(): SupabaseClient {
  if (client) return client;
  client = createClient(SUPABASE_URL, SUPABASE_ANON, {
    // PKCE: the website comes back with ?code=, never tokens in the address, which the app's #routes would break.
    auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: !Capacitor.isNativePlatform(), flowType: 'pkce' },
  });
  // A session can end without this phone asking: the account was deleted on the website or on another phone, and the
  // library finds that it can no longer be renewed. Not from inside its own call, which holds the session's lock.
  client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && !leaving) setTimeout(() => endedElsewhere(SIGNED_OUT, SAY_MS), 0);
  });
  return client;
}
/**
 * How long the words wait when the library reports the end of a session. A second window of the website hears it
 * too when the first signs out, and "remove it from this phone" there empties the phone a moment later.
 */
const SAY_MS = 1500;
const SIGNED_OUT = 'This phone was signed out of your account. Everything you logged is still on this phone.';

/** How long signing in and deleting the account wait for an answer. On a connection that stalls, the app then says something. */
const GIVE_UP_MS = 20_000;
const NO_ANSWER = 'No answer';
/**
 * Google's note about who it is, is all the server asks for. Without the second line the plugin then asks Google for a key to the
 * person's profile as well, which nothing here uses and which can fail or ask a second time.
 */
const GOOGLE = { google: { webClientId: GOOGLE_WEB_CLIENT_ID, skipAuthOnlyAuthorizationAfterSignIn: true } };
/** The answer, or an error once it has been waited for long enough. */
const inTime = <T>(p: PromiseLike<T>): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(NO_ANSWER)), GIVE_UP_MS))]);

/** Why nobody is signed in, in plain words. That someone changed their mind, or has no signal, is no fault and not reported. */
function failed(e: unknown): string {
  const { name = '', message = String(e), details } = (e ?? {}) as { name?: string; message?: string; details?: { error?: string } | null };
  if (/cancel|access_denied/i.test(`${message} ${details?.error}`)) return 'Sign-in cancelled';
  if (message === NO_ANSWER || name === 'AuthRetryableFetchError') return 'Couldn’t reach the server. Check your connection and try again.';
  noteError(e);
  // The key this build was signed with is not in the project at Google yet, or not for long (docs/RELEASE_CHECKLIST.md, 2b).
  if (/not configured for this installed build/i.test(message)) return 'Google doesn’t know this version of the app yet. Try again in a few hours.';
  return 'Couldn’t sign in with Google. Try again.';
}

/** To Google by way of the sign-in server, where our own address is not known to Google. */
const throughServer = (queryParams: Record<string, string>) => sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams } });

/** How often a sign-in the server lost was tried again, so that it ends. For this tab only. */
const AGAIN = 'calsandreps-again',
  TRIES = 3;
/** The person tapped the button, or got in: the next sign-in that gets lost has all its tries. */
const freshTries = () => {
  try {
    sessionStorage.removeItem(AGAIN);
  } catch {
    /* nothing is kept here */
  }
};
/**
 * The sign-in server did not let the person through who came back from Google. That happens when an iPhone looks at the link
 * back by itself, in the same moment: both make the new account and one is told that it is there already, or the phone's
 * visit uses the link up. Google goes through the next time without asking anything. True when the page is on its way.
 */
async function onceMore(e: unknown): Promise<boolean> {
  const said = (e as { details?: { error?: string } | null } | null)?.details?.error;
  if (!said || said === 'access_denied') return false;
  try {
    const n = +(sessionStorage.getItem(AGAIN) ?? 0);
    sessionStorage.setItem(AGAIN, String(n + 1));
    if (n >= TRIES) return false;
  } catch {
    return false;
  }
  return !(await throughServer({})).error;
}

/**
 * Signs in with Google. On Android it resolves once signed in and after the first sync ('ok'); on the website the page goes
 * to Google and comes back ('redirect', then finishSignIn()). Any other answer is the reason it failed, in plain words.
 * `begun`: told as soon as the person is signed in, because the first sync can take a while.
 */
export async function signIn(begun = () => {}): Promise<string> {
  if (!GOOGLE_WEB_CLIENT_ID) return 'Google sign-in is not set up yet';
  // Without a connection the website would leave for a page that does not come.
  if (navigator.onLine === false) return 'You’re offline. Connect to the internet to sign in.';
  if (!Capacitor.isNativePlatform()) {
    await flushSave();
    freshTries();
    if (goesDirect() && (await toGoogle())) return 'redirect';
    // The choice of account is always offered (toGoogle()).
    const { error } = await throughServer({ prompt: 'select_account' });
    return error ? failed(error) : 'redirect';
  }
  try {
    await SocialLogin.initialize(GOOGLE);
    // Google gets the hashed nonce and puts it in the token; Supabase gets the plain one and checks they match.
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
    const res = await SocialLogin.login({ provider: 'google', options: { nonce: await sha256Hex(raw) } });
    const token = (res.result as { idToken?: string | null }).idToken;
    if (!token) return 'Google didn’t finish the sign-in. Try again.';
    const { error } = await inTime(sb().auth.signInWithIdToken({ provider: 'google', token, nonce: raw }));
    if (error) return failed(error);
  } catch (e) {
    return failed(e);
  }
  begun();
  await startSync(true);
  return 'ok';
}

/**
 * Back from Google on the website: with its note about the person (`back`, src/sync/google.ts), or by way of the server with a
 * one-time code in the address, which the library trades for a session, or with the reason why there is neither. 'ok' once
 * signed in and after the first sync, 'redirect' when the page leaves once more, else why not, in plain words.
 */
export async function finishSignIn(begun = () => {}, back: Back | null = null): Promise<string> {
  const { auth } = sb();
  if (back) {
    if (!back.token) return back.error === 'state' ? 'Google didn’t finish the sign-in. Try again.' : failed(new Error(back.error));
    const { error } = await inTime(auth.signInWithIdToken({ provider: 'google', token: back.token, nonce: back.nonce })).catch((e: unknown) => ({ error: e }));
    if (error) return failed(error);
    begun();
    await startSync(!(await loadBackup()));
    return 'ok';
  }
  const { why, session } = await inTime(auth.initialize().then(async (r) => ({ why: r.error as unknown, session: (await auth.getSession()).data.session }))).catch((e: unknown) => ({ why: e, session: null }));
  // Used or refused, the code has no more business in the address.
  history.replaceState(null, '', location.pathname + location.hash);
  if (!session) {
    if (why && (await onceMore(why))) return 'redirect';
    return why ? failed(why) : 'Google didn’t finish the sign-in. Try again.';
  }
  freshTries();
  begun();
  await startSync(!(await loadBackup()));
  return 'ok';
}

/** The signed-in person's key for our own server, renewed when it has to be; null when nobody is signed in. Fails when it ran out and there is no network to renew it. */
export async function accessToken(): Promise<string | null> {
  const key = (await sb().auth.getSession()).data.session?.access_token ?? null;
  if (!key && signedInHere()) throw new TypeError('no network');
  return key;
}

/**
 * On an iPhone's Home Screen: signs in with the code Safari left (src/sync/handover.ts). 'ok' once signed in and after the
 * first sync; 'gone' for a code that is used or too old, which is no news to anybody; else why not, in plain words. Without
 * a signal the code stays for the next start.
 */
export async function takeOver(code: string, begun = () => {}): Promise<string> {
  try {
    const res = await inTime(fetch(HANDOVER_FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` }, body: JSON.stringify({ code }) }));
    const { token } = ((await res.json().catch(() => null)) ?? {}) as { token?: string };
    if (res.status < 500) dropCode();
    if (!token) return res.status < 500 ? 'gone' : failed(new Error(NO_ANSWER));
    const { error } = await inTime(sb().auth.verifyOtp({ type: 'magiclink', token_hash: token }));
    if (error) return failed(error);
  } catch (e) {
    return failed(e instanceof TypeError ? new Error(NO_ANSWER) : e);
  }
  begun();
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
let hadLog = false;
function showPulled() {
  // "Delete all my data" on another phone reaches this one: the welcome alone looked as if the app had lost everything.
  if (hadLog && !S.profile) wentElsewhere.yes = true;
  hadLog = !!S.profile;
  if (hadLog) wentElsewhere.yes = false;
  followPrefs();
  pulled.forEach((f) => f());
  // On a new phone the welcome makes way for Today. When everything was deleted on another one it comes back, and nothing
  // stays open over it. Otherwise never under someone typing in a box.
  drawAdopted();
}

/**
 * The database's words when the person signed in has no account any more: every record belongs to one
 * (`sync_records_user_id_fkey`, tests/db.test.ts). A session is good for up to an hour after its account was deleted.
 */
const GONE = /sync_records_user_id_fkey/;

/**
 * The account, or this phone's session, ended somewhere else. Syncing stops and the phone says why; nothing on it is
 * touched. It used to say "Couldn’t sync. It tries again by itself." for ever, under the deleted account's email.
 */
function endedElsewhere(msg: string, wait = 0) {
  if (!runner) return;
  stopSync();
  if (S.profile) render();
  const say = () => {
    if (S.profile) toast(msg);
  };
  if (wait) setTimeout(say, wait);
  else say();
}

/** Whose notes these are, by the address at Google: kept as a hash, since nobody has to be able to read it there. */
const whoIs = async (email?: string) => (email ? sha256Hex(email.trim().toLowerCase()) : undefined);
/** What is kept once an account is deleted: whose it was. With an account made later, everything on this phone goes up again. */
const afterwards = (m: SyncMeta | null): SyncMeta => ({ ...emptyMeta(), ...(m?.who && { who: m.who }) });

/** The account was deleted on the website or on another phone: this phone's session goes too. */
let ending: Promise<void> | null = null;
const accountGone = () => (ending ??= (async () => {
  if (!runner) return;
  const was = meta;
  stopSync();
  void saveMeta(afterwards(was)).catch(() => {});
  await leave();
  if (!S.profile) return;
  render(); // only now is nobody signed in: Settings showed the account of before
  toast('Your account was deleted, so this phone is signed out. Everything you logged is still on this phone.');
})().finally(() => (ending = null)));

/** How long an account that was there is taken to be there still, when nothing is sent that would show it. */
const LOOK_MS = 5 * 60_000;
let looked = 0;
/** Whether the account still exists, as the sign-in server says; null when it did not answer, or the session itself has ended. */
async function stillThere(): Promise<boolean | null> {
  try {
    const { data, error } = await inTime(sb().auth.getUser());
    if (data.user) return true;
    const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string };
    // The library knows the code only where the answer's header for its version came through, so the words count as well.
    return code === 'user_not_found' || /user from sub claim in jwt does not exist/i.test(message) ? false : null;
  } catch {
    return null;
  }
}

/**
 * The log on this phone belongs to another account, which is signed out. It leaves the phone, for the one that signs in now to
 * have their own. What that account may not hold is kept beside, with how far syncing was, until its person signs in here again:
 * what it never got, and all of it where the session ended by itself, for then the account can be deleted and this the only copy.
 */
async function putAside(m: SyncMeta) {
  const e = new SyncEngine({ server: rpcServer(sb()), meta: m, getState: () => S });
  // A workout in progress is in no account.
  if (e.unsent() || inProgress() || !m.left) await saveAside(m.left || !m.who ? m.user! : asideOf(m.who), S, m);
  await clearPhone(true);
  drawAdopted();
}
/** Whether anything here says more than a phone nobody has set up. */
function holdsSome(): boolean {
  const m = emptyMeta();
  new SyncEngine({ server: rpcServer(sb()), meta: m, getState: () => S }).capture();
  return m.outbox.length > 0;
}
/** The name of a log put aside whose account may be deleted: its person comes back with another one. */
const asideOf = (who: string) => `who-${who}`;
/**
 * What was put aside for this account or this person comes back. On a phone that has a log of its own by now, only what the account never
 * got is added to it. It is let go only once it is saved here: the app can be closed at any moment, and until then that was
 * the only copy.
 */
async function bringBack(user: string, who: string | undefined, m: SyncMeta): Promise<SyncMeta> {
  for (const name of [user, ...(who ? [asideOf(who)] : [])]) m = await bringOne(name, user, m);
  return m;
}
async function bringOne(name: string, user: string, m: SyncMeta): Promise<SyncMeta> {
  const kept = await loadAside(name);
  if (!kept) return m;
  // In a new account there is nothing of it yet.
  const same = kept.meta.user === user,
    notes = same ? kept.meta : emptyMeta(),
    waiting: Pick<Op, 'kind' | 'id' | 'data' | 'deleted'>[] = same ? kept.meta.outbox : [...toRecords(kept.state).values()];
  const empty = !S.profile;
  if (empty) replaceState(kept.state);
  else {
    const here = toRecords(S);
    for (const op of waiting) {
      if (op.deleted || !op.data) continue;
      const key = recKey(op.kind, op.id),
        own = here.get(key);
      if (!own) applyRecord(S, op.kind, op.id, op.data);
      // This log's settings stay; the workouts saved and the foods left out that waited go beside its own.
      else if (key === recKey('profile', 'prefs')) applyRecord(S, 'profile', 'prefs', mergeRecord('profile', undefined, own.data, op.data));
      // So do the lines typed for a day, in the one workout that day has.
      else if (op.kind === 'session' && holdsParts(op.kind, op.id)) applyRecord(S, op.kind, op.id, mergeRecord(op.kind, undefined, own.data, op.data));
    }
  }
  const saved = await flushSave();
  if (empty) {
    if (saved) await saveMeta({ ...notes, user });
    drawAdopted();
  }
  if (saved) await dropAside(name);
  return empty ? notes : m;
}

/**
 * Starts syncing. The first time on this phone, a full copy of its data is kept first (`backup-before-sync`), and the
 * engine downloads the account's data before uploading the phone's, so the two are combined and nothing is lost.
 * Signed in but with no way to renew the session (no network), it starts all the same and tries until it can.
 */
async function begin(first: boolean) {
  const { data } = await sb().auth.getSession();
  const user = data.session?.user ?? (signedInHere() ? savedUser() : null);
  if (!user) return;
  stopSync();
  let m = await loadMeta();
  const who = await whoIs(user.email);
  // The same account as last time carries on where it stopped, so what changed while signed out goes up as a change,
  // and what was deleted elsewhere stays deleted. Another account starts afresh, and is asked first whose log this is: on a
  // family's phone one person's whole log went into the other's account, and from there to their other phones.
  // The same person with a new account is not asked: the one before was deleted, and this phone may have the only copy.
  if ((m.user || m.who) && user.id && m.user !== user.id) {
    // Without a profile there is no log to ask about: what is here had come from the account before, whose first download broke off.
    if (!(who && who === m.who) && (S.profile ? (await whoseLog()) === 'aside' : holdsSome())) await putAside(m);
    m = emptyMeta();
  }
  if (user.id) {
    m = await bringBack(user.id, who, m);
    m.user = user.id;
    if (who) m.who = who;
    delete m.left;
  }
  if (first && !(await loadBackup())) await saveBackup(S, Date.now());
  hadLog = !!S.profile;
  // Old food logs leave the phone once the account has them, and are forgotten here first, so that going from this
  // phone is never taken for a deletion. One that still waits to go up is not in the account yet: the account may have
  // no room for it, for months.
  // Held means as it stands now: a change made without a signal is in no outbox until the next round notes it.
  const waiting = new Set(m.outbox.map((o) => recKey(o.kind, o.id))),
    now = toRecords(S);
  const gone = prune(today(), (record) => !waiting.has(record) && now.has(record) && m.base[record] === hashData(now.get(record)!.data));
  if (gone.length) {
    for (const k of gone) {
      delete m.base[k];
      delete m.copies?.[k];
    }
    await saveMeta(m);
    save();
  }
  meta = m;
  // A new phone shows Today as soon as the account has said who it is: with the questions still open, an answer given now
  // went over the account's own. Apart from the round, which a fault in drawing must not break off.
  const e = new SyncEngine({ server: rpcServer(sb()), meta: m, getState: () => S, onPart: () => queueMicrotask(() => meta === m && !hadLog && S.profile && showPulled()) });
  engine = e;
  setComing(!m.started);
  looked = 0;
  let saidFull = false;
  const r = new SyncRunner({
    sync: async () => {
      const round = await e.sync().catch((err: unknown) => {
        // The signal was lost part-way. What has come down by then is on this phone, so the screen shows it: a new phone
        // stood at the welcome with everything loaded behind it.
        if (e.took()) showPulled();
        throw err;
      });
      if (meta === m) setComing(false);
      // An account that is gone answers "nothing new" for as long as the session lasts: "Synced just now", under its email.
      if (!round.pushed && Date.now() - looked > LOOK_MS) {
        looked = Date.now();
        if ((await stillThere()) === false && meta === m) void accountGone();
      }
      return round;
    },
    // The app's data first, then the sync progress: if the app closes in between, or the data cannot be saved, the
    // next sync repeats the step. Signed out meanwhile, this progress is no longer the phone's.
    persist: async () => {
      if ((await flushSave()) && meta === m) await saveMeta(m);
    },
    onPulled: showPulled,
    onStatus: (s) => {
      const was = accountFull();
      setSyncStatus(s);
      if (accountFull() !== was && S.profile) render(); // the line about it on Today
      if (s.state === 'full' && !saidFull) toast('Your account is full. What you log now stays on this phone only.');
      if (s.state === 'full' || s.state === 'synced') saidFull = s.state === 'full';
      if (s.state === 'error' && GONE.test(s.error)) void accountGone();
    },
    isOnline: () => navigator.onLine,
  });
  runner = r;
  setSync({ changed: () => r.changed(), now: () => ((looked = 0), r.syncNow()) }, user.email ?? '');
  followAi();
  if (leavesCode()) void sb().rpc('handover_make').then(({ data: code }) => typeof code === 'string' && leaveCode(code), () => {});
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', onVisible);
  await r.syncNow();
}

/** The start that is under way. Asked for twice at once, two engines would run side by side on one log. */
let starting: Promise<void> | null = null;
const startSync = (first: boolean): Promise<void> => (starting ??= begin(first).finally(() => (starting = null)));

/** At start-up on a phone with a saved session, and in a window of the website when another one has signed in: carry on syncing. */
export async function resumeSync(): Promise<void> {
  const was = signedInHere(),
    { email } = savedUser();
  const { data } = await sb().auth.getSession();
  // No session can also mean it ran out and there is no network to renew it: the person is still signed in.
  if (data.session || signedInHere()) await startSync(!(await loadBackup()));
  // The saved session could not be renewed, and the library took it off the phone: the account was deleted on the
  // website or on another phone while the app was closed.
  else if (was && S.profile) {
    // Notes of a version that did not keep whose they are learn it from the session that is going.
    const m = await loadMeta(),
      who = await whoIs(email);
    if (m.user && !m.who && who) await saveMeta({ ...m, who });
    render(); // Settings had the account in it still, with a page behind the line that did not open
    toast(SIGNED_OUT);
  }
}

/** Takes this phone's session away. Asked for here, so it is not taken for one that ended somewhere else. */
async function leave() {
  leaving = true;
  await sb()
    .auth.signOut({ scope: 'local' })
    .catch(() => {});
  forgetSession();
  dropCode();
  followAi();
  leaving = false;
  // Google's part of the Android app keeps a token of its own, and would offer the same account first the next time.
  if (Capacitor.isNativePlatform())
    void SocialLogin.initialize(GOOGLE)
      .then(() => SocialLogin.logout({ provider: 'google' }))
      .catch(() => {});
}

/**
 * Signs this phone out after a last sync; other phones stay signed in. With `removeLocal`, this phone's data goes
 * too, but only once the account holds all of it; otherwise the answer says why nothing was removed. The photos of
 * meals are in no account, so they wait here for the person to come back (keepPhotos()).
 */
export async function signOut(removeLocal: boolean): Promise<'ok' | 'gone' | string> {
  const syncing = !!runner;
  await runner?.syncNow();
  // That very round found the account, or this phone's session, gone. It says so itself.
  if (syncing && !runner) {
    await ending;
    return 'gone';
  }
  if (removeLocal && (!engine || engine.unsent())) {
    const big = engine?.stuck();
    if (engine?.full) return 'Your account is full, so it does not hold everything on this phone.';
    return big ? `${recName(big)} is too large for your account. Shorten or delete it, then sign out again.` : 'Some changes are not uploaded yet. Connect to the internet, then sign out again.';
  }
  // Deleted on the web page meanwhile, the account keeps nothing, and this phone has the only copy.
  if (removeLocal) {
    const there = await stillThere();
    if (there === false) {
      await accountGone();
      return 'gone';
    }
    if (there === null) return 'Couldn’t reach your account to make sure it has everything. Connect to the internet, then try again.';
  }
  const m = meta;
  await leave();
  stopSync();
  if (removeLocal) await clearPhone(true);
  // Kept on this phone, the data also keeps its place in the account for the next time this person signs in.
  else await saveMeta({ ...(m ?? emptyMeta()), left: true });
  return 'ok';
}

/** Deletes the account and everything in it on the server. This phone keeps its own copy of the data. */
export async function deleteAccount(): Promise<'ok' | string> {
  const { error } = await sb().rpc('delete_my_account', {}).abortSignal(timeLimit(GIVE_UP_MS));
  if (error) return 'Couldn’t delete the account. Check your connection and try again.';
  const was = meta;
  await leave();
  stopSync();
  await saveMeta(afterwards(was));
  return 'ok';
}

function stopSync() {
  runner?.stop();
  runner = null;
  engine = null;
  meta = null;
  setComing(false);
  removeEventListener('online', wake);
  document.removeEventListener('visibilitychange', onVisible);
  setSync(null);
}
