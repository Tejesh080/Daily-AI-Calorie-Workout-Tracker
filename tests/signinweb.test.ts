import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// Signing in on the website by way of the sign-in server: the page is left for Google's and comes back with a one-time code,
// or with a reason why not. The straight way, which is the usual one, is in tests/google.test.ts.
// Nothing was said after that before 26 December 2026. The library is stood in for; the real one, a real browser and the
// real database rules were tried with scripts/signin-check.mjs.
const web = vi.hoisted(() => ({ session: null as unknown, error: null as unknown, asked: [] as { options: Record<string, unknown> }[], rows: [] as unknown[], left: Infinity, after: null as number | null }));
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client', GOOGLE_DIRECT: false }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      initialize: async () => ({ error: web.error }),
      getSession: async () => ({ data: { session: web.session } }),
      signInWithOAuth: async (o: { options: Record<string, unknown> }) => (web.asked.push(o), { error: null }),
      signOut: async () => ((web.session = null), { error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    rpc: async (fn: string, a: { after_rev?: number }) => (web.left-- > 0 ? { data: fn === 'sync_pull' && (!a.after_rev || web.after === 0) ? web.rows : [], error: null } : { data: null, error: { message: 'fetch failed' } }),
  }),
}));

const page = standIn();
vi.stubGlobal('navigator', { onLine: true });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const tabStore = new Map<string, string>();
vi.stubGlobal('sessionStorage', { getItem: (k: string) => tabStore.get(k) ?? null, setItem: (k: string, v: string) => tabStore.set(k, v), removeItem: (k: string) => tabStore.delete(k) });
vi.stubGlobal('addEventListener', () => {});
vi.stubGlobal('removeEventListener', () => {});
const app = await import('../src/app');
const { defaultState, kvClear } = await import('../src/state');
const settings = await import('../src/views/settings');
const { seeDiary, vToday } = await import('../src/views/today');
const { setSync } = await import('../src/sync/hook');
const profile = { sex: 'f' as const, age: 34, heightCm: 160, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' as const };
const said = () => page.message().replace(/<[^>]+>/g, '');
let address = '';

/** The website opened again by Google with this address, by someone who has a log here (`used`) or on a new phone. */
async function back(search: string, used: boolean) {
  address = `/${search}`;
  setSync(null);
  await kvClear([]);
  vi.stubGlobal('location', { hash: '', search, pathname: '/', origin: 'https://calsandreps.vercel.app', hostname: 'calsandreps.vercel.app' });
  app.setState({ ...defaultState(), ...(used && { profile }) });
  seeDiary(); // as at every start (src/main.ts)
  app.route();
  await settings.backFromGoogle();
}
beforeEach(() => {
  Object.assign(web, { session: null, error: null, asked: [], rows: [], left: Infinity, after: null });
  vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, url: string) => (address = url) });
  setSync(null);
  page.clear();
});
const priya = { user: { id: 'u1', email: 'priya@example.com' } };

describe('going to Google', () => {
  it('comes back to this page, and always offers the choice of account', async () => {
    vi.stubGlobal('location', { hash: '#settings', search: '', pathname: '/', origin: 'https://calsandreps.vercel.app', hostname: 'calsandreps.vercel.app' });
    app.setState({ ...defaultState(), profile });
    const { signIn } = await import('../src/sync/account');
    expect(await signIn()).toBe('redirect');
    expect(web.asked).toEqual([{ provider: 'google', options: { redirectTo: 'https://calsandreps.vercel.app/', queryParams: { prompt: 'select_account' } } }]);
  });
});

// 26 December 2026: after its three tries the app says so and leaves the button. Whoever tapped that got no try of the app's own any more.
describe('a sign-in the server lost', () => {
  it('is tried three times by itself, and three times again when the person taps the button', async () => {
    const lost = { name: 'AuthPKCEGrantCodeExchangeError', message: 'Database error saving new user', details: { error: 'server_error', code: 'unexpected_failure' } };
    const { signIn } = await import('../src/sync/account');
    tabStore.clear();
    for (const _ of [1, 2]) {
      expect(await signIn()).toBe('redirect');
      for (const tries of [2, 3, 4, 4]) {
        web.error = lost;
        await back('?error=server_error', false);
        expect(web.asked.length).toBe(tries);
      }
      web.asked = [];
    }
  });
});

