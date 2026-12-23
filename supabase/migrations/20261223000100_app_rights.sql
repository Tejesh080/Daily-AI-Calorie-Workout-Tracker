-- What the app's roles hold in the two AI tables: reading their own rows when signed in, and nothing else.
--
-- Supabase gives every new table in public to the roles anon and authenticated in full. 20261126000000_ai.sql took
-- back writing. The app only ever reads its own rows there, when signed in, so everything else goes too, as it did for
-- sync_records from the start. tests/db.test.ts lists what the two roles hold on every table and function.

revoke all on public.entitlements, public.ai_usage from anon, authenticated;
grant select on public.entitlements, public.ai_usage to authenticated;
