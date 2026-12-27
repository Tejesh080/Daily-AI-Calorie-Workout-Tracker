// The page where an account is deleted without the app (delete-account.html). Google Play asks every app with
// accounts for one. It signs the person in with Google, as the app does on the website, and deletes the account at
// the second tap. Drawn with the app's own styles; tests/deletepage.test.ts.

import { APP_NAME } from '../brand';
import { GOOGLE_WEB_CLIENT_ID, SUPABASE_ANON, SUPABASE_URL } from '../config';
import { breaks, esc, iso, mail, nice, timeLimit } from '../util';

/**
 * The page's sign-in has a name of its own and lasts as long as its tab (sessionStorage). The web app lives at the
 * same address and keeps its sign-in under AUTH_KEY: signing in here must never switch on sync over there.
 */
export const PAGE_AUTH_KEY = 'calsandreps-delete';
/** The two taps of a delete, as in the app (ARM_MS and ARM_MIN_MS in src/app.ts, which this page does not load). */
export const ARM_MS = 4000;
export const ARM_MIN_MS = 400;
/** An account made less than this before the sign-in it is used with was made by that very sign-in. */
const NEW_MS = 60_000;
/** The title bar gets its glass once the page has scrolled more than this, as in the app (SCROLLED_PX in src/app.ts). */
const SCROLLED_PX = 4;
/** How long "Opening Google…" may stand. Google's page is long there by then, or it will not come. */
const OPEN_MS = 10_000;
/** How long a request waits for an answer, as the app waits on deleting (GIVE_UP_MS in src/sync/account.ts). */
export const GIVE_UP_MS = 20_000;
/** Every request of the page ends by then: on a connection that stalls it said "Loading…" or "Deleting…" for minutes. */
const ask: typeof fetch = (url, init) => fetch(url, { ...init, signal: init?.signal ?? timeLimit(GIVE_UP_MS) });

type Who = { email: string; since: string };
export type View =
  | { k: 'off' }
  | { k: 'out'; say?: string; busy?: boolean }
  | { k: 'in'; who: Who; say?: string; armed?: boolean; busy?: boolean }
  | { k: 'done' }
  | { k: 'down' };

const PRIVACY = '<a class="link" href="privacy.html">Privacy policy</a>';
const ON_PHONE = 'open the app and go to Settings, Your data, Delete all my data';
const BACKUPS = 'Copies in the server’s backups are gone within 7 days.';
const NOT_IN = 'You were not signed in, so nothing was deleted. Tap Sign in with Google to try again.';
/** A message, with the same breaks in an address it names: at twice the text size one was cut inside "com". */
const said = (say?: string) => (say ? `<p class="warn" role="alert">${esc(say).replace(/\S+@\S*\w/g, breaks)}</p>` : '');

const GOES = `<div class="card"><h2>What is deleted</h2><ul class="plist"><li>Your name and email address, as Google gave them to the app</li><li>Your profile and your targets</li><li>Your food log, weigh-ins, measurements, workouts, steps and water</li><li>Your own foods, meals and favourites, your training plan and your settings, and the meal plan and shopping list of an earlier version</li></ul><p class="note">All of it is removed at once. ${BACKUPS}</p></div>`;
const STAYS = `<div class="card"><h2>What stays</h2><p>What is on your phone stays there. To remove it too, ${ON_PHONE}, or uninstall the app.</p><p>Your Google account is not changed. You can take ${APP_NAME} off the list of apps in your Google account’s settings.</p>${PRIVACY}</div>`;

/** The page for one state. The heading that carries news can take the focus (draw()). */
export function pageHtml(v: View): string {
  const card =
    v.k === 'off'
      ? `<div class="card"><h2>There are no accounts yet</h2><p>${APP_NAME} keeps what you log on your phone only, so there is no account to delete.</p><p>To delete what is on your phone, ${ON_PHONE}. Uninstalling the app removes it too.</p>${PRIVACY}</div>`
      : v.k === 'down'
        ? `<div class="card" role="alert"><h2 tabindex="-1">Couldn’t reach the server</h2><p>Check your connection, then try again. Nothing was deleted.</p><button type="button" class="btn" data-act="again">Try again</button></div>`
        : v.k === 'done'
          ? `<div class="card"><h2 tabindex="-1">Your account is deleted</h2><p>Everything ${APP_NAME} kept for you online is removed. ${BACKUPS}</p><p>What is on your phone is still there. To remove it too, ${ON_PHONE}, or uninstall the app.</p><p>The app on your phone signs itself out.</p>${PRIVACY}</div>`
          : v.k === 'out'
            ? `<div class="card"><h2 tabindex="-1">Sign in first</h2><p>Sign in with the Google account you use in the app. That way only you can delete your account.</p>${said(v.say)}<button type="button" class="btn wide" data-act="signin">${v.busy ? 'Opening Google…' : 'Sign in with Google'}</button></div>`
            : `<div class="card"><h2 tabindex="-1">Your account</h2><p class="syncwho"><b>${mail(v.who.email) || 'Signed in'}</b>${v.who.since ? `<small>In use since ${v.who.since}</small>` : ''}</p><p>A deleted account can’t be brought back.</p>${said(v.say)}<div class="row"><button type="button" class="ghost" data-act="signout">Sign out</button></div><div class="row del"><button type="button" class="ghost danger" data-act="delete">${v.busy ? 'Deleting…' : v.armed ? 'Tap again to delete your account' : 'Delete account'}</button></div></div>`;
  return `<section class="wrap">${card}${v.k === 'out' || v.k === 'in' ? GOES + STAYS : ''}</section>`;
}

