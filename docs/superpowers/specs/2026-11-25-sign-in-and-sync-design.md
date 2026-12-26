# Google sign-in and cloud sync: design

Switched on on 26 December 2026. How it works today is in `AGENTS.md` (Sync, Accounts); this is the design it began with.

Status: approved and partly built, 25 November 2026. Built: the database (`supabase/migrations/20261125000000_sync.sql`, PR #10) and the phone-side sync engine (`src/sync/`, PR #11). Not built yet: the Supabase connection in the app, Google sign-in, Settings. Sections 6 to 8 describe what was built.
Implements phase 2 of `2026-11-24-india-launch-design.md`. AI logging and the paid tier are out of scope (moved to after the first launch on 25 November 2026).

## 1. Why

Today every log, weight and workout lives only on one phone. Uninstalling, clearing app storage, losing the phone, or moving from a test build to the Play Store build erases it. Sign-in with backup and sync is the main protection against that, and it lets one person use the app on two phones.

## 2. Goals, non-goals, anti-goals

Goals
- Optional Google sign-in. Signed-in users get their data backed up and synced across phones and the website.
- The app stays offline-first: everything works with no network, and changes sync later.
- No data loss in any of these cases: first sign-in with existing data, an upload cut off halfway, two phones editing at once, sign-out, reinstall, account deletion by mistake on one phone only.
- Account deletion inside the app and on a web page, as Google Play requires.

Non-goals
- Sharing data between people, coaches or families.
- Real-time sync (a few seconds of delay is fine).
- Sign-in methods other than Google.

Anti-goals (would be a failure even if it works)
- Making sign-in required to use the app.
- Any path where local data is deleted before the server has confirmed it holds a copy.
- Putting a Supabase service key, or any other secret, inside the app.

## 3. Decisions needed from the owner

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Where the Supabase project lives | A: new project in the existing Pro organization. B: new free organization. C: new Pro organization. See section 4. | **Decided 25 November 2026: B**, a free organization, upgraded to Pro in place when the free limits are reached or before public launch. Keeps Cals and Reps separate from the unrelated product in the existing organization. |
| D2 | What sign-out does on a phone | Keep the data on the phone, or remove it | **Ask every time**, defaulting to keep. Shared family phones are common. |
| D3 | First sign-in when both the phone and the account already have data | Merge, or replace the phone's data with the account's | **Merge by default**, with replace as a second choice. |
| D4 | Which data syncs | Everything, or skip some | Everything except the in-progress workout timer and the recent-foods list, which stay per phone. |

## 4. Cost comparison (checked against supabase.com/pricing on 25 November 2026)

| Option | Monthly cost | Backups | Pausing | Isolation |
|---|---|---|---|---|
| A. New project in the existing Pro organization | **US$10** (the organization's US$10 compute credit is already used by its existing project, so a second Micro project is billed in full) | Daily, kept 7 days | Never | Shares billing, members and spend cap with an unrelated product |
| B. New free organization | **US$0** | None automatic | Paused after 1 week with no activity | Fully separate |
| C. New Pro organization | **US$25** (includes one Micro project) | Daily, kept 7 days | Never | Fully separate |

Free plan limits: 2 active projects, 500 MB database, 50,000 monthly active users, 5 GB egress. Pro: 100,000 monthly active users included, 8 GB disk per project, 250 GB egress, and a spend cap that is on by default.

Recommendation: option B for development and the closed test (free, separate, Mumbai region `ap-south-1`), then upgrade that organization to Pro (option C, US$25 a month) before the public launch, so real users get daily backups and the project never pauses. Option A is cheaper over time but mixes Cals and Reps with another product's billing and admins; choose it only if that organization is yours and you are happy to keep them together.

A rough size check: one active user logs about 15 entries a day. At 1,000 users that is about 5.5 million rows a year of small records, well under the Pro disk allowance.

## 5. Architecture

```
Phone or browser                                   Supabase (Mumbai)
+--------------------------------+                 +----------------------------+
| Screens (unchanged)            |                 | Auth (Google)              |
| State S in memory              |                 | Postgres + row level       |
| IndexedDB: state  (as today)   |   push (RPC)    |   security                 |
|            outbox (new)        | --------------> | sync_push(ops)             |
|            sync meta (new)     | <-------------- | sync_pull(after_rev)       |
| Sync engine (new, lazy-loaded) |   pull (RPC)    | Edge Function:             |
+--------------------------------+                 |   delete-account           |
                                                   +----------------------------+
```

- IndexedDB stays the source of truth for the screens. The sync engine only moves changes in and out.
- The Supabase client library is loaded only after the user chooses to sign in, so the free offline app does not get heavier.
- Android: native Google sign-in through Credential Manager using `@capgo/capacitor-social-login` (documented with Supabase and Capacitor 8; the Capawesome Google Sign-In plugin is the alternative). It returns a Google ID token, which the app passes to `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })`. No web redirect is needed, which matters because the app's address is `https://localhost`.
- Web: Supabase's normal Google OAuth redirect.
- Google Cloud setup: one Web OAuth client (used by Supabase) and one Android OAuth client registered with the SHA-1 fingerprints of the upload key and of Google Play's app signing key. So the final app id and upload key must exist first.

## 6. Data model (as built)

One table, `public.sync_records`, holds every synced record for every user as JSON, keyed by `(user_id, kind, id)`. This replaced the first draft's table per data type: there is one security rule and one push and pull path to get right, and changes to the app's saved data need no database migration.

| Column | Meaning |
|---|---|
| `user_id` | The owner; `references auth.users on delete cascade`, so deleting the user deletes their data. |
| `kind`, `id` | Which record. Kinds and ids below. |
| `data jsonb` | The record; `null` once deleted. At most 64 kB. |
| `rev bigint` | Set by a trigger from one sequence on every write. The server orders all changes; phone clocks are never used. |
| `updated_at` | For people reading the data, not used by sync. |
| `deleted_at` | Tombstone, so other phones learn about deletions. |

| Kind | Id | Data (from `State`) |
|---|---|---|
| `profile` | `profile`, `targets`, `prefs` | `{ value }` for each, so the three merge separately |
| `entry` | the entry's id | the food entry plus its `day` |
| `day` | the date | `steps`, `hide` |
| `weight` | the date | `kg` |
| `session` | the session id | a finished workout (unfinished ones stay on the phone) |
| `food` | the food id | one of the user's own foods |
| `shop` | `shop` | the shopping list |
| `prep` | the week | that week's prep ticks |

Kept on the phone only: `recent` (recent foods) and `active` (the workout in progress). The mapping lives in `src/sync/records.ts`.

Existing record ids (time plus 5 random characters) are kept; the key includes `user_id`, so they only need to be unique per user. The later paid tier will add an `entitlements` table written only by the server.

## 7. Row level security (as built)

- RLS is on. Signed-in users can select only their own rows (`user_id = (select auth.uid())`).
- Nobody writes to the table directly. `sync_push` is a `security definer` function that always writes the caller's own `auth.uid()`, refuses signed-out callers, and takes a per-user lock. This is stricter than the first draft, where clients wrote under RLS.
- `sync_pull` is `security invoker`, so RLS applies inside it too.
- `delete_my_account()` is a `security definer` function that deletes the caller from `auth.users`; their records go by cascade. It replaces the Edge Function planned in the first draft.
- Signed-out (`anon`) requests can neither call the functions nor read the table.
- Tests (`tests/db.test.ts`) run the real migration in PGlite, an in-process Postgres, with stand-ins for Supabase's roles and `auth.uid()`, on every pull request.

## 8. Sync protocol

**Finding changes.** No screen code reports changes. Before each sync the engine splits the save into records and compares each with a small hash of what was last synced; new, changed and removed records become operations in an outbox, at most one per record. The outbox, the hashes and the cursor are saved with the app's data (`SyncMeta` in `src/sync/engine.ts`).

**Push.** `sync_push(ops)` saves up to 500 operations in one transaction, one batch at a time per user, and returns each record's final state. Sending the same batch twice gives the same result, so a retry after a dropped connection can never create duplicates. Operations leave the outbox only after the server's reply arrives; a change made while a push is in flight stays queued.

**Pull.** `sync_pull(after_rev, limit 500)` returns every row, tombstones included, with `rev > after_rev`, in `rev` order, with the next cursor. The phone stores the cursor only after the batch is applied and saved.

**When it runs.** On start, when the network comes back, when the app resumes, and 2 seconds after the last local change. Exponential back-off on errors, capped at 5 minutes. A small status line in Settings shows "Synced", "Waiting for network" or the last error.

**Conflicts.**
- Two phones edit the same record: the edit the server receives last wins. Records are small (one food entry, one day's weight), so this rarely loses anything meaningful.
- A pulled change for a record that still has a pending local operation is skipped; the local operation is pushed next and wins.
- Delete versus edit: the delete wins, and the edit is dropped. A deleted entry never comes back by surprise. Making something again is not an edit: a record the phone did not have from the account is sent as `fresh` and may take the place of a deleted one (22 December 2026, `20261222000000_sync_readd.sql`). Without it a weigh-in typed again for the same day, water added after an undo, a food put back with Undo and a restored backup never reached the account.
- A change made on the phone while an answer is on its way is captured before the answer is applied, so it is never overwritten.
- The first sign-in on a phone with data of its own: a deletion on the account never removes a weigh-in or a day this phone logged for itself; water, steps and the shopping list are combined; for the rest the account's version stands.
- Profile, targets and prefs are separate records, so they merge separately; last received wins for each.
- A new phone downloads the account's records before uploading anything, so its empty defaults never overwrite real data.

## 9. First sign-in and migration

1. Before anything else, save a full copy of the local state as `backup-before-sync` in IndexedDB and offer a backup download.
2. Ask the server whether the account already has data.
3. Account empty: upload everything as outbox operations in batches of 500. A checkpoint records progress, so a cut-off upload resumes where it stopped. The phone marks the account as linked only after the server confirms the row counts.
4. Account has data and the phone has data: ask "Combine this phone's data with your account" (default) or "Replace this phone's data with your account's". Combine uploads the phone's records, then pulls; both sets are kept because their ids differ. Replace keeps `backup-before-sync` for 30 days before removing it.
5. Phone empty: pull everything.
6. Nothing local is ever deleted until the server has confirmed it holds a copy.

## 10. Sign-out, reinstall and deletion

- **Sign-out:** push any pending changes first (warn if offline), then ask whether to keep the data on this phone (default) or remove it. Only this phone is signed out. Removing is refused while `SyncEngine.unsent()` says the account may not hold everything, and takes the `backup-before-sync` copy too. Keeping it keeps the sync progress, so signing in to the same account again sends what changed meanwhile; another account starts afresh.
- **Reinstall or new phone:** sign in, and the account's data comes back through a normal pull.
- **Delete account in the app:** confirm twice, then call `delete_my_account()`, which deletes the signed-in user; `on delete cascade` removes every row. Then ask whether to also clear this phone.
- **Delete account on the web:** a page on the website where the user signs in with Google and deletes their account the same way. Google Play needs this link in the listing.
- Backups: Supabase keeps daily backups for 7 days on Pro, so a deleted account is fully gone after at most 7 days. The privacy policy must say so.

## 11. Privacy and store declarations

Sign-in changes what the app collects. Before release:
- Privacy policy: name, email, food logs, weights and workouts stored in Supabase in Mumbai, why, how long, how to delete, and that backups expire after 7 days.
- Data safety form: personal info (name, email) and health and fitness data, collected, encrypted in transit, deletable on request, not shared.
- Consent: a short screen before the first sign-in saying what is uploaded.

## 12. Testing

Automated
- Unit tests for the sync engine against an in-memory fake server: outbox collapsing, retries after failure, cursor handling, delete-wins, pending-local-wins, checkpoint resume.
- RLS tests against a local Supabase stack: a second user can read and write nothing of the first user's.
- `migrate()` test for the new sync fields.

Manual, on two real phones (one low-end), before the closed test
1. Log food offline in airplane mode for a day, reconnect: everything appears on the second phone.
2. Edit the same entry on both phones while one is offline: the last one to reach the server wins, nothing is duplicated.
3. Delete an entry on phone A while phone B edits it offline: it stays deleted on both.
4. Kill the app halfway through the first upload of a large log: on restart it resumes, with no duplicates and nothing missing.
5. First sign-in on a second phone that already has its own data: choose Combine, then check both sets are there.
6. Set one phone's clock a day wrong: ordering is still correct.
7. Sign out and choose keep; sign out and choose remove; sign back in on each.
8. Uninstall, reinstall, sign in: all data returns.
9. Delete the account in the app, then sign in again: a fresh, empty account.
10. Delete the account from the web page while the phone is offline: on reconnect the phone shows it is signed out and asks what to do with local data.

## 13. Build order (each step its own pull request)

1. Done (#10): tables, RLS, `sync_push`, `sync_pull`, `delete_my_account`, tests. Migrations in `supabase/migrations/`. Applied on 25 November 2026 to the live project `Cals and Reps` (free organization, Mumbai); details in `supabase/README.md`.
2. Done (#11): the sync engine and its tests, not yet wired into the app.
3. Built 21 December 2026, waiting on the owner's Google Cloud setup (`GOOGLE_WEB_CLIENT_ID` in `src/config.ts`): Google sign-in (Android with `@capgo/capacitor-social-login` 8, web with Supabase's PKCE redirect), the backup before the first sync, and combining the phone's data with the account's (the engine pulls first). Replace on first sign-in is left out: combine never loses anything. `src/sync/account.ts` (loaded with `import()` only when signing in or signed in) and `src/sync/hook.ts`.
4. Sign-out (keep or remove this phone's data; removing waits until everything is uploaded), account deletion in the app (`delete_my_account()`), and the Settings status line: built 21 December 2026. The account deletion web page (`delete-account.html`, `src/pages/`): built 23 December 2026.
5. Privacy policy with accounts, data safety answers and the consent sheet: built 23 December 2026, published when sign-in is switched on (`docs/RELEASE_CHECKLIST.md`, section 2b). The two-phone test run above is still to do.

## 14. Left to the builder

Exact table and column names beyond those above, the outbox store layout, back-off details, and the Settings wording, within the rules in this document and `AGENTS.md` (plain English, sentence case, no em dashes).
