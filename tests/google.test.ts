import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Straight to Google and back, without the sign-in server in between. The real library, the real sign-in server's code and a
// real browser were tried on 26 December 2026 with an iPhone that opens the link back a second time by itself.
vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client', GOOGLE_DIRECT: true }));
const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
let went = '',
  address = '';
const at = (hash = '', origin = 'https://calsandreps.vercel.app') =>
  vi.stubGlobal('location', { hash, search: '', pathname: '/', origin, hostname: origin.slice(8), assign: (u: string) => (went = u) });
vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, u: string) => (address = u) });
const { fromGoogle, goesDirect, toGoogle } = await import('../src/sync/google');
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', store);
  went = address = '';
  at();
});
const asked = () => Object.fromEntries(new URL(went).searchParams);

describe('the way to Google', () => {
  it('is the direct one at the real address only: Google knows no other', () => {
    expect(goesDirect()).toBe(true);
    for (const o of ['https://preview-123.vercel.app', 'https://cut-to-90.vercel.app', 'https://localhost']) {
      at('', o);
      expect(goesDirect(), o).toBe(false);
    }
  });
  it('asks for a note about the person, and always for the choice of account', async () => {
    expect(await toGoogle()).toBe(true);
    expect(went).toMatch(/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
    const { state, nonce } = JSON.parse(kept.get('calsandreps-google')!) as Record<string, string>;
    expect(asked()).toEqual({ client_id: 'web-client', redirect_uri: 'https://calsandreps.vercel.app/', response_type: 'id_token', scope: 'openid email profile', prompt: 'select_account', state, nonce: createHash('sha256').update(nonce).digest('hex') });
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    expect(nonce).not.toBe(state);
  });
  it('is not taken where the browser keeps nothing: nobody could tell afterwards whose note came back', async () => {
    vi.stubGlobal('localStorage', { ...store, setItem: () => { throw new Error('blocked'); } }); // prettier-ignore
    expect(await toGoogle()).toBe(false);
    expect(went).toBe('');
  });
});

describe('the way back', () => {
  const comes = async (hash: (state: string) => string) => {
    await toGoogle();
    at(hash(asked().state));
    return fromGoogle();
  };
  it('has the note, with the plain nonce to check it by, and leaves nothing in the address', async () => {
    const back = await comes((s) => `#state=${s}&id_token=a.b.c&authuser=0&prompt=consent`);
    expect(back).toEqual({ token: 'a.b.c', nonce: expect.stringMatching(/^[0-9a-f]{32}$/) });
    expect(createHash('sha256').update(back!.nonce!).digest('hex')).toBe(asked().nonce);
    expect(address).toBe('/');
    expect(kept.size).toBe(0);
  });
  it('says why there is none', async () => {
    expect(await comes((s) => `#error=access_denied&state=${s}`)).toEqual({ error: 'access_denied' });
  });
  it('takes no note that this browser did not ask for, or asked for long ago', async () => {
    expect(await comes(() => '#state=somebody-elses&id_token=a.b.c')).toEqual({ error: 'state' });
    kept.clear();
    at('#state=x&id_token=a.b.c');
    expect(fromGoogle()).toEqual({ error: 'state' });
    kept.set('calsandreps-google', JSON.stringify({ state: 'x', nonce: 'y', at: Date.now() - 31 * 60_000 }));
    at('#state=x&id_token=a.b.c');
    expect(fromGoogle()).toEqual({ error: 'state' });
    kept.set('calsandreps-google', JSON.stringify({ state: 'x', nonce: 'y', at: Date.now() }));
    at('#state=x&id_token=a.b.c');
    expect(fromGoogle()).toEqual({ token: 'a.b.c', nonce: 'y' });
    at('#state=x&id_token=a.b.c'); // the same address again, from the history
    expect(fromGoogle()).toEqual({ error: 'state' });
  });
  it('is no ordinary visit', () => {
    for (const h of ['', '#today', '#settings?account', '#state=1']) {
      at(h);
      expect(fromGoogle(), h).toBeNull();
    }
    expect(address).toBe('');
  });
});
