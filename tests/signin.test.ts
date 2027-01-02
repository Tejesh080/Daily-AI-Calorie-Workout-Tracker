import 'fake-indexeddb/auto';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Phase 5 of the product plan (21 December 2026): Google sign-in and sync wired into the app. The Supabase library
// and the Google plugin are stood in for here; the sync engine itself has its own tests (tests/sync*.test.ts).

const calls = vi.hoisted(() => ({ google: [] as unknown[], idToken: [] as unknown[], rpc: [] as string[], signOut: 0 }));
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client.apps.googleusercontent.com' }));
vi.mock('@capacitor/core', async (orig) => {
  const m = await orig<Record<string, any>>();
  return { ...m, Capacitor: { ...m.Capacitor, isNativePlatform: () => true } };
});
vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: {
    initialize: async (o: unknown) => void calls.google.push(['init', o]),
    logout: async () => {},
    login: async (o: { options: { nonce: string } }) => (calls.google.push(['login', o]), { provider: 'google', result: { idToken: 'google-id-token', responseType: 'online' } }),
  },
}));
const session = { user: { id: 'u1', email: 'person@example.com' } };
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithIdToken: async (o: unknown) => (calls.idToken.push(o), { error: null }),
      getSession: async () => ({ data: { session } }),
      getUser: async () => ({ data: { user: session.user }, error: null }),
      signOut: async () => (calls.signOut++, { error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    // As the real library: a request can be given a signal that ends it.
    rpc: (fn: string) => {
      const b = { abortSignal: () => b, then: (ok: (v: unknown) => unknown) => Promise.resolve((calls.rpc.push(fn), { data: [], error: null })).then(ok) };
      return b;
    },
  }),
}));

beforeEach(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, getElementById: () => null, visibilityState: 'visible' });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('removeEventListener', () => {});
  const { setState } = await import('../src/app');
  const { defaultState } = await import('../src/state');
  setState(defaultState());
});

describe('the sync hook that loads with the app', () => {
  it('says how sync is going in a few plain words', async () => {
    const { statusLine } = await import('../src/sync/hook');
    const now = 1_000_000_000;
    expect(statusLine(null, now)).toBe('Starting');
    expect(statusLine({ state: 'syncing' }, now)).toBe('Syncing');
    expect(statusLine({ state: 'offline' }, now)).toBe('You’re offline. Your data syncs when you’re back.');
    expect(statusLine({ state: 'error', error: 'x' }, now)).toBe('Couldn’t sync. It tries again by itself.');
    expect(statusLine({ state: 'full' }, now)).toBe('Your account is full. What you log from now on stays on this phone only. Save a backup under Your data to keep a second copy.');
    expect(statusLine({ state: 'synced', at: now - 20_000 }, now)).toBe('Synced just now');
    expect(statusLine({ state: 'synced', at: now - 5 * 60_000 }, now)).toBe('Synced 5 min ago');
    expect(statusLine({ state: 'synced', at: now - 3 * 3600_000 }, now)).toBe('Synced 3 h ago');
  });
  it('never loads the Supabase library or the Google plugin with the app: only the account module does', () => {
    const files = readdirSync('src', { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.ts')); // Windows writes sync\account.ts
    expect(files).toContain('sync/account.ts');
    for (const f of files) {
      if (f === 'sync/account.ts') continue;
      const src = readFileSync(`src/${f}`, 'utf8');
      expect(src, f).not.toMatch(/from '@supabase\/supabase-js'|from '@capgo\/capacitor-social-login'/);
      expect(src, f).not.toMatch(/from '\.{1,2}\/(sync\/)?account'/);
    }
    expect(readFileSync('src/main.ts', 'utf8')).toContain("import('./sync/account')");
    // The page for deleting an account is not the app. It gets the library the same way, when it is needed.
    expect(readFileSync('src/pages/deleteaccount.ts', 'utf8')).toContain("await import('@supabase/supabase-js')");
  });
});

describe('signing in with Google on Android', () => {
  it('gives Google the hashed nonce and Supabase the plain one, then starts syncing', async () => {
    const { signIn } = await import('../src/sync/account');
    const { syncRunning, syncEmail } = await import('../src/sync/hook');
    expect(await signIn()).toBe('ok');
    // Only Google's note about who it is: no key to the person's profile, which nothing here uses and which could fail.
    expect(calls.google[0]).toEqual(['init', { google: { webClientId: 'web-client.apps.googleusercontent.com', skipAuthOnlyAuthorizationAfterSignIn: true } }]);
    const sent = (calls.google[1] as [string, { options: { nonce: string } }])[1].options.nonce;
    const given = calls.idToken[0] as { provider: string; token: string; nonce: string };
    expect(given).toMatchObject({ provider: 'google', token: 'google-id-token' });
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(given.nonce)))].map((x) => x.toString(16).padStart(2, '0')).join('');
    expect(sent).toBe(hash);
    expect(sent).not.toBe(given.nonce);
    expect(syncRunning()).toBe(true);
    expect(syncEmail()).toBe('person@example.com');
    expect(calls.rpc).toContain('sync_pull');
  });
  it('signs in before Chrome 92, which brought crypto.randomUUID', async () => {
    const { signIn } = await import('../src/sync/account');
    const made = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true, writable: true });
    try {
      expect(await signIn()).toBe('ok');
      const { nonce } = calls.idToken[0] as { nonce: string };
      expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: made, configurable: true, writable: true });
    }
  });
  it('keeps a full copy of the phone\'s data before the first sync', async () => {
    const { loadBackup } = await import('../src/sync/store');
    expect(await loadBackup()).not.toBeNull();
  });
});

