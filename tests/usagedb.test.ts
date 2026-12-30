import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { asUser, freshDb } from './pg';

const A = '00000000-0000-4000-8000-00000000000a';
let db: PGlite;
beforeAll(async () => {
  db = await freshDb([A]);
}, 60_000);

const india = async () => (await db.query<{ d: string }>(`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
const counts = async () => (await db.query<{ day: string; event: string; platform: string; n: number }>('select day::text, event, platform, n::int from public.usage_counts order by 2, 3')).rows;
const count = (who: string | null, platform: string, events: string[]) => asUser(db, who, () => db.query('select public.count_usage($1, $2)', [platform, events]));
const ask = async (name: string) => (await asUser(db, null, () => db.query<{ ok: boolean }>('select public.ask_food($1) as ok', [name]))).rows[0].ok;

describe('counting how the app is used', () => {
  it('adds up by India’s day, what happened and the kind of phone, signed in or not', async () => {
    await count(null, 'web', ['welcome_start', 'welcome_1', 'welcome_1']);
    await count(A, 'web', ['welcome_1']);
    await count(null, 'android', ['welcome_1']);
    const day = await india();
    expect(await counts()).toEqual([
      { day, event: 'welcome_1', platform: 'android', n: 1 },
      { day, event: 'welcome_1', platform: 'web', n: 3 },
      { day, event: 'welcome_start', platform: 'web', n: 1 },
    ]);
  });
  it('keeps out names it does not know, other kinds of phone, and all but the first 40 of one request', async () => {
    await db.exec('delete from public.usage_counts');
    await count(null, 'web', ['paneer tikka', 'a@b.example', 'ai_failed']);
    await count(null, 'ios', ['ai_failed']);
    await count(null, 'test-app', Array(100).fill('search_none'));
    expect((await counts()).map((r) => [r.event, r.platform, r.n])).toEqual([
      ['ai_failed', 'web', 1],
      ['search_none', 'test-app', 40],
    ]);
  });
  it('cannot be read or written past the function', async () => {
    for (const who of [null, A])
      for (const q of ['select * from public.usage_counts', `insert into public.usage_counts values (current_date, 'ai_failed', 'web', 5)`, 'delete from public.usage_counts', 'select * from public.food_requests', `insert into public.food_requests values ('x y', 1, current_date, current_date)`])
        await expect(asUser(db, who, () => db.query(q))).rejects.toThrow(/permission denied/);
  });
});

describe('foods somebody asks for', () => {
  it('keeps the words once, tidied, and counts who asked again', async () => {
    expect(await ask('  Paneer   Kathi Roll ')).toBe(true);
    expect(await ask('paneer kathi roll')).toBe(true);
    const rows = (await db.query<{ name: string; n: number }>('select name, n::int from public.food_requests')).rows;
    expect(rows).toEqual([{ name: 'paneer kathi roll', n: 2 }]);
  });
  it('takes no empty words and no email address, and cuts long ones', async () => {
    expect(await ask(' x ')).toBe(false);
    expect(await ask('someone@example.com')).toBe(false);
    expect(await ask('dal '.repeat(40))).toBe(true);
    const longest = (await db.query<{ l: number }>('select max(char_length(name))::int as l from public.food_requests')).rows[0].l;
    expect(longest).toBeLessThanOrEqual(60);
  });
  it('stops at 5,000 names, so nobody can fill the database, while a known one still counts', async () => {
    await db.exec(`insert into public.food_requests select 'food ' || i, 1, current_date, current_date from generate_series(1, 5000) i on conflict do nothing`);
    expect(await ask('one food more')).toBe(false);
    expect(await ask('food 7')).toBe(true);
  });
});
