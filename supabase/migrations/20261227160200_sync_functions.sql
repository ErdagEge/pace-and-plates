-- Upload and download.
--
-- An operation is one thing a person did, such as "finish workout". It holds one or more row
-- changes and is applied completely or not at all:
--
--   { "op_id": uuid, "kind": "session.finish",
--     "changes": [ { "table": "sessions", "id": uuid, "base_rev": 41, "values": { ... } } ] }
--
-- `base_rev` is null for a new row. For an edit it is the revision the device last saw, which is
-- how a clash with another device is noticed.
--
-- Everything here runs with the caller's rights, so row-level security still applies.

-- The tables that sync. This is the only list: both functions below use it.
create function private.synced_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'profiles', 'exercises',
    'programs', 'program_workouts', 'program_exercises', 'program_sets',
    'sessions', 'session_exercises', 'session_sets'
  ];
$$;
grant execute on function private.synced_tables() to authenticated;

-- Stops a device from mixing up accounts, for example when another tab signed in as someone else.
create function private.require_account(account_id uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if account_id is null or account_id is distinct from auth.uid() then
    raise exception 'Signed in to a different account' using errcode = 'insufficient_privilege';
  end if;
end;
$$;
grant execute on function private.require_account(uuid) to authenticated;

-- Applies one operation. `batch_revs` holds revisions written earlier in the same upload, because
-- the device cannot know them yet when it sends several edits to one row together.
create function private.apply_operation(account_id uuid, operation jsonb, batch_revs jsonb)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  change jsonb;
  target text;
  row_id uuid;
  saved_row jsonb;
  expected_rev bigint;
  new_rev bigint;
  column_names text[];
  saved_rows jsonb := '[]';
  has_clash boolean := false;
  written jsonb := '[]';
begin
  if jsonb_typeof(operation -> 'changes') is distinct from 'array' then
    raise exception 'An operation needs a list of changes' using errcode = 'invalid_parameter_value';
  end if;

  -- Look for clashes before writing anything.
  for change in select value from jsonb_array_elements(operation -> 'changes') loop
    target := change ->> 'table';
    row_id := (change ->> 'id')::uuid;
    if target is null or target <> all (private.synced_tables()) then
      raise exception 'Unknown table %', target using errcode = 'undefined_table';
    end if;
    if row_id is null or not (change ? 'base_rev') then
      raise exception 'A change needs an id and a base_rev' using errcode = 'invalid_parameter_value';
    end if;

    if jsonb_typeof(change -> 'base_rev') <> 'null' then
      execute format('select to_jsonb(t) from public.%I t where t.id = $1 and t.user_id = $2', target)
        into saved_row using row_id, account_id;
      if saved_row is null then
        raise exception 'No such row in %', target using errcode = 'no_data_found';
      end if;
      expected_rev := greatest(
        (change ->> 'base_rev')::bigint,
        (batch_revs ->> (target || '/' || row_id))::bigint
      );
      saved_rows := saved_rows || jsonb_build_object('table', target, 'row', saved_row);
      has_clash := has_clash or (saved_row ->> 'rev')::bigint <> expected_rev;
    end if;
  end loop;

  -- Nothing is saved, so the device needs every row it tried to change, not only the clashing ones.
  if has_clash then
    insert into public.sync_conflicts (user_id, op_id, operation, server_rows)
      values (account_id, (operation ->> 'op_id')::uuid, operation, saved_rows);
    return jsonb_build_object(
      'op_id', operation ->> 'op_id', 'status', 'conflict', 'server_rows', saved_rows
    );
  end if;

  for change in select value from jsonb_array_elements(operation -> 'changes') loop
    target := change ->> 'table';
    row_id := (change ->> 'id')::uuid;

    select array_agg(a.attname::text order by a.attnum) into column_names
      from pg_catalog.pg_attribute a
      where a.attrelid = format('public.%I', target)::regclass
        and a.attnum > 0 and not a.attisdropped
        and a.attname <> all (array['id', 'user_id', 'rev', 'created_at', 'updated_at'])
        and (change -> 'values') ? a.attname::text;
    if coalesce(array_length(column_names, 1), 0) = 0
       or array_length(column_names, 1) <> (select count(*) from jsonb_object_keys(change -> 'values')) then
      raise exception 'Unknown or missing columns for %', target using errcode = 'undefined_column';
    end if;

    if jsonb_typeof(change -> 'base_rev') = 'null' then
      execute format(
        'insert into public.%1$I (id, user_id, %2$s)
           select $1, $2, %3$s from jsonb_populate_record(null::public.%1$I, $3) v
           returning rev',
        target,
        (select string_agg(format('%I', c), ', ') from unnest(column_names) c),
        (select string_agg(format('v.%I', c), ', ') from unnest(column_names) c)
      ) into new_rev using row_id, account_id, change -> 'values';
    else
      execute format(
        'update public.%1$I t set %2$s from jsonb_populate_record(null::public.%1$I, $3) v
           where t.id = $1 and t.user_id = $2
           returning t.rev',
        target,
        (select string_agg(format('%1$I = v.%1$I', c), ', ') from unnest(column_names) c)
      ) into new_rev using row_id, account_id, change -> 'values';
    end if;

    written := written || jsonb_build_object('table', target, 'id', row_id, 'rev', new_rev);
  end loop;

  return jsonb_build_object('op_id', operation ->> 'op_id', 'status', 'applied', 'rows', written);
end;
$$;
grant execute on function private.apply_operation(uuid, jsonb, jsonb) to authenticated;

-- Uploads operations in order and answers with one outcome for each:
--   applied   saved, with the new revision of every row
--   conflict  another device changed a row first; both versions are kept
--   failed    refused by a rule, nothing was saved, later operations still run
create function public.push_operations(account_id uuid, operations jsonb)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  operation jsonb;
  outcome jsonb;
  outcomes jsonb := '[]';
  batch_revs jsonb := '{}';
  written_row jsonb;
begin
  perform private.require_account(account_id);
  if jsonb_typeof(operations) is distinct from 'array' or jsonb_array_length(operations) > 500 then
    raise exception 'Send a list of at most 500 operations' using errcode = 'invalid_parameter_value';
  end if;

  perform private.lock_account();
  -- Check references now, so that a bad one fails its own operation and not the whole upload.
  set constraints all immediate;

  for operation in select value from jsonb_array_elements(operations) loop
    select o.outcome into outcome from private.sync_operations o
      where o.user_id = account_id and o.op_id = (operation ->> 'op_id')::uuid;

    if not found then
      begin
        outcome := private.apply_operation(account_id, operation, batch_revs);
        insert into private.sync_operations (user_id, op_id, outcome)
          values (account_id, (operation ->> 'op_id')::uuid, outcome);
      exception when others then
        -- When the database was only busy or interrupted, let the device repeat the upload.
        if left(sqlstate, 2) in ('08', '40', '53', '55', '57', '58', 'XX') then
          raise;
        end if;
        outcome := jsonb_build_object(
          'op_id', operation ->> 'op_id', 'status', 'failed', 'code', sqlstate, 'message', sqlerrm
        );
      end;
    end if;

    for written_row in select value from jsonb_array_elements(coalesce(outcome -> 'rows', '[]')) loop
      batch_revs := batch_revs || jsonb_build_object(
        (written_row ->> 'table') || '/' || (written_row ->> 'id'), written_row -> 'rev'
      );
    end loop;
    outcomes := outcomes || outcome;
  end loop;

  return outcomes;
end;
$$;
grant execute on function public.push_operations(uuid, jsonb) to authenticated;

-- Downloads rows saved after revision `since`, oldest first, one page at a time. The built-in
-- exercise library has no owner and therefore no revision, so it comes along whenever the
-- device's copy is out of date.
create function public.pull_changes(
  account_id uuid,
  since bigint,
  page_size integer default 1000,
  library_version text default null
)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  page_limit constant integer := least(greatest(page_size, 1), 5000);
  changes jsonb;
  last_rev bigint;
  has_more boolean;
  current_library text;
  library jsonb;
begin
  perform private.require_account(account_id);

  execute (
    select 'select jsonb_agg(jsonb_build_object(''table'', source, ''row'', data) order by rev) from (select * from ('
      || string_agg(format(
        '(select %1$L as source, t.rev, to_jsonb(t) as data from public.%1$I t
            where t.user_id = $1 and t.rev > $2 order by t.rev limit $3)', name), ' union all ')
      || ') newer order by rev limit $3) page'
    from unnest(private.synced_tables()) name
  ) into changes using account_id, since, page_limit + 1;

  changes := coalesce(changes, '[]');
  has_more := jsonb_array_length(changes) > page_limit;
  if has_more then
    changes := changes - page_limit;
  end if;
  last_rev := coalesce((changes -> -1 -> 'row' ->> 'rev')::bigint, since);

  select count(*) || '/' || coalesce(max(e.updated_at)::text, '') into current_library
    from public.exercises e where e.user_id is null;
  if library_version is distinct from current_library then
    select jsonb_build_object('version', current_library, 'exercises', coalesce(jsonb_agg(to_jsonb(e)), '[]'))
      into library from public.exercises e where e.user_id is null;
  end if;

  return jsonb_build_object('rev', last_rev, 'has_more', has_more, 'changes', changes, 'library', library);
end;
$$;
grant execute on function public.pull_changes(uuid, bigint, integer, text) to authenticated;
