# Supabase

Database for optional Google sign-in, backup and sync. Design: `docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md`.

## What is here

`migrations/20261125000000_sync.sql` creates:

| Object | Purpose |
|---|---|
| `public.sync_records` | Every synced record for every user, as JSON, keyed by `(user_id, kind, id)`. Kinds: `profile`, `entry`, `day`, `weight`, `session`, `food`, `shop`, `prep`. |
| `rev` (from `public.sync_rev_seq`) | Set by a trigger on every write. The server orders all changes; phone clocks are never used. |
| `deleted_at` | Tombstone. A deleted record keeps its key with `data = null` so other phones learn about the deletion. |
| `sync_push(ops jsonb)` | The only way to write. Saves a batch of up to 500 changes for the signed-in user, one batch at a time per user, and returns each record's final state. Repeating a batch is harmless; a deleted record stays deleted, unless the phone made it again (`fresh`, `20261222000000_sync_readd.sql`). |
| `sync_pull(after_rev, max_rows)` | The signed-in user's records changed after a revision, oldest first, including deletions. |
| `delete_my_account()` | Deletes the signed-in user; all their records go with them. |

Two choices differ from the first draft of the design (section 6), for simpler and safer sync:
- **One JSON table instead of a table per data type.** One security rule and one push and pull path to get right, and changes to the app's saved data need no database migration. Constraints still check the kind, id length (64 characters) and record size (64 kB).
- **Writes only through `sync_push`**, a `security definer` function that always uses the caller's own user id and takes a per-user lock. Clients can read their own rows directly but cannot insert or update the table.

## AI food logging (not live yet)

`migrations/20261126000000_ai.sql` adds `entitlements` (who has Pro, written only by billing), `ai_usage` (AI logs per user per day) and the service-role-only functions `ai_take(user, cap)` and `ai_refund(user)`. `functions/ai-food/` is the Edge Function that checks Pro and the daily cap, then asks the AI service. Design: `docs/superpowers/specs/2026-11-26-ai-food-logging-design.md`. Applied and deployed on 26 November 2026 (see below). The service answers as OpenAI's chat completions do. Its key and address are the Supabase secrets `ELEVENVOICE_API_KEY_FOR_GPT` and `ELEVENVOICE_BASE_URL` (with its `/v1`, without `/chat/completions`), never in the app; `AI_MODEL` names another model than `MODEL` in `sanitize.ts`. Until key and address are there the function answers "not switched on yet" and gives the use back.

The function is three files, and all three are deployed together: `index.ts` (the request, the daily cap, the look-ups), `sanitize.ts` (what is asked of the AI and how its answer is cleaned, shared with the app) and `product.ts` (which products of Open Food Facts a described food can be). A packaged product with a brand is looked for in Open Food Facts first, which is free, and only then with the AI service’s web search. Open Food Facts allows about 10 searches a minute from one address, so watch the `ai-food product` lines of the log (`429`, `503`) once many people use it.

## Security

- Row level security is on. Signed-in users can select only their own rows. Signed-out requests can do nothing.
- No service role key is needed by the app.
- `tests/db.test.ts` runs this migration in an in-process Postgres (PGlite) with stand-ins for Supabase's roles and `auth.uid()`, and checks that users cannot see or change each other's data, that signed-out requests are refused, and that deletion removes only the right user's data.

## Applying

Apply migrations in filename order, either with the Supabase CLI (`supabase db push`) or through the Supabase connector. Never edit a migration that has already been applied; add a new one.

## The live project

- Project `Cut-to-90`, ref `yqgvnqeexiytedrwjkzw`, region `ap-south-1` (Mumbai), in the free organization "Tejesh". Upgrade the organization to Pro in place before public launch (daily backups).
- 25 November 2026: `20261125000000_sync.sql` applied (recorded in Supabase as migration `sync`). A rolled-back smoke test on the live database confirmed: a signed-in user can push and pull their own records, cannot insert into the table directly, cannot see another user's records, and signed-out requests are refused.
- Security advisor: two warnings that signed-in users can run `SECURITY DEFINER` functions (`sync_push`, `delete_my_account`). Both are intended: each acts only on the caller's own `auth.uid()`, and direct writes to the table are revoked. Performance advisor: the `sync_records_user_rev` index is unused only because there is no data yet.
- 26 November 2026: `20261126000000_ai.sql` applied (recorded as migration `ai`) and Edge Function `ai-food` deployed (JWT required). A rolled-back smoke test confirmed: no Pro returns -1, uses count up to the cap then return -2, and signed-in users cannot call `ai_take`. A request without sign-in is refused with 401. The security advisor shows only the two intended warnings above.
- 22 December 2026: `20261222000000_sync_readd.sql` written and tested (`tests/db.test.ts`), **not applied yet**. It must be applied before Google sign-in is switched on (`GOOGLE_WEB_CLIENT_ID` in `src/config.ts`); it replaces `sync_push` only and changes no data.
- 23 December 2026: Edge Function `ai-food` version 27 deployed, the first with `product.ts`: a described packaged product is looked for in Open Food Facts before the web, and the numbers a person gives are used as they are. The app from before this change works with it (tried against each other). Compare the live files with the repo before deploying from an older branch.
