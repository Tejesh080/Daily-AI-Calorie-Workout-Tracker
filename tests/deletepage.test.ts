import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_NAME } from '../src/brand';

// Google Play asks every app with accounts for a web address where an account can be deleted without the app
// (23 December 2026). This is that page: delete-account.html, with its code in src/pages/. It signs the person in
// with Google, as the app does, and deletes the account at the second tap.

type User = { id: string; email: string; created_at: string; last_sign_in_at: string };
const net = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string; created_at: string; last_sign_in_at: string } },
  /** Records in the account that is signed in. */
  rows: 3,
  calls: [] as string[],
  oauth: [] as { provider: string; options: { redirectTo: string; queryParams?: Record<string, string> } }[],
  /** What the sign-in library was set up with. */
  made: [] as { auth: Record<string, unknown>; global?: { fetch: (url: string, init?: RequestInit) => Promise<unknown> } }[],
  fail: '',
  /** The server answers only once this is settled. */
  hold: null as null | Promise<void>,
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, o: (typeof net.made)[number]) => {
    net.made.push(o);
    return {
      auth: {
        getSession: async () => {
          if (net.fail === 'load') throw new TypeError('Failed to fetch');
          return { data: { session: net.session }, error: null };
        },
        signInWithOAuth: async (a: (typeof net.oauth)[number]) => (net.oauth.push(a), { error: net.fail === 'oauth' ? new Error('Failed to fetch') : null }),
        signOut: async (a: { scope?: string }) => {
          net.calls.push(`signOut ${a?.scope ?? 'global'}`);
          net.session = null;
          return { error: null };
        },
      },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        net.calls.push(fn === 'sync_pull' ? `sync_pull ${JSON.stringify(args)}` : fn);
        await net.hold;
        if (fn === 'sync_pull') return net.fail === 'pull' ? { data: null, error: { message: 'Failed to fetch' } } : { data: Array(Math.min(net.rows, 1)).fill({ kind: 'weight' }), error: null };
        if (net.fail === 'delete') return { data: null, error: { message: 'TypeError: Failed to fetch' } };
        if (net.fail === 'expired') return { data: null, error: { message: 'JWT expired', code: 'PGRST303' } };
        if (net.fail === 'nobody') return { data: null, error: { message: 'not signed in', code: '42501' } };
        if (net.fail === 'denied') return { data: null, error: { message: 'permission denied for function delete_my_account', code: '42501' } };
        net.rows = 0;
        return { data: null, error: null };
      },
    };
  },
}));

let root: { innerHTML: string; addEventListener: (k: string, f: unknown) => void; querySelector: (sel: string) => { focus: () => void } | null };
let focused: string[];
let replaced: string[];
let kept: Map<string, string>;
let loc: { search: string; origin: string; pathname: string; hash: string; reload: () => void };
let active: { dataset: { act?: string } } | null;
/** The title bar: `on` while it has its glass. */
let head: { on: boolean; classList: { toggle: (c: string, on: boolean) => void } };

