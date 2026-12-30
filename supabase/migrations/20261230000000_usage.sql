-- Counting how the app is used, without knowing who uses it, and the foods people ask for (owner, 30 December 2026).
--
-- One number for each day, thing that happened and kind of phone: nobody's name, account, food or weight. Only the names
-- listed in count_usage() (and src/tally.ts) are kept, and the day is the server's (India), so a day adds a few rows at
-- most. The list of foods asked for stops at 5,000 names. The app can add to both and read neither.

create table public.usage_counts (
  day      date   not null,
  event    text   not null,
  platform text   not null check (platform in ('web', 'android', 'test-app')),
  n        bigint not null default 0 check (n >= 0),
  primary key (day, event, platform)
);
alter table public.usage_counts enable row level security;
revoke all on public.usage_counts from public, anon, authenticated;
grant select, insert, update, delete on public.usage_counts to service_role;

create table public.food_requests (
  name      text   primary key check (char_length(name) between 2 and 60),
  n         bigint not null default 1,
  first_day date   not null,
  last_day  date   not null
);
alter table public.food_requests enable row level security;
revoke all on public.food_requests from public, anon, authenticated;
grant select, insert, update, delete on public.food_requests to service_role;

create function public.count_usage(p_platform text, p_events text[]) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.usage_counts as u (day, event, platform, n)
  select (now() at time zone 'Asia/Kolkata')::date, e, p_platform, count(*)
  from unnest(p_events[1:40]) as e
  where p_platform in ('web', 'android', 'test-app')
    and e = any (array[
      'welcome_start', 'welcome_1', 'welcome_2', 'welcome_3', 'welcome_done', 'welcome_back', 'signin_failed',
      'first_food_search', 'first_food_saved', 'first_food_typed', 'first_food_ai', 'first_food_dish', 'first_workout',
      'search_none', 'ai_failed', 'sync_failed', 'back_7', 'back_30'])
  group by e
  order by e -- rows are locked in one order, so two requests at once never wait on each other
  on conflict (day, event, platform) do update set n = u.n + excluded.n;
$$;
revoke all on function public.count_usage(text, text[]) from public, anon, authenticated;
grant execute on function public.count_usage(text, text[]) to anon, authenticated;

-- The words somebody typed into the food search, sent only when they tap the button for it. False when not taken.
create function public.ask_food(p_name text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := btrim(left(btrim(regexp_replace(lower(coalesce(p_name, '')), '\s+', ' ', 'g')), 60));
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if char_length(v) < 2 or v like '%@%' then
    return false; -- nothing to add, or an email address typed into the wrong box
  end if;
  update public.food_requests set n = n + 1, last_day = today where name = v;
  if found then
    return true;
  end if;
  if (select count(*) from public.food_requests) >= 5000 then
    return false;
  end if;
  insert into public.food_requests as f (name, first_day, last_day) values (v, today, today)
  on conflict (name) do update set n = f.n + 1, last_day = excluded.last_day;
  return true;
end
$$;
revoke all on function public.ask_food(text) from public, anon, authenticated;
grant execute on function public.ask_food(text) to anon, authenticated;
