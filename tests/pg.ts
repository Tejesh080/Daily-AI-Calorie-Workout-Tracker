import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// The real migration, run against an in-process Postgres with small stand-ins for what Supabase provides
// (the anon and authenticated roles, auth.users and auth.uid()), so row level security is tested for real.
// Supabase also hands every new table, function and sequence in public to those roles in full, which is why the
// migrations take back what the app does not use: without that here, a forgotten "revoke" would pass every test.
export const MIGRATION = readFileSync(new URL('../supabase/migrations/20261125000000_sync.sql', import.meta.url), 'utf8');
export const AI_MIGRATION = readFileSync(new URL('../supabase/migrations/20261126000000_ai.sql', import.meta.url), 'utf8');
export const AI_TESTER_MIGRATION = readFileSync(new URL('../supabase/migrations/20261127000000_ai_tester.sql', import.meta.url), 'utf8');
export const SYNC_READD_MIGRATION = readFileSync(new URL('../supabase/migrations/20261222000000_sync_readd.sql', import.meta.url), 'utf8');
export const SYNC_LIMIT_MIGRATION = readFileSync(new URL('../supabase/migrations/20261223000000_sync_limit.sql', import.meta.url), 'utf8');
export const APP_RIGHTS_MIGRATION = readFileSync(new URL('../supabase/migrations/20261223000100_app_rights.sql', import.meta.url), 'utf8');
export const HANDOVER_MIGRATION = readFileSync(new URL('../supabase/migrations/20261227000000_handover.sql', import.meta.url), 'utf8');
export const AI_FREE_MIGRATION = readFileSync(new URL('../supabase/migrations/20261227000100_ai_free.sql', import.meta.url), 'utf8');
export const AI_FREE_QUEUE_MIGRATION = readFileSync(new URL('../supabase/migrations/20261227000200_ai_free_queue.sql', import.meta.url), 'utf8');
export const SYNC_ROOM_LIVE_MIGRATION = readFileSync(new URL('../supabase/migrations/20261227000300_sync_room_live.sql', import.meta.url), 'utf8');
export const USAGE_MIGRATION = readFileSync(new URL('../supabase/migrations/20261230000000_usage.sql', import.meta.url), 'utf8');
export const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

/** A fresh database with every migration applied and the given users signed up. */
export async function freshDb(users: string[]): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  await db.exec(MIGRATION);
  await db.exec(AI_MIGRATION);
  await db.exec(AI_TESTER_MIGRATION);
  await db.exec(SYNC_READD_MIGRATION);
  await db.exec(SYNC_LIMIT_MIGRATION);
  await db.exec(APP_RIGHTS_MIGRATION);
  await db.exec(HANDOVER_MIGRATION);
  await db.exec(AI_FREE_MIGRATION);
  await db.exec(AI_FREE_QUEUE_MIGRATION);
  await db.exec(SYNC_ROOM_LIVE_MIGRATION);
  await db.exec(USAGE_MIGRATION);
  if (users.length) await db.exec(`insert into auth.users (id) values ${users.map((u) => `('${u}')`).join(', ')}`);
  return db;
}

/** Run fn as a signed-in user (or signed out when uid is null), the way Supabase sets up each request. */
export async function asUser<T>(db: PGlite, uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}