beforeEach(() => {
  vi.resetModules();
  Object.assign(net, { session: null, rows: 3, calls: [], oauth: [], made: [], fail: '', hold: null });
  focused = [];
  replaced = [];
  kept = new Map();
  active = null;
  root = { innerHTML: '<p class="boot">Loading…</p>', addEventListener: () => {}, querySelector: (sel) => (root.innerHTML.includes(sel.startsWith('h2') ? '<h2 tabindex' : sel.replace(/^\[data-act="(.+)"\]$/, 'data-act="$1"')) ? { focus: () => void focused.push(sel) } : null) };
  loc = { search: '', origin: 'https://calsandreps.vercel.app', pathname: '/delete-account.html', hash: '', reload: vi.fn() };
  head = { on: false, classList: { toggle: (_c: string, on: boolean) => void (head.on = on) } };
  vi.stubGlobal('scrollY', 0); // a browser always has it; the stand-in for one needs it wherever it listens
  vi.stubGlobal('document', {
    getElementById: (id: string) => (id === 'view' ? root : null),
    querySelector: (sel: string) => (sel === '.top' ? head : null),
    get activeElement() {
      return active;
    },
  });
  vi.stubGlobal('location', loc);
  vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, url: string) => void replaced.push(url) });
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The words on the page, as someone reads them. */
const words = () => root.innerHTML.replace(/<wbr>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const user = (o: Partial<User> = {}): User => ({ id: 'u1', email: 'asha@example.com', created_at: '2026-11-12T12:00:00Z', last_sign_in_at: '2026-12-23T10:00:00Z', ...o });
/** Opens the page. `on`: Google sign-in is live. */
const open = async (on = true) => {
  const m = await import('../src/pages/deleteaccount');
  await m.start(on);
  return m;
};
const deletes = () => net.calls.filter((c) => c === 'delete_my_account').length;

describe('the page itself', () => {
  const html = readFileSync('delete-account.html', 'utf8'),
    app = readFileSync('index.html', 'utf8');
  it('names the app, as Google Play asks of the page', () => {
    expect(html).toContain(`<title>Delete your account, ${APP_NAME}</title>`);
    expect(html).toMatch(new RegExp(`<h1>Delete your account</h1><small>${APP_NAME}</small>`));
    expect(html).toContain('<html lang="en" data-room="quiet">');
  });
  it('has the security policy of the app, and no code of its own in the page', () => {
    const policy = (s: string) => /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(s)?.[1];
    expect(policy(html)).toBe(policy(app));
    expect(policy(html)).toContain("script-src 'self'");
    expect([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0])).toEqual(['<script src="/old.js">', '<script type="module" src="/src/pages/delete.ts">']);
    expect(html).not.toMatch(/\son[a-z]+=/);
  });
  it('is drawn with the app’s own styles and type, with no tab bar', () => {
    const entry = readFileSync('src/pages/delete.ts', 'utf8');
    expect(entry).toContain("import '../styles.css';"); // which brings the type along
    expect(html).toContain('href="/src/fonts/text.woff2"');
    expect(html).toContain('<body data-tab="welcome">');
    expect(html).toMatch(/<meta name="color-scheme" content="dark">/);
    expect(html).toMatch(/<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
  });
  it('is built together with the app', () => {
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/input: \[[^\]]*'index\.html'[^\]]*'delete-account\.html'/);
  });
  // Seen on the first pictures of the page: scrolled, the words of a card stood behind the title.
  it('gives the title its glass once the page runs under it, as in the app', async () => {
    const heard: Record<string, () => void> = {};
    vi.stubGlobal('addEventListener', (k: string, f: () => void) => void (heard[k] = f));
    vi.stubGlobal('scrollY', 0);
    await open();
    expect(head.on).toBe(false);
    const at = +/export const SCROLLED_PX = (\d+)/.exec(readFileSync('src/app.ts', 'utf8'))![1];
    vi.stubGlobal('scrollY', at + 1);
    heard.scroll();
    expect(head.on).toBe(true);
    vi.stubGlobal('scrollY', at);
    heard.scroll();
    expect(head.on).toBe(false);
  });
  // Seen in Chrome 80, which has no :focus-visible: a box stood around "Your account is deleted" after the tap.
  it('draws no ring around a heading that takes the focus, as the app does for a sheet and a step of the welcome', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('h2[tabindex]:focus{outline:0}');
    expect(css).toContain('.sheet-p:focus{outline:none}');
    expect(css).toContain('.ws:focus,.ws:focus-visible{outline:0}');
  });
  it('says what is wrong where its code cannot run', () => {
    expect(html).toMatch(/<main id="view" data-old="This browser is too old to show this page\. [^"]+"><p class="boot">Loading…<\/p><\/main>/);
    expect(html).toMatch(/<noscript>[^<]*JavaScript[^<]*<\/noscript>/);
  });
});

