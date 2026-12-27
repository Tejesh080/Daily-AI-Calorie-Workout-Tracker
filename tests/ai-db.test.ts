import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { asUser, freshDb } from './pg';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
let db: PGlite;

beforeEach(async () => {
  db = await freshDb([A, B]);
});

/** Runs as the Edge Function does: the service role. */
async function asServer<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('set role service_role');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}
const take = async (uid: string, cap = 3) => (await db.query<{ n: number }>('select public.ai_take($1, $2) as n', [uid, cap])).rows[0].n;
const pro = (uid: string, until = "now() + interval '30 days'") => db.exec(`insert into public.entitlements (user_id, pro_until) values ('${uid}', ${until})`);

describe('AI allowance', () => {
  it('refuses users without Pro, or whose Pro has ended', async () => {
    expect(await asServer(() => take(A))).toBe(-1);
    await pro(B, "now() - interval '1 day'");
    expect(await asServer(() => take(B))).toBe(-1);
  });

  it('counts uses up to the daily cap, then refuses', async () => {
    await pro(A);
    expect(await asServer(() => take(A, 3))).toBe(1);
    expect(await asServer(() => take(A, 3))).toBe(2);
    expect(await asServer(() => take(A, 3))).toBe(3);
    expect(await asServer(() => take(A, 3))).toBe(-2);
  });

  it('gives a use back after a provider failure, never below zero', async () => {
    await pro(A);
    await asServer(() => take(A, 1));
    expect(await asServer(() => take(A, 1))).toBe(-2);
    await asServer(() => db.query('select public.ai_refund($1)', [A]));
    expect(await asServer(() => take(A, 1))).toBe(1);
    await asServer(() => db.query('select public.ai_refund($1)', [A]));
    await asServer(() => db.query('select public.ai_refund($1)', [A]));
    const { rows } = await db.query<{ n: number }>('select n from public.ai_usage where user_id = $1', [A]);
    expect(rows[0].n).toBe(0);
  });

  it('keeps each user to their own count', async () => {
    await pro(A);
    await pro(B);
    await asServer(() => take(A, 2));
    await asServer(() => take(A, 2));
    expect(await asServer(() => take(B, 2))).toBe(1);
  });

  it('does not let the app grant itself Pro or uses', async () => {
    await expect(asUser(db, A, () => db.exec(`insert into public.entitlements (user_id, pro_until) values ('${A}', now() + interval '1 year')`))).rejects.toThrow();
    await expect(asUser(db, A, () => db.query('select public.ai_take($1, 100)', [A]))).rejects.toThrow();
    await expect(asUser(db, A, () => db.query('select public.ai_refund($1)', [A]))).rejects.toThrow();
    await expect(asUser(db, null, () => db.query('select * from public.ai_usage'))).rejects.toThrow();
  });

  it('lets a signed-in user read only their own Pro status and usage', async () => {
    await pro(A);
    await pro(B);
    await asServer(() => take(A));
    await asServer(() => take(B));
    const ents = await asUser(db, A, () => db.query<{ user_id: string }>('select user_id from public.entitlements'));
    expect(ents.rows.map((r) => r.user_id)).toEqual([A]);
    const use = await asUser(db, A, () => db.query<{ user_id: string }>('select user_id from public.ai_usage'));
    expect(use.rows.map((r) => r.user_id)).toEqual([A]);
  });
});

describe('AI allowance for testers (no sign-in yet)', () => {
  const takeT = async (cap = 3) => (await db.query<{ n: number }>('select public.ai_take_tester($1) as n', [cap])).rows[0].n;

  it('counts every tester use together up to the daily cap, then refuses', async () => {
    expect(await asServer(() => takeT(3))).toBe(1);
    expect(await asServer(() => takeT(3))).toBe(2);
    expect(await asServer(() => takeT(3))).toBe(3);
    expect(await asServer(() => takeT(3))).toBe(-2);
  });

  it('gives a use back after a provider failure, never below zero', async () => {
    await asServer(() => takeT(3));
    await asServer(() => db.exec('select public.ai_refund_tester()'));
    await asServer(() => db.exec('select public.ai_refund_tester()'));
    expect(await asServer(() => takeT(3))).toBe(1);
  });

  it('cannot be called or read from the app, signed in or not', async () => {
    await expect(asUser(db, A, () => db.query('select public.ai_take_tester(3)'))).rejects.toThrow();
    await expect(asUser(db, null, () => db.query('select public.ai_take_tester(3)'))).rejects.toThrow();
    await expect(asUser(db, A, () => db.query('select * from public.ai_tester_usage'))).rejects.toThrow();
  });
});

// The owner, 26 December 2026: "why the hell do we need AI testers code logging ... even after signing up".
describe('AI allowance for everyone signed in', () => {
  const free = async (u: string, cap = 3, all = 100) => (await db.query<{ n: number }>('select public.ai_take_free($1, $2, $3) as n', [u, cap, all])).rows[0].n;
  it('gives each person their own few a day, without Pro', async () => {
    expect([await asServer(() => free(A)), await asServer(() => free(A)), await asServer(() => free(A)), await asServer(() => free(A))]).toEqual([1, 2, 3, -2]);
    expect(await asServer(() => free(B))).toBe(1);
  });
  it('stops for everyone at the limit for all, so that no day costs more than it', async () => {
    expect(await asServer(() => free(A, 10, 3))).toBe(1);
    expect(await asServer(() => free(B, 10, 3))).toBe(1);
    expect(await asServer(() => free(A, 10, 3))).toBe(2);
    expect(await asServer(() => free(A, 10, 3))).toBe(-3);
    expect(await asServer(() => free(B, 10, 3))).toBe(-3);
    await asServer(() => db.query('select public.ai_refund($1)', [A])); // the AI could not be reached: that one counts for nobody
    expect(await asServer(() => free(B, 10, 3))).toBe(2);
  });
  it('is counted one after another: two at the same moment both saw the last one free', async () => {
    // One connection cannot race itself. Forty at once against a real Postgres: a limit of 50 let 67 to 84 through, and now 50.
    await asServer(async () => {
      await db.exec('begin');
      await free(A);
      expect((await db.query<{ n: number }>("select count(*)::int as n from pg_locks where locktype = 'advisory' and granted")).rows[0].n).toBe(1);
      await db.exec('commit');
      expect((await db.query<{ n: number }>("select count(*)::int as n from pg_locks where locktype = 'advisory'")).rows[0].n).toBe(0);
    });
  });
  it('is off with a limit of 0, or one that is not a number', async () => {
    for (const [cap, all] of [[0, 100], [3, 0], [null, 100], [3, null]] as [number, number][]) expect(await asServer(() => free(A, cap, all))).toBe(-3);
  });
  it('cannot be taken from the app itself', async () => {
    await expect(asUser(db, A, () => db.query('select public.ai_take_free($1, 100, 100)', [A]))).rejects.toThrow(/permission denied/);
    await expect(asUser(db, null, () => db.query('select public.ai_take_free($1, 100, 100)', [A]))).rejects.toThrow(/permission denied/);
  });
});
