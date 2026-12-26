import { GOOGLE_DIRECT, GOOGLE_WEB_CLIENT_ID } from '../config';
import { NEW_ADDRESS } from '../moved';

// The website's way to Google and back without going through the sign-in server (since 27 December 2026). Going through it
// cost a second or two each way on a phone far from Mumbai, Google's page named the server's address in place of ours, and
// the link back could be opened twice: an iPhone looks at links by itself, both visits made the same new account at once, and
// the person's own one got an error (a friend of the owner, 26 December 2026). Google now brings its signed note about the
// person (an ID token) straight back, behind the # of the address, which never leaves the browser.

/** What was sent along to Google, kept until the way back: `state` says that this browser asked, `nonce` that the note is for this time. */
const KEY = 'calsandreps-google';
const HALF_HOUR = 30 * 60_000;

/** Only the real address is known to Google; a preview build and the test server go through the sign-in server. */
export const goesDirect = () => GOOGLE_DIRECT && typeof location !== 'undefined' && location.origin + location.pathname === NEW_ADDRESS;

const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
export async function sha256Hex(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Google's page for choosing an account, with the way back to this one. False when the browser keeps nothing, not even for that long. */
export async function toGoogle(): Promise<boolean> {
  const state = secret(),
    nonce = secret();
  try {
    localStorage.setItem(KEY, JSON.stringify({ state, nonce, at: Date.now() }));
  } catch {
    return false;
  }
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  // The choice of account is always offered: Google goes on by itself with the only one it knows, and whoever signed in with
  // the wrong one could never take the other.
  u.search = new URLSearchParams({ client_id: GOOGLE_WEB_CLIENT_ID, redirect_uri: NEW_ADDRESS, response_type: 'id_token', scope: 'openid email profile', state, nonce: await sha256Hex(nonce), prompt: 'select_account' }).toString();
  location.assign(u.href);
  return true;
}

export interface Back {
  /** Google's note, with the plain nonce the sign-in server checks it by. */
  token?: string;
  nonce?: string;
  /** Why there is none, as Google says it ("access_denied"). */
  error?: string;
}
/** What Google sent back with this address, taken out of it at once; null when this is an ordinary visit. */
export function fromGoogle(): Back | null {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('state') || !(p.has('id_token') || p.has('error'))) return null;
  history.replaceState(null, '', location.pathname + location.search);
  let asked: { state?: string; nonce?: string; at?: number } = {};
  try {
    asked = JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof asked;
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept: it was not asked for here */
  }
  // Somebody else's note, behind a link: whoever opened it would write their log into another person's account.
  if (asked.state !== p.get('state') || !(Date.now() - (asked.at ?? 0) < HALF_HOUR)) return { error: 'state' };
  return p.has('id_token') ? { token: p.get('id_token')!, nonce: asked.nonce } : { error: p.get('error')! };
}