let root: HTMLElement | null = null;
let view: View = { k: 'off' };
/** A state of the page is on the screen, no longer "Loading…". */
let shown = false;
/** The server's library is loaded when the page needs it (start()), so here it is only a type. */
let client: import('@supabase/supabase-js').SupabaseClient | null = null;
let armedAt = 0;
let armTimer: ReturnType<typeof setTimeout> | undefined;
let openTimer: ReturnType<typeof setTimeout> | undefined;

function draw(next: View) {
  if (!root) return;
  const act = (document.activeElement as HTMLElement | null)?.dataset?.act,
    moved = shown && next.k !== view.k;
  view = next;
  shown = true;
  root.innerHTML = pageHtml(next);
  // News the page brings by itself takes the focus, so a screen reader reads it. A button drawn again keeps it.
  const to = moved ? root.querySelector<HTMLElement>('h2[tabindex]') : act && act in ACTS ? root.querySelector<HTMLElement>(`[data-act="${act}"]`) : null;
  to?.focus();
}

/** Takes the page's sign-in away, whatever the network does. */
async function leave() {
  try {
    await client?.auth.signOut({ scope: 'local' });
  } catch {
    /* the page's own keys go below either way */
  }
  for (const k of [PAGE_AUTH_KEY, `${PAGE_AUTH_KEY}-code-verifier`, `${PAGE_AUTH_KEY}-user`]) {
    try {
      sessionStorage.removeItem(k);
    } catch {
      /* a browser that keeps nothing has nothing to take away */
    }
  }
}

/** The day an account was made, as the app writes a day ("12 Nov 2026"), or nothing when it is not known. */
function sinceOf(made?: string): string {
  const d = new Date(made ?? '');
  return Number.isFinite(d.getTime()) ? nice(iso(d), true) : '';
}

/**
 * Signing in with a Google account the app never saw makes an account at that moment: Supabase knows no sign-in
 * without one. Someone who picks the wrong one of two Google accounts would be told "Your account is deleted" with
 * the real one still there. True only when this sign-in made the account and nothing is saved in it; any doubt is a no.
 */
async function madeJustNow(u: { created_at?: string; last_sign_in_at?: string }): Promise<boolean> {
  if (!(Math.abs(Date.parse(u.last_sign_in_at ?? '') - Date.parse(u.created_at ?? '')) < NEW_MS)) return false;
  try {
    const { data, error } = await client!.rpc('sync_pull', { after_rev: 0, max_rows: 1 });
    return !error && Array.isArray(data) && data.length === 0;
  } catch {
    return false;
  }
}

/**
 * The server's words for "nobody is signed in": the sign-in ran out and could not be renewed. The database has the same
 * number (42501) for a right that is missing on the server, and signing in again would not mend that.
 */
const signedOut = (e: { message?: string; code?: string }) => (e.code === '42501' && /not signed in/i.test(e.message ?? '')) || /^PGRST30\d$/.test(e.code ?? '') || /jwt/i.test(e.message ?? '');

