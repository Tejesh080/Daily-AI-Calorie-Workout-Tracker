-- Room for one account: at most 50,000 records and 25 MB.
--
-- A person who logs every meal and workout fills about 2 MB and 4,000 records a year (measured with the app's own
-- records), so this is room for more than ten years. Deleted records are counted as records, because each keeps its
-- row to tell the other phones.
--
-- A batch is refused as a whole, with "account full", when it leaves the account over its room and larger than it was.
-- So an account that is full still takes deletions and changes that add nothing, and never grows past its room.
-- The app then says that the account is full, keeps everything on the phone and still downloads what other phones
-- changed (ACCOUNT_FULL in src/sync/engine.ts). To give more room later, replace sync_room() in a new migration.

-- What a record weighs is its data at full length, as a phone downloads it, and not as the database packs it on the
-- disk, where a long record that repeats itself is a few bytes. Written down once, when the record is saved, so that
-- adding up an account never has to open its records.
alter table public.sync_records add column size integer not null default 0;

create or replace function public.sync_records_touch() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.rev := nextval('public.sync_rev_seq');
  new.updated_at := now();
  -- Through text and back: a record that is saved again without a change comes here packed, and would weigh too little.
  new.size := coalesce(pg_column_size(new.data::text::jsonb), 0);
  return new;
end;
$$;

revoke all on function public.sync_records_touch() from public, anon, authenticated;

-- Records from before this change get their size without a new revision, or every phone would download them again.
alter table public.sync_records disable trigger sync_records_touch;
update public.sync_records set size = coalesce(pg_column_size(data::text::jsonb), 0);
alter table public.sync_records enable trigger sync_records_touch;

create function public.sync_room()
returns table (max_records integer, max_bytes bigint)
language sql
stable
set search_path = ''
as $$
  select 50000, (25 * 1024 * 1024)::bigint;
$$;

-- Only sync_push asks. The app has no use for it.
revoke all on function public.sync_room() from public, anon, authenticated;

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
  bytes_before bigint;
  records_after bigint;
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

  select count(*), coalesce(sum(r.size), 0)
    into records_before, bytes_before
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
  select count(*), coalesce(sum(r.size), 0)
    into records_after, bytes_after
    from public.sync_records r where r.user_id = uid;
  select * into room from public.sync_room();
  if (records_after > room.max_records and records_after > records_before)
     or (bytes_after > room.max_bytes and bytes_after > bytes_before) then
    raise exception 'account full'
      using errcode = 'P0001',
            detail = format('%s of %s records, %s of %s bytes', records_after, room.max_records, bytes_after, room.max_bytes);
  end if;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