describe('back from Google', () => {
  it('says that the person is signed in, and takes the one-time code out of the address', async () => {
    web.session = priya;
    await back('?code=once', true);
    expect(said()).toBe('Signed in. Your data is syncing.');
    expect(address).toBe('/');
  });
  // From "What did you do?" on Train it came back to a screen without it (29 December 2026).
  it('opens the workout that was about to be told, for its day, once', async () => {
    web.session = priya;
    tabStore.set('calsandreps-then', JSON.stringify({ hash: '#train', tell: 1, date: '2026-12-21' }));
    await back('?code=once', true);
    expect(app.sheet).toBe('tell');
    expect(page.html()).toContain('value="2026-12-21"');
    app.closeSheet();
    expect(tabStore.has('calsandreps-then')).toBe(false);
  });
  it('on a new phone brings what is in the account', async () => {
    web.session = priya;
    web.rows = [{ kind: 'profile', id: 'profile', rev: 1, deleted: false, data: { value: profile } }];
    await back('?code=once', false);
    expect(app.tab).toBe('today');
    expect(said()).toBe('Everything in your account is now on this phone');
  });
  it('on a new phone opens the meal eaten last, not every meal that came down', async () => {
    web.session = priya;
    const d = new Date().toLocaleDateString('en-CA'),
      food = (id: string, slot: string, t: number, rev: number) => ({ kind: 'entry', id, rev, deleted: false, data: { id, slot, name: `Food ${id}`, fid: null, g: 100, v: [100], t, day: d } });
    web.rows = [{ kind: 'profile', id: 'profile', rev: 1, deleted: false, data: { value: profile } }, food('a', 'b', Date.now() - 2000, 2), food('b', 'l', Date.now() - 1000, 3)];
    await back('?code=once', false);
    expect(vToday().match(/data-act="mealopen"[^>]*aria-expanded="\w+"/g)!.map((x) => /expanded="true"/.test(x))).toEqual([false, true]);
  });
  it('closes a sheet when everything was deleted on the other phone, and shows the welcome', async () => {
    web.session = priya;
    await back('?code=once', true);
    app.openSheet('signin');
    web.rows = [{ kind: 'profile', id: 'profile', rev: 9, deleted: true, data: null }];
    const { syncNow } = await import('../src/sync/hook');
    web.after = 0;
    await syncNow();
    expect(app.tab).toBe('welcome');
    expect(app.sheet).toBeNull();
  });
  it('on a new phone says so when the account is empty, or when not all of it came', async () => {
    web.session = priya;
    await back('?code=once', false);
    expect(app.tab).toBe('welcome');
    expect(said()).toBe('Signed in. Getting what is in your account.'); // then the questions, with who is signed in over them: no message on their boxes
    web.left = 0;
    await back('?code=once', false);
    expect(said()).toBe('Couldn’t get your data yet. It tries again by itself.');
    web.left = 1;
    web.rows = [{ kind: 'profile', id: 'profile', rev: 1, deleted: false, data: { value: profile } }];
    await back('?code=once', false);
    expect(app.tab).toBe('today');
    expect(said()).toBe('Couldn’t get all of your data yet. It tries again by itself.');
  });
  // A friend's iPhone on 26 December 2026: iOS opened the link back as well, both made the new account, and the person got the error.
  it('goes once more, without asking, when the sign-in server lost it, but not for ever', async () => {
    web.error = { name: 'AuthImplicitGrantRedirectError', message: 'Database error saving new user', details: { error: 'server_error', code: 'unexpected_failure' } };
    for (let n = 1; n <= 3; n++) {
      await back('?error=server_error', true);
      expect(web.asked).toHaveLength(n);
      expect(web.asked[n - 1].options.queryParams).toEqual({}); // Google goes through with the account that was just chosen
      expect(said()).toBe('Signing you in');
    }
    await back('?error=server_error', true);
    expect(web.asked).toHaveLength(3);
    expect(said()).toBe('Couldn’t sign in with Google. Try again.');
    web.error = null;
    web.session = priya;
    await back('?code=once', true);
    expect(tabStore.size).toBe(0);
  });
  it('says why nobody is signed in, and cleans the address as well', async () => {
    const why = async (error: unknown) => {
      web.error = error;
      await back('?error=access_denied', true);
      expect(address).toBe('/');
      return said();
    };
    expect(await why({ name: 'AuthImplicitGrantRedirectError', message: 'The user denied the request', details: { error: 'access_denied', code: 'access_denied' } })).toBe('Sign-in cancelled');
    expect(await why({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe('Couldn’t reach the server. Check your connection and try again.');
    expect(await why({ name: 'AuthApiError', message: 'invalid flow state, flow state has expired' })).toBe('Couldn’t sign in with Google. Try again.');
    expect(await why(null)).toBe('Google didn’t finish the sign-in. Try again.');
  });
});

describe('the welcome', () => {
  it('says so on the start page when Google closed without signing anybody in, and what else can be done', async () => {
    // 28 December 2026: a friend of the owner chose an account and was back at the same buttons without a word. Google also says
    // "cancelled" to somebody it does not let in, so silence was wrong for both.
    web.error = { name: 'AuthImplicitGrantRedirectError', message: 'The user denied the request', details: { error: 'access_denied', code: 'access_denied' } };
    web.session = null;
    app.setState(defaultState());
    await back('?error=access_denied', true);
    const out = settings.vWelcome();
    expect(out).toContain('<p class="warn" role="alert">Google closed without signing you in. Try again, or choose another Google account.</p>');
    expect(out).toContain('Continue with Google');
  });
  it('offers Google and nothing else, and says who is signed in once someone is', async () => {
    vi.stubGlobal('location', { hash: '', search: '', pathname: '/', origin: 'https://calsandreps.vercel.app', hostname: 'calsandreps.vercel.app' });
    app.setState(defaultState());
    const out = settings.vWelcome();
    expect(out).toMatch(/data-act="signin"><svg class="glogo"[\s\S]*?<\/svg>Continue with Google<\/button>/);
    expect(out).not.toMatch(/without an account|unless you sign in|data-act="wstep" data-k="0"/);
    // A backup from before waits behind the sign-in, on the first of the questions.
    expect(out.indexOf('Restore a backup')).toBeGreaterThan(out.indexOf('data-act="psex"'));
    setSync({ changed: () => {}, now: async () => {} }, 'priya@example.com');
    const inn = settings.vWelcome();
    expect(inn).toMatch(/<span>Signed in as <b>priya@<wbr>example\.<wbr>com<\/b><\/span><span id="syncst">Starting<\/span><button type="button" class="link" data-act="wzout">Sign out<\/button>/);
    expect(inn).not.toContain('data-act="signin"');
  });
});