describe('while Google sign-in is not live', () => {
  it('says that there are no accounts yet and how to delete what is on the phone, and offers no sign-in', async () => {
    await open(false);
    expect(words()).toContain('There are no accounts yet');
    expect(words()).toContain('Settings, Your data, Delete all my data');
    expect(root.innerHTML).not.toContain('data-act="signin"');
    expect(root.innerHTML).not.toContain('Loading');
    expect(net.made).toEqual([]);
  });
  it('goes by the app’s own switch', async () => {
    const { GOOGLE_WEB_CLIENT_ID } = await import('../src/config');
    const m = await import('../src/pages/deleteaccount');
    await m.start();
    expect(root.innerHTML.includes('data-act="signin"')).toBe(!!GOOGLE_WEB_CLIENT_ID);
  });
});

describe('signed out', () => {
  it('offers Google first, then says what is deleted and what stays', async () => {
    await open();
    const page = words();
    expect(page).toMatch(/Sign in first.*Sign in with Google.*What is deleted.*What stays/);
    for (const kept of ['food log', 'workouts', 'meals', 'meal plan', 'training plan', 'shopping list', 'settings']) expect(page, kept).toContain(kept); // all that the account can hold
    expect(page).toContain('Your name and email address');
    expect(page).toContain('food log, weigh-ins, measurements, workouts, steps and water');
    expect(page).toContain('gone within 7 days');
    expect(page).toContain('What is on your phone stays there');
    expect(page).toContain('Settings, Your data, Delete all my data');
    expect(root.innerHTML).toContain('<a class="link" href="privacy.html">Privacy policy</a>');
    expect(root.innerHTML).not.toContain('data-act="delete"');
  });
  it('keeps its sign-in for this tab only and under a name of its own: the web app is never signed in from here', async () => {
    await open();
    const appKey = /export const AUTH_KEY = '([^']+)'/.exec(readFileSync('src/sync/hook.ts', 'utf8'))![1];
    expect(net.made).toHaveLength(1);
    const { auth } = net.made[0];
    expect(auth.storageKey).toBe('calsandreps-delete');
    expect(auth.storageKey).not.toBe(appKey);
    expect(auth.storage).toBe(sessionStorage);
    expect(auth).toMatchObject({ persistSession: true, detectSessionInUrl: true, flowType: 'pkce' });
  });
  it('goes to Google with a choice of account, and comes back to this page', async () => {
    const m = await open();
    await m.tap('signin');
    expect(net.oauth).toEqual([{ provider: 'google', options: { redirectTo: 'https://calsandreps.vercel.app/delete-account.html', queryParams: { prompt: 'select_account' } } }]);
    expect(words()).toContain('Opening Google…');
    await m.tap('signin');
    expect(net.oauth).toHaveLength(1);
  });
  it('gives the button back when Google’s page does not come, or the person comes back from it with Back', async () => {
    const heard: Record<string, (e: { persisted: boolean }) => void> = {};
    vi.stubGlobal('addEventListener', (k: string, f: (e: { persisted: boolean }) => void) => void (heard[k] = f));
    vi.useFakeTimers();
    const m = await open();
    await m.tap('signin');
    heard.pageshow({ persisted: false }); // the page was loaded anew: nothing to put right
    expect(words()).toContain('Opening Google…');
    heard.pageshow({ persisted: true }); // the browser kept the page and shows it again as it was left
    expect(words()).toContain('Sign in with Google');
    await m.tap('signin');
    expect(words()).toContain('Opening Google…');
    await vi.advanceTimersByTimeAsync(9_999);
    expect(words()).toContain('Opening Google…');
    await vi.advanceTimersByTimeAsync(1);
    expect(words()).toContain('Sign in with Google');
    expect(net.oauth).toHaveLength(2);
  });
  it('says so when Google cannot be opened', async () => {
    const m = await open();
    net.fail = 'oauth';
    await m.tap('signin');
    expect(words()).toContain('Couldn’t open Google’s sign-in. Check your connection and try again.');
    expect(root.innerHTML).toContain('role="alert"');
    expect(words()).toContain('Sign in with Google');
  });
  it('back from Google without a sign-in: says that nothing was deleted, and cleans the address', async () => {
    loc.search = '?error=access_denied&error_description=The+user+denied+access';
    await open();
    expect(words()).toContain('You were not signed in, so nothing was deleted. Tap Sign in with Google to try again.');
    expect(replaced).toEqual(['/delete-account.html']);
    expect(words()).not.toContain('denied');
  });
});

