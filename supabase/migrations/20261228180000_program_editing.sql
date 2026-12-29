-- Editing programs: weekdays, and changes to a plan from two devices.

-- One row is one weekday on which a workout is planned. A change never touches a day that is over:
-- it ends the row and adds another one, so past weeks keep the plan they had at the time.
create table public.program_schedule (
  id uuid primary key,
  user_id uuid not null,
  program_workout_id uuid not null,
  -- 1 is Monday and 7 is Sunday.
  weekday smallint not null check (weekday between 1 and 7),
  valid_from date not null,
  -- The first day it no longer counts. Null while it goes on.
  valid_to date,
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint ends_after_it_starts check (valid_to >= valid_from),
  foreign key (program_workout_id, user_id)
    references public.program_workouts (id, user_id) on delete cascade
);
create index on public.program_schedule (program_workout_id);
select private.protect_owned_table('public.program_schedule');

create or replace function private.synced_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'profiles', 'exercises',
    'programs', 'program_workouts', 'program_schedule', 'program_exercises', 'program_sets',
    'sessions', 'session_exercises', 'session_sets'
  ];
$$;

-- To a person the sets of an exercise are one thing. This gets a new value with every edit of them,
-- so that two devices cannot end up with a mixture that nobody planned.
alter table public.program_exercises add column sets_version uuid;

-- As before, except that a change can say which values it replaces:
--
--   { "table": "programs", "id": uuid, "base_rev": 41,
--     "was": { "name": "Old" }, "values": { "name": "New" } }
--
-- It then clashes only when another device changed one of those values, and not when it changed
-- something else in the row. Without `was`, the row must not have changed at all.
create or replace function private.apply_operation(account_id uuid, operation jsonb, batch_revs jsonb)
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
  missing_from text;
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
        missing_from := target;
        continue;
      end if;
      saved_rows := saved_rows || jsonb_build_object('table', target, 'row', saved_row);

      if change ? 'was' then
        if not saved_row ?& array(select jsonb_object_keys(change -> 'was')) then
          raise exception 'Unknown columns for %', target using errcode = 'undefined_column';
        end if;
        has_clash := has_clash or exists (
          select from jsonb_each(change -> 'was') replaced
            where saved_row -> replaced.key is distinct from replaced.value
        );
      else
        expected_rev := greatest(
          (change ->> 'base_rev')::bigint,
          (batch_revs ->> (target || '/' || row_id))::bigint
        );
        has_clash := has_clash or (saved_row ->> 'rev')::bigint <> expected_rev;
      end if;
    end if;
  end loop;

  -- Nothing is saved, so the device needs every row it tried to change, not only the clashing ones.
  -- A row that is missing as well was to be added by an earlier operation that clashed.
  if has_clash then
    -- The sets of an exercise are only right together, so it gets all of them.
    saved_rows := saved_rows || coalesce((
      select jsonb_agg(jsonb_build_object('table', 'program_sets', 'row', to_jsonb(s)))
        from public.program_sets s
        where s.user_id = account_id and s.program_exercise_id in (
          select (saved #>> '{row,id}')::uuid from jsonb_array_elements(saved_rows) saved
            where saved ->> 'table' = 'program_exercises'
        )
    ), '[]');
    insert into public.sync_conflicts (user_id, op_id, operation, server_rows)
      values (account_id, (operation ->> 'op_id')::uuid, operation, saved_rows);
    return jsonb_build_object(
      'op_id', operation ->> 'op_id', 'status', 'conflict', 'server_rows', saved_rows
    );
  end if;
  if missing_from is not null then
    raise exception 'No such row in %', missing_from using errcode = 'no_data_found';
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
