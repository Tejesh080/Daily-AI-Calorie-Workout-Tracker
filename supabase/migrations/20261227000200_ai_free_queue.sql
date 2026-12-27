-- The free AI uses of a day are counted one after another: two requests at the same moment both read the sum before
-- either had added its own, and both were let through at the limit that everyone shares. Same rules and answers as before.
create or replace function public.ai_take_free(p_user uuid, p_cap int, p_all int) returns int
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
  -- Held until this short transaction ends. Whoever waited reads the sum with the use before it in it.
  perform pg_advisory_xact_lock(hashtextextended('ai_take_free', 0));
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
