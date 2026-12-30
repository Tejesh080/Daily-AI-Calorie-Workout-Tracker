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
| `sync_room()` and `size` | Room for one account: 50,000 records and 25 MB (`20261223000000_sync_limit.sql`). `size` is what a record weighs at full length, written by the trigger. `sync_push` refuses a batch as a whole, with `account full`, when it leaves the account over its room and larger than it was, so a full account still takes deletions and changes that add nothing. The app then says the account is full, keeps everything on the phone and still downloads (`ACCOUNT_FULL` in `src/sync/engine.ts`). A person who logs every meal and workout fills about 2 MB and 4,000 records a year. To give more room, replace `sync_room()` in a new migration. |
| `sync_pull(after_rev, max_rows)` | The signed-in user's records changed after a revision, oldest first, including deletions. |
| `delete_my_account()` | Deletes the signed-in user; all their records go with them. |
| `public.usage_counts`, `count_usage(platform, events)` | How often each thing happened: one number for each India day, thing and kind of app, with nothing about who (`src/tally.ts`, `20261230000000_usage.sql`). |
| `public.food_requests`, `ask_food(name)` | Words a food search did not find, sent when somebody taps for it, with how many times. At most 5,000 names. |

To read the two in the Supabase dashboard (SQL editor):

```sql
select day, event, platform, n from public.usage_counts order by day desc, event, platform;
select name, n, first_day, last_day from public.food_requests order by n desc, last_day desc;
```

Two choices differ from the first draft of the design (section 6), for simpler and safer sync:
- **One JSON table instead of a table per data type.** One security rule and one push and pull path to get right, and changes to the app's saved data need no database migration. Constraints still check the kind, id length (64 characters) and record size (64 kB).
- **Writes only through `sync_push`**, a `security definer` function that always uses the caller's own user id and takes a per-user lock. Clients can read their own rows directly but cannot insert or update the table.

## AI food logging (live since 27 December 2026)

`migrations/20261126000000_ai.sql` adds `entitlements` (who has Pro, written only by billing), `ai_usage` (AI logs per user per day) and the service-role-only functions `ai_take(user, cap)` and `ai_refund(user)`. `functions/ai-food/` is the Edge Function that checks Pro and the daily cap, then asks the AI service. Design: `docs/superpowers/specs/2026-11-26-ai-food-logging-design.md`. Applied and deployed on 26 November 2026 (see below). The service answers as OpenAI's chat completions do. Its key and address are the Supabase secrets `ELEVENVOICE_API_KEY_FOR_GPT` and `ELEVENVOICE_BASE_URL` (with its `/v1`, without `/chat/completions`), never in the app; `AI_MODEL` names another model than `MODEL` in `sanitize.ts`. Until key and address are there the function answers "not switched on yet" and gives the use back.