describe('signed in', () => {
  it('shows whose account it is and since when, and takes the one-time code out of the address', async () => {
    loc.search = '?code=3f2a';
    net.session = { user: user() };
    await open();
    expect(replaced).toEqual(['/delete-account.html']);
    expect(words()).toMatch(/asha@example\.com In use since 12 Nov 2026/);
    expect(words()).toMatch(/Sign out.*Delete account.*What is deleted.*What stays/);
    expect(words()).toContain('A deleted account can’t be brought back');
    expect(root.innerHTML).not.toContain('data-act="signin"');
    expect(deletes()).toBe(0);
  });
  it('shows the delete button as the app does: a red pill, last, in a row of its own', async () => {
    net.session = { user: user() };
    await open();
    expect(root.innerHTML).toMatch(/<div class="row del"><button type="button" class="ghost danger" data-act="delete">Delete account<\/button><\/div><\/div>/);
  });
  it('never puts what the account says into the page as code', async () => {
    net.session = { user: user({ email: '<img src=x onerror=alert(1)>@example.com' }) };
    await open();
    expect(root.innerHTML).not.toContain('<img');
    expect(root.innerHTML.replace(/<wbr>/g, '')).toContain('&lt;img src=x onerror=alert(1)&gt;@example.com');
  });
  it('lets a long email address go to the next line after a dot or the @, not in the middle of a name', async () => {
    net.session = { user: user({ email: 'asha.verma@mail.example.co.in' }) };
    await open();
    expect(root.innerHTML).toContain('<b>asha.<wbr>verma@<wbr>mail.<wbr>example.<wbr>co.<wbr>in</b>');
  });
  it('signs out without deleting anything', async () => {
    net.session = { user: user() };
    const m = await open();
    await m.tap('signout');
    expect(net.calls).toEqual(['signOut local']);
    expect(words()).toContain('Sign in with Google');
    expect(focused).toEqual(['h2[tabindex]']);
  });
});

