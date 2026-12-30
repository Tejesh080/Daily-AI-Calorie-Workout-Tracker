import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { AI_MIGRATION, AI_TESTER_MIGRATION, MIGRATION, SUPABASE_STUBS, SYNC_LIMIT_MIGRATION, SYNC_READD_MIGRATION, asUser, freshDb } from './pg';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

interface PushRow { kind: string; id: string; rev: number; deleted: boolean }
interface PullRow { kind: string; id: string; data: unknown; rev: number; deleted: boolean }

let db: PGlite;

beforeEach(async () => {
  db = await freshDb([A, B]);
});

const as = <T>(uid: string | null, fn: () => Promise<T>) => asUser(db, uid, fn);
const push = async (ops: object[]) =>
  (await db.query<PushRow>('select kind, id, rev::float8 as rev, deleted from public.sync_push($1::jsonb)', [JSON.stringify(ops)])).rows;
const pull = async (after = 0, limit = 500) =>
  (await db.query<PullRow>('select kind, id, data, rev::float8 as rev, deleted from public.sync_pull($1, $2)', [after, limit])).rows;
const entry = (id: string, kcal: number) => ({ kind: 'entry', id, data: { day: '2026-11-25', name: 'Dal', v: [kcal] } });

describe('sync database', () => {
  it('saves pushed records and returns increasing revisions', async () => {
    const res = await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    expect(res.map((r) => r.id)).toEqual(['e1', 'e2']);
    expect(res[1].rev).toBeGreaterThan(res[0].rev);
    expect(res.every((r) => !r.deleted)).toBe(true);
  });

  it('pulls only records newer than the cursor, oldest first, up to the limit', async () => {
    const [first] = await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([entry('e2', 200), entry('e3', 300)]));
    const newer = await as(A, () => pull(first.rev));
    expect(newer.map((r) => r.id)).toEqual(['e2', 'e3']);
    expect(newer[0].data).toEqual(entry('e2', 200).data);
    const limited = await as(A, () => pull(0, 2));
    expect(limited.map((r) => r.id)).toEqual(['e1', 'e2']);
  });

  it("never lets a user see or change another user's records", async () => {
    await as(A, () => push([entry('e1', 100)]));
    expect(await as(B, () => pull())).toEqual([]);
    expect((await as(B, () => db.query('select * from public.sync_records'))).rows).toEqual([]);
    await as(B, () => push([entry('e1', 999)]));
    const mine = await as(A, () => pull());
    expect(mine).toHaveLength(1);
    expect(mine[0].data).toEqual(entry('e1', 100).data);
  });

  it('lets signed-out requests neither read nor write', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await expect(as(null, () => push([entry('e9', 1)]))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => pull())).rejects.toThrow(/permission denied/);
    await expect(as(null, () => db.query('select * from public.sync_records'))).rejects.toThrow(/permission denied/);
  });

  it('allows writes only through sync_push, not directly to the table', async () => {
    await expect(
      as(A, () => db.query(`insert into public.sync_records (user_id, kind, id, data) values ('${A}', 'entry', 'x', '{}')`)),
    ).rejects.toThrow(/permission denied/);
    await as(A, () => push([entry('e1', 100)]));
    await expect(as(A, () => db.query(`update public.sync_records set data = '{}'`))).rejects.toThrow(/permission denied/);
  });

  it('keeps one record when the same change is pushed twice', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([entry('e1', 100)]));
    const rows = await as(A, () => pull());
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toEqual(entry('e1', 100).data);
  });

  it('keeps a deleted record deleted when an older edit arrives later', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await as(A, () => push([{ kind: 'entry', id: 'e1', deleted: true }]));
    const [late] = await as(A, () => push([entry('e1', 150)]));
    expect(late.deleted).toBe(true);
    const [row] = await as(A, () => pull());
    expect(row.deleted).toBe(true);
    expect(row.data).toBeNull();
  });

  it('lets something made again on purpose come back after it was deleted, with a new revision', async () => {
    const weight = (kg: number, fresh?: true) => ({ kind: 'weight', id: '2026-12-21', data: { kg }, ...(fresh ? { fresh } : {}) });
    await as(A, () => push([weight(85, true)]));
    const [gone] = await as(A, () => push([{ kind: 'weight', id: '2026-12-21', deleted: true, fresh: true }]));
    expect(gone.deleted).toBe(true); // the mark never turns a deletion into anything else
    const [back] = await as(A, () => push([weight(84.6, true)]));
    expect(back.deleted).toBe(false);
    expect(back.rev).toBeGreaterThan(gone.rev);
    const rows = await as(A, () => pull());
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toEqual({ kg: 84.6 });
  });

  it('still lets signed-in users only, and nobody else, call the replaced sync_push', async () => {
    await expect(as(null, () => push([entry('e9', 1)]))).rejects.toThrow(/permission denied/);
  });

  it('rejects batches over 500 changes, unknown kinds and oversized records', async () => {
    const many = Array.from({ length: 501 }, (_, i) => entry(`e${i}`, i));
    await expect(as(A, () => push(many))).rejects.toThrow(/at most 500/);
    await expect(as(A, () => push([{ kind: 'nonsense', id: 'x', data: {} }]))).rejects.toThrow(/sync_records_kind/);
    await expect(as(A, () => push([{ kind: 'entry', id: 'big', data: { s: 'x'.repeat(70000) } }]))).rejects.toThrow(/sync_records_size/);
    expect(await as(A, () => pull())).toEqual([]);
  });

  it("deletes the account and all of that user's records, and nobody else's", async () => {
    await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    await as(B, () => push([entry('e1', 300)]));
    await as(A, () => db.query('select public.delete_my_account()'));
    const counts = (await db.query<{ user_id: string; n: number }>('select user_id, count(*)::int as n from public.sync_records group by user_id')).rows;
    expect(counts).toEqual([{ user_id: B, n: 1 }]);
    expect((await db.query(`select 1 from auth.users where id = '${A}'`)).rows).toHaveLength(0);
  });
});