The function is four files, and all four are deployed together: `index.ts` (the request, the daily cap, the look-ups), `sanitize.ts` (what is asked of the AI about a meal and how its answer is cleaned, shared with the app), `product.ts` (which products of Open Food Facts a described food can be) and, since 29 December 2026, `workout.ts` (the same for a workout told in one's own words, `docs/superpowers/specs/2026-12-28-tell-your-workout-design.md`). A packaged product with a brand is looked for in Open Food Facts first, which is free, and only then with the AI service’s web search. Open Food Facts allows about 10 searches a minute from one address, so watch the `ai-food product` lines of the log (`429`, `503`) once many people use it.

## Security

- Row level security is on. Signed-in users can select only their own rows. Signed-out requests can do two things: add to the counts (`count_usage`) and name a food (`ask_food`). The app can read neither table.
- No service role key is needed by the app.
- `tests/db.test.ts` runs this migration in an in-process Postgres (PGlite) with stand-ins for Supabase's roles and `auth.uid()`, and checks that users cannot see or change each other's data, that signed-out requests are refused, and that deletion removes only the right user's data.
- Supabase gives every new table, function and sequence in `public` to the roles `anon` and `authenticated` in full, and the test database does the same (`SUPABASE_STUBS` in `tests/pg.ts`). So a migration takes back what the app does not use, and `tests/db.test.ts` lists everything the two roles hold: reading their own rows in `sync_records`, `entitlements` and `ai_usage`, and calling `sync_push`, `sync_pull` and `delete_my_account` when signed in. A new table or function has to be added to that list on purpose.

## Applying

Apply migrations in filename order, either with the Supabase CLI (`supabase db push`) or through the Supabase connector. Never edit a migration that has already been applied; add a new one.

## The live project

- Project `Cals and Reps`, ref `yqgvnqeexiytedrwjkzw`, region `ap-south-1` (Mumbai), in the free organization "Tejesh". Upgrade the organization to Pro in place before public launch (daily backups).
- 25 November 2026: `20261125000000_sync.sql` applied (recorded in Supabase as migration `sync`). A rolled-back smoke test on the live database confirmed: a signed-in user can push and pull their own records, cannot insert into the table directly, cannot see another user's records, and signed-out requests are refused.
- Security advisor: two warnings that signed-in users can run `SECURITY DEFINER` functions (`sync_push`, `delete_my_account`). Both are intended: each acts only on the caller's own `auth.uid()`, and direct writes to the table are revoked. Performance advisor: the `sync_records_user_rev` index is unused only because there is no data yet.
- 26 November 2026: `20261126000000_ai.sql` applied (recorded as migration `ai`) and Edge Function `ai-food` deployed (JWT required). A rolled-back smoke test confirmed: no Pro returns -1, uses count up to the cap then return -2, and signed-in users cannot call `ai_take`. A request without sign-in is refused with 401. The security advisor shows only the two intended warnings above.
- 22 December 2026: `20261222000000_sync_readd.sql` written and tested (`tests/db.test.ts`), **not applied yet**. It must be applied before Google sign-in is switched on (`GOOGLE_WEB_CLIENT_ID` in `src/config.ts`); it replaces `sync_push` only and changes no data.
- 23 December 2026: `20261223000000_sync_limit.sql` (room for one account) and `20261223000100_app_rights.sql` (the two AI tables keep only reading for signed-in users) written and tested, **not applied yet**. Apply all three in filename order, with the owner's yes, before Google sign-in is switched on. The limit adds the column `size` and fills it for existing records without giving them a new revision; that update holds the table while it runs, which is nothing on an empty table and is the reason to apply it before there is data. The accounts that hold the most: `select user_id, count(*) as records, pg_size_pretty(sum(size)) as room from public.sync_records group by user_id order by sum(size) desc limit 20;`
- 23 December 2026: Edge Function `ai-food` version 27 deployed, the first with `product.ts`: a described packaged product is looked for in Open Food Facts before the web, and the numbers a person gives are used as they are. The app from before this change works with it (tried against each other). Compare the live files with the repo before deploying from an older branch.
- 26 December 2026: Google is switched on as the only way to sign in (web client of the Google project, made by the owner), sign-up by email is off. Site URL `https://calsandreps.vercel.app/`; besides it only `https://calsandreps.vercel.app/delete-account.html` is allowed as a redirect.
- 25 December 2026: the three waiting migrations (`sync_readd`, `sync_limit`, `app_rights`) applied with the owner's yes. The database held no accounts and no records. A rolled-back smoke test confirmed: a late edit leaves a deleted record deleted and a fresh one replaces it, sizes are written, a full account is refused, one account sees nothing of another, signed-in users cannot write or empty the AI tables, and signed-out requests can neither read nor push.
- 27 December 2026: `20261227000100_ai_free.sql` applied (recorded as migration `ai_free`), Edge Function `ai-food` version 31 and the new one `handover` (version 1) deployed, each the same as the repo to the letter. A rolled-back smoke test confirmed: without Pro the free ones count up to the person’s limit (-2 after it) and to that of all of them (-3); strangers may not call it. `20261227000000_handover.sql` followed the same day (recorded as `handover`, after `ai_free`; neither needs the other): Supabase asks the owner to confirm a change that holds a `delete`, and waits about four minutes for it. A rolled-back smoke test confirmed: five codes at most for a person, each good once and for them only; strangers may neither make, trade nor read any.
- 27 December 2026: `20261227000200_ai_free_queue.sql` applied (recorded as migration `ai_free_queue`) with the owner's yes. It replaces `ai_take_free` only: the free uses of a day are counted one after another. Forty requests at once against a limit of 50, on a real Postgres here: 67 to 84 let through before, 50 after. A rolled-back smoke test on the live database gave the same answers as before for each case, and neither the app nor strangers may call it.
- 27 December 2026: `20261227000300_sync_room_live.sql` applied (recorded as migration `sync_room_live`) with the owner's yes. A rolled-back smoke test on the live database confirmed: a full account refuses a new record, takes it once one was deleted, and refuses again at four times the rows; strangers may not call it. It replaces `sync_push` only and changes no data: a deleted record no longer counts among the 50,000, so that a full account can be made emptier, and all rows together may be four times as many.
- 29 December 2026: Edge Function `ai-food` version 32 deployed with the owner’s yes, the first with `workout.ts`: a workout told in one’s own words, when the app asks with `workout`. The four live files are the same as the repo to the letter, and `product.ts` and `sanitize.ts` are those of version 31, so a meal is read as before. Without a sign-in, with the app’s public key alone and with a wrong tester code it answers 401. It needed no change to the database, and the app from before works with it.