describe('deleting the account', () => {
  const signedIn = async () => {
    net.session = { user: user() };
    vi.useFakeTimers();
    return open();
  };
  it('takes two taps, and the second must not be the bounce of the first', async () => {
    const m = await signedIn();
    await m.tap('delete');
    expect(deletes()).toBe(0);
    expect(words()).toContain('Tap again to delete your account');
    await vi.advanceTimersByTimeAsync(150);
    await m.tap('delete');
    expect(deletes()).toBe(0);
    await vi.advanceTimersByTimeAsync(400);
    await m.tap('delete');
    expect(deletes()).toBe(1);
    expect(words()).toContain('Your account is deleted');
  });
  it('waits for the second tap as long as the app does, then the button goes back', async () => {
    const appCode = readFileSync('src/app.ts', 'utf8'),
      m = await signedIn();
    const { ARM_MS, ARM_MIN_MS } = m;
    expect([ARM_MS, ARM_MIN_MS]).toEqual([+/export const ARM_MS = (\d+)/.exec(appCode)![1], +/export const ARM_MIN_MS = (\d+)/.exec(appCode)![1]]);
    active = { dataset: { act: 'delete' } };
    await m.tap('delete');
    expect(focused).toEqual(['[data-act="delete"]']); // the button is drawn again: the focus stays on it
    await vi.advanceTimersByTimeAsync(ARM_MS - 1);
    expect(words()).toContain('Tap again to delete your account');
    await vi.advanceTimersByTimeAsync(1);
    expect(words()).not.toContain('Tap again');
    expect(words()).toContain('Delete account');
    await m.tap('delete');
    expect(deletes()).toBe(0);
  });
  it('says what was deleted and what is still on the phone, signs out here, and puts the focus on that news', async () => {
    const m = await signedIn();
    kept.set('calsandreps-delete', '{"access_token":"x"}');
    kept.set('calsandreps-delete-code-verifier', 'v');
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    await m.tap('delete');
    expect(net.calls).toEqual(['delete_my_account', 'signOut local']);
    expect([...kept.keys()]).toEqual([]);
    const page = words();
    expect(page).toContain('Your account is deleted');
    expect(page).toContain('gone within 7 days');
    expect(page).toContain('What is on your phone is still there. To remove it too, open the app and go to Settings, Your data, Delete all my data, or uninstall the app.');
    expect(page).toContain('The app on your phone signs itself out');
    expect(root.innerHTML).not.toMatch(/data-act="(delete|signout|signin)"/);
    expect(focused.at(-1)).toBe('h2[tabindex]');
  });
  it('asks the server once, however often the button is tapped while it works', async () => {
    const m = await signedIn();
    let answer = () => {};
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    net.hold = new Promise((r) => (answer = r));
    const first = m.tap('delete');
    await vi.advanceTimersByTimeAsync(10);
    expect(words()).toContain('Deleting…');
    await m.tap('delete');
    await m.tap('signout');
    await vi.advanceTimersByTimeAsync(5000);
    expect(words()).toContain('Deleting…');
    answer();
    await first;
    expect(net.calls).toEqual(['delete_my_account', 'signOut local']);
    expect(words()).toContain('Your account is deleted');
  });
  it('says so when the account could not be deleted, and stays signed in for another try', async () => {
    const m = await signedIn();
    net.fail = 'delete';
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    await m.tap('delete');
    expect(words()).toContain('Couldn’t delete the account. Check your connection and try again.');
    expect(root.innerHTML).toContain('role="alert"');
    expect(words()).toContain('asha@example.com');
    expect(words()).not.toContain('Your account is deleted');
    expect(words()).not.toContain('Tap again');
    net.fail = '';
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    await m.tap('delete');
    expect(words()).toContain('Your account is deleted');
  });
  it.each(['expired', 'nobody'])('a sign-in that ran out meanwhile (%s): says that nothing was deleted and asks to sign in again', async (how) => {
    const m = await signedIn();
    net.fail = how;
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    await m.tap('delete');
    expect(words()).toContain('Your sign-in ran out, so nothing was deleted. Sign in again to delete the account.');
    expect(words()).toContain('Sign in with Google');
    expect(words()).not.toContain('Your account is deleted');
    expect(net.calls).toEqual(['delete_my_account', 'signOut local']);
  });
  // The database has one number for "nobody is signed in" and for a right that is missing on the server.
  it('a server that refuses for a reason of its own: says that it failed, and does not send the person to Google again', async () => {
    const m = await signedIn();
    net.fail = 'denied';
    await m.tap('delete');
    await vi.advanceTimersByTimeAsync(500);
    await m.tap('delete');
    expect(words()).toContain('Couldn’t delete the account. Check your connection and try again.');
    expect(words()).toContain('asha@example.com');
    expect(words()).not.toContain('Sign in with Google');
    expect(net.calls).toEqual(['delete_my_account']);
  });
});

