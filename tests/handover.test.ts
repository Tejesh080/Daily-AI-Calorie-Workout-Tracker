import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import type { PGlite } from '@electric-sql/pglite';
import ts from 'typescript';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { asUser, freshDb } from './pg';

// From Safari to the Home Screen of an iPhone. The friend who tried the app on 26 December 2026 signed in, in Safari, filled in
// everything, put the app on the Home Screen, and had to sign in and fill in everything again.
const iphone = (standalone: boolean) => vi.stubGlobal('navigator', { standalone, maxTouchPoints: 5, userAgent: 'iPhone Version/27.2' });
let jar = '';
vi.stubGlobal('document', { get cookie() { return jar; }, set cookie(v: string) { jar = v; } }); // prettier-ignore
const { codeHere, dropCode, leaveCode, leavesCode } = await import('../src/sync/handover');
const CODE = 'ab12'.repeat(16);

describe('the cookie', () => {
  beforeEach(() => (jar = ''));
  it('is left in Safari only, for our own website, for a day', () => {
    iphone(false);
    expect(leavesCode()).toBe(true);
    leaveCode(CODE);
    expect(jar).toBe(`handover=${CODE}; Max-Age=86400; Path=/; Secure; SameSite=Strict`);
    iphone(true);
    expect(leavesCode()).toBe(false);
    vi.stubGlobal('navigator', { maxTouchPoints: 5, userAgent: 'Android' });
    expect(leavesCode()).toBe(false);
  });
  it('holds nothing but a code', () => {
    leaveCode('x; Domain=evil.example');
    expect(jar).toBe('');
  });
  it('is read by the app on the Home Screen only, and goes once it is used', () => {
    jar = `other=1; handover=${CODE}`;
    iphone(false);
    expect(codeHere()).toBe('');
    iphone(true);
    expect(codeHere()).toBe(CODE);
    dropCode();
    expect(jar).toMatch(/^handover=; Max-Age=0;/);
    jar = 'handover=short';
    expect(codeHere()).toBe('');
  });
});

const A = '00000000-0000-4000-8000-00000000000a',
  B = '00000000-0000-4000-8000-00000000000b';
describe('the codes in the database', () => {
  let db: PGlite;
  const make = async (who: string | null) => asUser(db, who, async () => (await db.query<{ c: string }>('select public.handover_make() as c')).rows[0].c);
  const take = async (code: string) => {
    await db.exec('set role service_role');
    try {
      return (await db.query<{ e: string | null }>('select public.handover_take($1) as e', [code])).rows[0].e;
    } finally {
      await db.exec('reset role');
    }
  };
  beforeAll(async () => {
    db = await freshDb([A, B]);
    await db.exec(`update auth.users set email = 'a@example.com' where id = '${A}'; update auth.users set email = 'b@example.com' where id = '${B}'`);
  });
  it('are good for one use by whoever holds them, and say whose they are', async () => {
    const a = await make(A),
      b = await make(B);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await take(b)).toBe('b@example.com');
    expect(await take(a)).toBe('a@example.com');
    expect(await take(a)).toBeNull();
    expect(await take('0'.repeat(64))).toBeNull();
  });
  it('are not kept as they are, and nobody can read, make up or trade them but the server', async () => {
    const a = await make(A);
    expect(JSON.stringify((await db.query('select * from public.handovers')).rows)).not.toContain(a);
    for (const who of [A, null]) {
      await expect(asUser(db, who, () => db.query('select * from public.handovers'))).rejects.toThrow(/permission denied/);
      await expect(asUser(db, who, () => db.query('select public.handover_take($1)', [a]))).rejects.toThrow(/permission denied/);
    }
    await expect(make(null)).rejects.toThrow(/permission denied/);
  });
  it('end after a day, are five at most, and go with the account', async () => {
    const old = await make(A);
    await db.exec("update public.handovers set expires_at = now() - interval '1 second'");
    expect(await take(old)).toBeNull();
    for (let i = 0; i < 8; i++) await make(A);
    const n = async () => (await db.query<{ n: number }>('select count(*)::int as n from public.handovers')).rows[0].n;
    expect(await n()).toBe(5);
    await db.exec(`delete from auth.users where id = '${A}'`);
    expect(await n()).toBe(0);
  });
});

describe('the function that trades one', () => {
  const js = ts.transpileModule(readFileSync('supabase/functions/handover/index.ts', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  let handler!: (r: Request) => Promise<Response>, asked: { path: string; auth: string | null; body: unknown }[], email: string | null, down: boolean;
  const logs: string[] = [];
  const args = {
    Deno: { env: { get: (k: string) => ({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'service' })[k] }, serve: (h: typeof handler) => (handler = h) },
    fetch: async (url: string, init: RequestInit) => {
      asked.push({ path: url.replace('http://db', ''), auth: new Headers(init.headers).get('Authorization'), body: JSON.parse(String(init.body)) });
      if (down) return new Response('{}', { status: 500 });
      return new Response(JSON.stringify(url.includes('handover_take') ? email : { hashed_token: 'one-sign-in', email }));
    },
    console: { error: (...x: unknown[]) => logs.push(x.join(' ')) }, Response, Request, Headers, // prettier-ignore
  };
  compileFunction(js, Object.keys(args))(...Object.values(args));
  const ask = async (body: unknown, method = 'POST') => {
    const r = await handler(new Request('http://f/handover', { method, ...(method === 'POST' && { body: JSON.stringify(body) }) }));
    return [r.status, r.status === 204 ? null : await r.json()];
  };
  beforeEach(() => {
    asked = [];
    logs.length = 0;
    email = 'a@example.com';
    down = false;
  });
  it('gives what is good for one sign-in as that person, and never says who it is', async () => {
    expect(await ask({ code: CODE })).toEqual([200, { token: 'one-sign-in' }]);
    expect(asked).toEqual([
      { path: '/rest/v1/rpc/handover_take', auth: 'Bearer service', body: { p_code: CODE } },
      { path: '/auth/v1/admin/generate_link', auth: 'Bearer service', body: { type: 'magiclink', email: 'a@example.com' } },
    ]);
  });
  it('gives nothing for a code that is unknown or no code, nor when the server is down, and writes neither into the log', async () => {
    email = null;
    expect(await ask({ code: CODE })).toEqual([404, { error: 'code' }]);
    expect(asked).toHaveLength(1);
    for (const x of ['', 'x', CODE + '0', 5, null, { a: 1 }]) expect((await ask({ code: x }))[0]).toBe(400);
    expect((await ask(null, 'GET'))[0]).toBe(405);
    expect(asked).toHaveLength(1);
    email = 'a@example.com';
    down = true;
    expect(await ask({ code: CODE })).toEqual([500, { error: 'server' }]);
    expect(logs.join()).not.toMatch(new RegExp(`${CODE}|example`));
  });
});