const ACTS: Record<string, () => Promise<void> | void> = {
  again: () => location.reload(),
  async signin() {
    if (view.k !== 'out' || view.busy || !client) return;
    // Without a connection the browser would leave for a page that does not come.
    if (navigator.onLine === false) return draw({ k: 'out', say: 'You’re offline. Connect to the internet to sign in.' });
    draw({ k: 'out', busy: true });
    clearTimeout(openTimer);
    openTimer = setTimeout(backFromGoogle, OPEN_MS);
    let failed: boolean;
    try {
      // The choice of account is always offered: the one of the app may not be the one this browser uses.
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
      failed = !!error;
    } catch {
      failed = true;
    }
    if (!failed) return;
    clearTimeout(openTimer);
    draw({ k: 'out', say: 'Couldn’t open Google’s sign-in. Check your connection and try again.' });
  },
  async signout() {
    if (view.k !== 'in' || view.busy) return;
    clearTimeout(armTimer);
    await leave();
    draw({ k: 'out' });
  },
  async delete() {
    if (view.k !== 'in' || view.busy || !client) return;
    const who = view.who;
    if (!view.armed) {
      armedAt = performance.now(); // not Date.now(): the clock can be set between two taps
      clearTimeout(armTimer);
      armTimer = setTimeout(() => {
        if (view.k === 'in' && view.armed && !view.busy) draw({ k: 'in', who });
      }, ARM_MS);
      return draw({ k: 'in', who, armed: true });
    }
    // A second tap this soon is a finger that bounced, not a yes.
    if (performance.now() - armedAt < ARM_MIN_MS) return;
    clearTimeout(armTimer);
    draw({ k: 'in', who, busy: true });
    let error: { message?: string; code?: string } | null;
    try {
      ({ error } = await client.rpc('delete_my_account', {}));
    } catch {
      error = {};
    }
    if (!error) {
      await leave();
      return draw({ k: 'done' });
    }
    if (!signedOut(error)) return draw({ k: 'in', who, say: 'Couldn’t delete the account. Check your connection and try again.' });
    await leave();
    draw({ k: 'out', say: 'Your sign-in ran out, so nothing was deleted. Sign in again to delete the account.' });
  },
};

/** Google's page did not come, or the person came back from it with the browser's Back: the button works again. */
function backFromGoogle() {
  clearTimeout(openTimer);
  if (view.k === 'out' && view.busy) draw({ k: 'out' });
}

/** What a tap on a button of the page does. */
export async function tap(act: string): Promise<void> {
  if (Object.prototype.hasOwnProperty.call(ACTS, act)) await ACTS[act]();
}

/**
 * Draws the page. `on`: Google sign-in is live. Until then there are no accounts, and the page says so instead of
 * offering a sign-in that leads nowhere.
 */
export async function start(on = !!GOOGLE_WEB_CLIENT_ID): Promise<void> {
  root = document.getElementById('view');
  root?.addEventListener('click', (e) => {
    const act = (e.target as Element | null)?.closest?.<HTMLElement>('[data-act]')?.dataset.act;
    if (act) void tap(act);
  });
  const listen = typeof addEventListener === 'function';
  // The title stays at the top as in the app. Without its glass, the words of a card would stand behind it.
  const head = document.querySelector('.top'),
    under = () => void head?.classList.toggle('scrolled', scrollY > SCROLLED_PX);
  if (listen) addEventListener('scroll', under, { passive: true });
  if (listen) under();
  if (!on) return draw({ k: 'off' });
  // A page kept by the browser comes back as it was left, with "Opening Google…" on its button.
  if (listen) addEventListener('pageshow', (e) => void (e.persisted && backFromGoogle()));
  // Back from Google with a one-time code, or with the reason why there is none.
  const back = /[?&](code|error)=/.test(location.search);
  try {
    const { createClient } = await import('@supabase/supabase-js');
    // PKCE, as in the app: the page comes back with ?code=, which the library trades for the sign-in by itself.
    client = createClient(SUPABASE_URL, SUPABASE_ANON, { global: { fetch: ask }, auth: { storageKey: PAGE_AUTH_KEY, storage: sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
    const { data } = await client.auth.getSession();
    if (back) history.replaceState(null, '', location.pathname);
    const u = data.session?.user;
    if (!u) return draw({ k: 'out', say: back ? NOT_IN : undefined });
    const who: Who = { email: u.email ?? '', since: sinceOf(u.created_at) };
    if (!(await madeJustNow(u))) return draw({ k: 'in', who });
    // The empty account this sign-in made goes again, so nothing of the person is kept that they never asked for.
    let kept: boolean;
    try {
      kept = !!(await client.rpc('delete_my_account', {})).error;
    } catch {
      kept = true;
    }
    if (kept) return draw({ k: 'in', who, say: `Nothing is saved for ${who.email}. If you used another Google account in the app, sign out and sign in with that one.` });
    await leave();
    draw({ k: 'out', say: `There is no ${APP_NAME} account for ${who.email}, so nothing was deleted. If you used another Google account in the app, sign in with that one.` });
  } catch {
    draw({ k: 'down' });
  }
}