// The account can be deleted on the website or on another phone while this phone is still signed in: its session is
// good for up to an hour more. The phone knows what happened by these words (GONE in src/sync/account.ts).
describe('an account that was deleted', () => {
  it('takes nothing more from a phone that is still signed in', async () => {
    await as(A, () => push([entry('e1', 100)]));
    await as(A, () => db.query('select public.delete_my_account()'));
    await expect(as(A, () => push([entry('e2', 200)]))).rejects.toThrow(/sync_records_user_id_fkey/);
    expect(await as(A, () => pull())).toEqual([]);
    expect((await db.query<{ n: number }>('select count(*)::int as n from public.sync_records')).rows[0].n).toBe(0);
  });
});

// An account has room for many years of logging every day, and no more (23 December 2026).
describe('room for one account', () => {
  /** A smaller room than the real one, so that a test fills it with a few records. */
  const room = (records: number, bytes: number) =>
    db.exec(`create or replace function public.sync_room() returns table (max_records integer, max_bytes bigint)
      language sql stable set search_path = '' as $$ select ${records}, ${bytes}::bigint $$`);
  const text = (id: string, letters: number) => ({ kind: 'entry', id, data: { s: 'x'.repeat(letters) } });
  const ids = async (uid = A) => (await as(uid, () => pull())).filter((r) => !r.deleted).map((r) => r.id);

  it('is 50,000 records and 25 MB', async () => {
    expect((await db.query('select max_records, max_bytes::float8 as max_bytes from public.sync_room()')).rows).toEqual([{ max_records: 50_000, max_bytes: 25 * 1024 * 1024 }]);
  });

  it('refuses a batch that takes the account past its records, and keeps nothing of it', async () => {
    await room(3, 1e9);
    await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    await expect(as(A, () => push([entry('e3', 300), entry('e4', 400)]))).rejects.toThrow(/account full/);
    expect(await ids()).toEqual(['e1', 'e2']);
    await as(A, () => push([entry('e3', 300)])); // there is room for one more
    expect(await ids()).toEqual(['e1', 'e2', 'e3']);
  });

  // 3,000 times the same letter is 50 bytes on the disk, because the database packs it, and 3,000 bytes on the way to a
  // phone. The room is counted at full length.
  it('refuses a batch that takes the account past its bytes, however well the record packs', async () => {
    await room(1000, 2000);
    await as(A, () => push([text('small', 500)]));
    await expect(as(A, () => push([text('large', 3000)]))).rejects.toThrow(/account full/);
    expect(await ids()).toEqual(['small']);
  });

  it('writes down what each record weighs, and nothing for a deleted one', async () => {
    await as(A, () => push([text('a', 400), text('b', 3000)]));
    await as(A, () => push([{ kind: 'entry', id: 'a', deleted: true }]));
    const sizes = (await db.query<{ id: string; size: number }>('select id, size from public.sync_records order by id')).rows;
    expect(sizes[0]).toEqual({ id: 'a', size: 0 });
    expect(sizes[1].size).toBeGreaterThan(3000);
    expect(sizes[1].size).toBeLessThan(3100);
  });

  it('gives records from before the limit their size, and leaves their revision alone', async () => {
    const old = new PGlite();
    await old.exec(SUPABASE_STUBS);
    for (const sql of [MIGRATION, AI_MIGRATION, AI_TESTER_MIGRATION, SYNC_READD_MIGRATION]) await old.exec(sql);
    await old.exec(`insert into auth.users (id) values ('${A}')`);
    await asUser(old, A, () => old.query('select * from public.sync_push($1::jsonb)', [JSON.stringify([text('a', 400), text('b', 3000), { kind: 'entry', id: 'gone', deleted: true }])]));
    const before = (await old.query('select id, rev::float8 as rev, updated_at from public.sync_records order by id')).rows;
    await old.exec(SYNC_LIMIT_MIGRATION);
    expect((await old.query('select id, rev::float8 as rev, updated_at from public.sync_records order by id')).rows).toEqual(before);
    const sizes = (await old.query<{ id: string; size: number }>('select id, size from public.sync_records order by id')).rows;
    expect(sizes.map((r) => r.id)).toEqual(['a', 'b', 'gone']);
    expect(sizes[0].size).toBeGreaterThan(400);
    expect(sizes[1].size).toBeGreaterThan(3000);
    expect(sizes[2].size).toBe(0);
    // and a change after it gets a revision as before
    const [again] = (await asUser(old, A, () => old.query<{ rev: number }>('select rev::float8 as rev from public.sync_push($1::jsonb)', [JSON.stringify([text('a', 401)])]))).rows;
    expect(again.rev).toBeGreaterThan(Math.max(...before.map((r) => (r as { rev: number }).rev)));
  });

  it('still takes what makes a full account no larger: a deletion, a change of the same size, a smaller one', async () => {
    await as(A, () => push([text('a', 400), text('b', 400), text('c', 400)]));
    await room(2, 1000); // over both: the room was made smaller, or the account is older than the limit
    await expect(as(A, () => push([text('d', 10)]))).rejects.toThrow(/account full/);
    await expect(as(A, () => push([text('a', 401)]))).rejects.toThrow(/account full/);
    await as(A, () => push([text('a', 400)]));
    await as(A, () => push([text('b', 100)]));
    await as(A, () => push([{ kind: 'entry', id: 'c', deleted: true }]));
    expect(await ids()).toEqual(['a', 'b']);
    // Under the bytes again, so something may grow. A new record may not: two stand there.
    await as(A, () => push([text('b', 300)]));
    await expect(as(A, () => push([text('d', 10)]))).rejects.toThrow(/account full/);
  });

  // 27 December 2026: a deleted record was counted for good, so a full account stayed full however much was deleted.
  it('gives the place of a deleted record to a new one, and still has an end', async () => {
    await room(2, 1e9);
    await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    for (let i = 1; i <= 6; i++) {
      await as(A, () => push([{ kind: 'entry', id: `e${i}`, deleted: true }]));
      await as(A, () => push([entry(`e${i + 2}`, 300)]));
    }
    expect(await ids()).toEqual(['e7', 'e8']);
    // Eight rows are four times the room: making and deleting for ever does not go on.
    await as(A, () => push([{ kind: 'entry', id: 'e7', deleted: true }]));
    await expect(as(A, () => push([entry('e9', 300)]))).rejects.toThrow(/account full/);
  });

  it('takes a batch that deletes more than it adds, whatever the order', async () => {
    await as(A, () => push([text('a', 400), text('b', 400)]));
    await room(1000, 900);
    await as(A, () => push([text('c', 300), { kind: 'entry', id: 'a', deleted: true }]));
    expect(await ids()).toEqual(['b', 'c']);
  });

  it('leaves everyone else their own room', async () => {
    await room(2, 1e9);
    await as(A, () => push([entry('e1', 100), entry('e2', 200)]));
    await expect(as(A, () => push([entry('e3', 300)]))).rejects.toThrow(/account full/);
    await as(B, () => push([entry('e1', 100), entry('e2', 200)]));
    expect(await ids(B)).toEqual(['e1', 'e2']);
  });

  it('cannot be read or changed from the app', async () => {
    await expect(as(A, () => db.query('select * from public.sync_room()'))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => db.query('select * from public.sync_room()'))).rejects.toThrow(/permission denied/);
  });
});