// Signing in with a Google account the app never saw makes an account at that moment: Supabase knows no sign-in
// without one. Someone with two Google accounts who picks the wrong one would be told "Your account is deleted" while
// the real one is still there.
describe('a Google account that never had an account here', () => {
  const fresh = () => user({ email: 'other@example.com', created_at: '2026-12-23T10:00:00Z', last_sign_in_at: '2026-12-23T10:00:01Z' });
  it('takes away the empty account that signing in made, and says that there was none', async () => {
    net.session = { user: fresh() };
    net.rows = 0;
    await open();
    expect(net.calls).toEqual(['sync_pull {"after_rev":0,"max_rows":1}', 'delete_my_account', 'signOut local']);
    expect(words()).toContain('There is no Cals and Reps account for other@example.com, so nothing was deleted. If you used another Google account in the app, sign in with that one.');
    expect(words()).toContain('Sign in with Google');
    expect(words()).not.toContain('Your account is deleted');
    // Seen at twice the text size: the address went to the next line in the middle of "com".
    expect(root.innerHTML).toContain('for other@<wbr>example.<wbr>com, so nothing was deleted. If');
  });
  it('is never one that holds something, or was made before this sign-in', async () => {
    net.session = { user: fresh() };
    net.rows = 2;
    await open();
    expect(deletes()).toBe(0);
    expect(words()).toContain('other@example.com');
    expect(words()).toContain('Delete account');
    vi.resetModules();
    Object.assign(net, { session: { user: user() }, rows: 0, calls: [] });
    await open();
    expect(net.calls).toEqual([]);
    expect(words()).toContain('Delete account');
  });
  it('is left alone when its records cannot be read, or the dates are missing', async () => {
    net.session = { user: fresh() };
    net.rows = 0;
    net.fail = 'pull';
    await open();
    expect(deletes()).toBe(0);
    expect(words()).toContain('Delete account');
    vi.resetModules();
    Object.assign(net, { session: { user: { id: 'u2', email: 'x@example.com' } as User }, rows: 0, calls: [], fail: '' });
    await open();
    expect(net.calls).toEqual([]);
    expect(words()).toContain('Delete account');
    expect(words()).not.toContain('In use since');
  });
  it('stays, with the reason, when it cannot be taken away', async () => {
    net.session = { user: fresh() };
    net.rows = 0;
    net.fail = 'delete';
    await open();
    expect(words()).toContain('Nothing is saved for other@example.com. If you used another Google account in the app, sign out and sign in with that one.');
    expect(words()).toContain('Delete account');
  });
});

describe('when the page cannot reach the server', () => {
  // A request had no time limit: on a connection that stalls the page said "Loading…" or "Deleting…" for minutes.
  it('gives up on every request after 20 seconds, as the app does on deleting', async () => {
    const timeout = AbortSignal.timeout;
    (AbortSignal as { timeout?: unknown }).timeout = undefined; // as a phone before Chrome 103 does it, with a clock the test can turn
    const sent: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (sent.push({ url, init }), 'the answer'));
    vi.useFakeTimers();
    try {
      const m = await open();
      const ask = net.made[0].global!.fetch;
      expect(await ask('https://server/rest/v1/rpc/delete_my_account', { method: 'POST', headers: { apikey: 'k' } })).toBe('the answer');
      expect(sent[0]).toMatchObject({ url: 'https://server/rest/v1/rpc/delete_my_account', init: { method: 'POST', headers: { apikey: 'k' } } });
      const signal = sent[0].init.signal!;
      await vi.advanceTimersByTimeAsync(m.GIVE_UP_MS - 1);
      expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signal.aborted).toBe(true);
      expect(m.GIVE_UP_MS).toBe(20_000);
      expect(m.GIVE_UP_MS).toBe(+/const GIVE_UP_MS = ([\d_]+)/.exec(readFileSync('src/sync/account.ts', 'utf8'))![1].replace(/_/g, ''));
      // A request that brings a limit of its own keeps it.
      const own = new AbortController().signal;
      await ask('https://server/auth/v1/token', { signal: own });
      expect(sent[1].init.signal).toBe(own);
    } finally {
      AbortSignal.timeout = timeout;
      vi.useRealTimers();
    }
  });
  it('says so, and "Try again" loads it again', async () => {
    net.fail = 'load';
    const m = await open();
    expect(words()).toContain('Couldn’t reach the server');
    expect(words()).toContain('Nothing was deleted');
    expect(root.innerHTML).toContain('role="alert"');
    await m.tap('again');
    expect(loc.reload).toHaveBeenCalledOnce();
  });
});

it('says that there is no connection instead of leaving for a page that does not come', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  await open();
  await (await import('../src/pages/deleteaccount')).tap('signin');
  expect(words()).toContain('You’re offline. Connect to the internet to sign in.');
  expect(net.oauth).toEqual([]);
});
