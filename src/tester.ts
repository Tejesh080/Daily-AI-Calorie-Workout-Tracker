import { httpTransport, resetAiTransport, setAiTransport, testerTransport } from './ai';
import { AI_FN, SUPABASE_ANON } from './config';
import { kvGet, kvPut, within } from './state';
import { signedInHere } from './sync/hook';
import { esc, timedOut, timeLimit } from './util';
import { TESTER_REFUSED } from '../supabase/functions/ai-food/sanitize';

// AI logging is on for everyone who is signed in (since 27 December 2026), with a few meals a day free. A tester code turns it
// on without an account, with the testers' larger allowance. The code is checked by the
// server on every request. It is kept apart from the app's saved data, so it never ends up in a backup file.

const KEY = 'tester';
let on = false;
/** Whether AI logging is on through a tester code on this phone. */
export const testerOn = () => on;

function apply(code: string) {
  on = !!code;
  if (code) {
    const ask = testerTransport(AI_FN, SUPABASE_ANON, code);
    // An empty meal wakes the server: it is refused before it counts for anything (as in checkTester() below).
    setAiTransport(ask, () => ask({}).catch(() => {}));
  }
  else if (signedInHere()) {
    // The code for the account loads after the first screen, but the way into AI logging is there from the start.
    const ask = httpTransport(AI_FN, async () => (await import('./sync/account')).accessToken());
    setAiTransport(ask, () => ask({}).catch(() => {}));
  } else resetAiTransport();
}
/** Someone signed in or out: AI logging follows, unless a tester code keeps it on. */
export const followAi = () => {
  if (!on) apply('');
};

/** At start-up: turn AI logging on if a tester code was saved earlier. The first screen waits for this, but never longer than `ms`. */
export async function loadTester(ms = 2000) {
  try {
    const c = await within(kvGet(KEY), ms);
    if (typeof c === 'string' && c) return apply(c);
  } catch {
    /* no storage: no code */
  }
  followAi();
}

/**
 * Asks the server whether a tester code is right, without using up an AI log: an empty request is refused
 * for a wrong code before anything else, and for being empty when the code is right.
 */
export async function checkTester(code: string, fetcher: typeof fetch = fetch, fnUrl = AI_FN, anonKey = SUPABASE_ANON): Promise<{ r: 'ok' | 'offline' | 'failed' } | { r: 'wrong'; why: string }> {
  // The code goes in a header, which holds plain letters only. With any other the request could not even be sent, and
  // that looked like no connection.
  if (!/^[\x20-\x7e]*$/.test(code)) return { r: 'wrong', why: TESTER_REFUSED.wrong };
  try {
    const res = await fetcher(fnUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anonKey}`, apikey: anonKey, 'x-tester-code': code }, body: '{}', signal: timeLimit(20_000) });
    const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    if (res.status === 400 && body?.error === 'input') return { r: 'ok' };
    // The server says why: no code set up on it, a code there that is too short, or a code that does not match. Any
    // other answer is trouble on the server and says nothing about the code.
    return body?.error === 'signin' ? { r: 'wrong', why: body.message || TESTER_REFUSED.wrong } : { r: 'failed' };
  } catch (e) {
    return { r: timedOut(e) ? 'failed' : 'offline' };
  }
}

/** Saves a tester code and turns AI logging on, or clears it with an empty code. A phone that cannot save it still uses it until the app closes. */
export async function setTester(code: string) {
  apply(code);
  await kvPut(KEY, code).catch(() => {});
}
/** The box for a tester code, with what was typed in it: in Settings, and where the server refuses the one this phone has. */
export const codeBox = (typed: string) => `<label class="full">Tester code<input name="code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="80" value="${esc(typed)}" required></label>`;
export const SHORT_CODE = 'That code is too short. Check it and try again.';
/** Turns AI logging off without touching what is stored (clearPhone() empties that). */
export const forgetTester = () => apply('');
