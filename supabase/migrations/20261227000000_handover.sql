-- An iPhone keeps what Safari has apart from the app on its Home Screen, so who had signed in, in Safari, had to do it all
-- again there (26 December 2026). iOS copies one thing across when the app is added: the website's cookies. The website
-- puts a code in one, and the app trades it, once, for a sign-in of its own (the function "handover").
create table public.handovers (
  code_hash  bytea       primary key,                 -- the code itself is only on the phone
  user_id    uuid        not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
create index handovers_user on public.handovers (user_id);
alter table public.handovers enable row level security;
revoke all on public.handovers from public, anon, authenticated;
grant select, insert, update, delete on public.handovers to service_role;

-- A new code for the person who asks, good for a day and for one use. Nobody has more than five at a time.
create function public.handover_make() returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.handovers where expires_at < now();
  delete from public.handovers h where h.user_id = me and h.code_hash not in
    (select n.code_hash from public.handovers n where n.user_id = me order by n.expires_at desc limit 4);
  insert into public.handovers (code_hash, user_id, expires_at) values (sha256(convert_to(code, 'UTF8')), me, now() + interval '1 day');
  return code;
end;
$$;

-- Takes a code away and says whose it was, by email; null for one that is unknown, used or too old.
create function public.handover_take(p_code text) returns text
language sql
security definer
set search_path = ''
as $$
  with taken as (
    delete from public.handovers where code_hash = sha256(convert_to(p_code, 'UTF8')) returning user_id, expires_at
  )
  select u.email::text from taken t join auth.users u on u.id = t.user_id where t.expires_at > now();
$$;

revoke execute on function public.handover_make() from public, anon;
grant execute on function public.handover_make() to authenticated;
revoke execute on function public.handover_take(text) from public, anon, authenticated;
grant execute on function public.handover_take(text) to service_role;
