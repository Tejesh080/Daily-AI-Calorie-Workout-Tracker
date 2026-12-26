-- AI logging for everyone who is signed in, without a tester code (owner, 26 December 2026). Each person has a few a day,
-- and all of them together have a limit too, because every answer is paid for. Pro goes on being ai_take()'s.
create index ai_usage_day on public.ai_usage (day);

-- Takes one free use for today. Returns the number used today after taking one, or -2 when the person's are used up, or
-- -3 when everyone's together are.
create function public.ai_take_free(p_user uuid, p_cap int, p_all int) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  mine int;
  used int;
begin
  if p_cap is null or p_cap < 1 or p_all is null or p_all < 1 then
    return -3;
  end if;
  select u.n into mine from public.ai_usage u where u.user_id = p_user and u.day = today;
  if mine >= p_cap then
    return -2;
  end if;
  if (select coalesce(sum(u.n), 0) from public.ai_usage u where u.day = today) >= p_all then
    return -3;
  end if;
  insert into public.ai_usage as u (user_id, day, n) values (p_user, today, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < p_cap
  returning u.n into used;
  return coalesce(used, -2);
end;
$$;
revoke execute on function public.ai_take_free(uuid, int, int) from public, anon, authenticated;
grant execute on function public.ai_take_free(uuid, int, int) to service_role;