describe('signing out and deleting the account', () => {
  it('keeps the data on the phone by default, and removes it only when asked', async () => {
    const { signIn, signOut } = await import('../src/sync/account');
    const { S } = await import('../src/app');
    const { syncRunning } = await import('../src/sync/hook');
    await signIn();
    S.weights['2026-12-01'] = 80;
    expect(await signOut(false)).toBe('ok');
    expect(syncRunning()).toBe(false);
    expect(S.weights['2026-12-01']).toBe(80);
    await signIn();
    expect(await signOut(true)).toBe('ok');
    const { S: after } = await import('../src/app');
    expect(after.profile).toBeNull();
  });
  it('deletes the account on the server and keeps this phone\'s copy', async () => {
    const { signIn, deleteAccount } = await import('../src/sync/account');
    const { S } = await import('../src/app');
    await signIn();
    S.weights['2026-12-02'] = 79;
    const before = calls.signOut;
    expect(await deleteAccount()).toBe('ok');
    expect(calls.rpc).toContain('delete_my_account');
    expect(calls.signOut).toBe(before + 1);
    expect(S.weights['2026-12-02']).toBe(79);
  });
  // That nothing is removed while changes wait to upload is tested with real records in tests/account.test.ts.
});

// Google Play and India's data law ask for the same: say what is collected before it is, and let the person agree to
// it with a tap of their own. A tap beside the sheet, Back or "Not now" is not a yes.
describe('agreeing before Google opens', () => {
  const src = () => readFileSync('src/views/settings.ts', 'utf8');
  it('the button on the card opens the sheet and signs nobody in', () => {
    const [, does] = /\n {2}signin\(\) \{\n([\s\S]*?)\n {2}\},/.exec(src())!;
    expect(does).toMatch(/^ {4}openSheet\('signin'\);/m);
    expect(does).not.toContain('signIn('); // what the next tap needs may load meanwhile, no more
  });
  it('is the only way to sign in', () => {
    expect(src().match(/\.signIn\(/g)).toHaveLength(1);
    expect(src()).toMatch(/async signinok\(\) \{[^}]*\.signIn\(/);
  });
  it('says it is the connection, not a fault, when the code for signing in cannot be fetched without one', () => {
    // The website fetches it at the first tap: offline it read “That didn’t work” and “Couldn’t sign in with Google”.
    expect(src()).toMatch(/async signinok\(\)[\s\S]*?\.catch\(\(e: unknown\) => \{[\s\S]*?if \(navigator\.onLine === false\) return NO_NET;\s+reportError\(e\);/);
  });
  it('says what goes into the account, where it is kept, why, and how to stop', async () => {
    const { signInSheet } = await import('../src/views/settings');
    const { title, body } = signInSheet();
    expect(title).toBe('Before you sign in');
    for (const s of ['food log', 'weight', 'workouts', 'water and steps', 'profile', 'training plan', 'name, email address and profile picture', 'in Mumbai', 'No ads', 'Sign out', 'delete your account', 'href="privacy.html"', 'data-act="signinok"', 'Agree and sign in', 'data-act="closesheet"', 'Not now'])
      expect(body, s).toContain(s);
  });
});

describe('Your data in Settings', () => {
  it('says that a copy is in the account while signed in, and that all stays on the phone otherwise', async () => {
    const { dataNote } = await import('../src/views/settings');
    const { setSync } = await import('../src/sync/hook');
    setSync(null);
    expect(dataNote()).toContain('Your log, weight and workouts stay on this phone.');
    setSync({ changed: () => {}, now: async () => {} }, 'person@example.com');
    expect(dataNote()).toContain('Your log, weight and workouts are on this phone, with a copy in your account.');
    expect(dataNote()).not.toContain('stay on this phone');
    setSync(null);
  });
});
