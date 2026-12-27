-- A full account can be made emptier: what is deleted no longer counts as a record.
--
-- Each deleted record keeps its row, to tell the other phones. Counted among the 50,000, it took the place of a new one for
-- good, and a person whose account was full could delete as much as they liked. Its size was given back already. The rows
-- themselves have a limit of their own, four times as many, so that an account cannot grow without end by making and
-- deleting records. sync_push is otherwise as it was (20261223000000_sync_limit.sql).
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
  room record;
  records_before bigint;
  rows_before bigint;
  bytes_before bigint;
  records_after bigint;
  rows_after bigint;
  bytes_after bigint;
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

  select count(*) filter (where r.deleted_at is null), count(*), coalesce(sum(r.size), 0)
    into records_before, rows_before, bytes_before
    from public.sync_records r where r.user_id = uid;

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

  -- Raising here takes the whole batch back, so nothing of a refused batch is kept.
  select count(*) filter (where r.deleted_at is null), count(*), coalesce(sum(r.size), 0)
    into records_after, rows_after, bytes_after
    from public.sync_records r where r.user_id = uid;
  select * into room from public.sync_room();
  if (records_after > room.max_records and records_after > records_before)
     or (rows_after > 4 * room.max_records and rows_after > rows_before)
     or (bytes_after > room.max_bytes and bytes_after > bytes_before) then
    raise exception 'account full'
      using errcode = 'P0001',
            detail = format('%s of %s records, %s of %s bytes', records_after, room.max_records, bytes_after, room.max_bytes);
  end if;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