// Supabase gives every new table and function in public to the app's roles in full. What the app does not use is taken
// back, so that a mistake elsewhere (a policy, a new function) has less to work with.
describe('what the app may do in the database', () => {
  const held = async (sql: string) => (await db.query<{ who: string; what: string }>(sql)).rows.map((r) => `${r.who}: ${r.what}`).sort();

  it('is reading its own rows in three tables, and nothing else on any table', async () => {
    expect(
      await held(`select grantee as who, table_name || ' ' || privilege_type as what from information_schema.role_table_grants
        where table_schema = 'public' and grantee in ('anon', 'authenticated')`),
    ).toEqual(['authenticated: ai_usage SELECT', 'authenticated: entitlements SELECT', 'authenticated: sync_records SELECT']);
  });

  it('is calling four functions when signed in, and the two that count and take food names for everyone', async () => {
    expect(
      await held(`select grantee as who, routine_name as what from information_schema.role_routine_grants
        where routine_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')`),
    ).toEqual(['anon: ask_food', 'anon: count_usage', 'authenticated: ask_food', 'authenticated: count_usage', 'authenticated: delete_my_account', 'authenticated: handover_make', 'authenticated: sync_pull', 'authenticated: sync_push']);
  });

  it('is nothing on the counter that numbers the changes', async () => {
    expect(
      await held(`select grantee as who, object_name || ' ' || privilege_type as what from information_schema.role_usage_grants
        where object_schema = 'public' and grantee in ('anon', 'authenticated')`),
    ).toEqual([]);
  });
});
