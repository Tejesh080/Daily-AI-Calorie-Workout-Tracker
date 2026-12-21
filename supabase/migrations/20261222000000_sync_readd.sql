-- Something deleted and then made again on purpose must reach the account.
--
-- A deleted record stayed deleted for good, so that a late edit from another phone cannot bring it back. But weigh-ins,
-- water, steps and prep ticks use the day as their id, and a food put back with Undo or by restoring a backup keeps its
-- id: typed again after a deletion, they were refused in silence and never reached the account or another phone.
--
-- The phone now marks a record it did not have from the account as "fresh". A fresh record may replace a deleted one;
-- an edit still may not. Phones that do not send the mark work as before.
create or replace function public.sync_push(ops jsonb)
returns table (kind text, id text, rev bigint, deleted boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  op jsonb;
  op_kind text;
  op_id text;
  is_delete boolean;
  is_fresh boolean;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(ops) <> 'array' then
    raise exception 'ops must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(ops) > 500 then
    raise exception 'at most 500 changes per batch' using errcode = '54000';
  end if;

  -- One push at a time per user, so revisions for a user's rows become visible in order and a
  -- pull can never skip past a change that is still being saved.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  for op in select value from jsonb_array_elements(ops) loop
    op_kind := op->>'kind';
    op_id := op->>'id';
    is_delete := coalesce((op->>'deleted')::boolean, false);
    is_fresh := not is_delete and coalesce((op->>'fresh')::boolean, false);
    if op_kind is null or op_id is null then
      raise exception 'each change needs a kind and an id' using errcode = '22023';
    end if;
    if not is_delete and jsonb_typeof(op->'data') is distinct from 'object' then
      raise exception 'change % % needs a data object', op_kind, op_id using errcode = '22023';
    end if;

    insert into public.sync_records as r (user_id, kind, id, data, deleted_at)
    values (uid, op_kind, op_id,
            case when is_delete then null else op->'data' end,
            case when is_delete then now() else null end)
    on conflict on constraint sync_records_pkey do update
      set data = excluded.data, deleted_at = excluded.deleted_at
      where r.deleted_at is null or is_fresh;

    return query
      select r.kind, r.id, r.rev, r.deleted_at is not null
      from public.sync_records r
      where r.user_id = uid and r.kind = op_kind and r.id = op_id;
  end loop;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
