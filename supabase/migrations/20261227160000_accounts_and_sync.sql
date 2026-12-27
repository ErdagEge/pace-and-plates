-- Accounts and sync bookkeeping.
--
-- Rules for every table that holds a person's data:
--   * `user_id` is the owner. Row-level security compares it with the signed-in user.
--   * A child row references its parent by (parent_id, user_id), so nobody can attach a row
--     to someone else's record.
--   * `rev`, `created_at` and `updated_at` belong to the server. A trigger sets them.
--   * The app never hard-deletes. `deleted_at` tells other devices to hide a row.

-- Nothing is reachable through the API unless a migration grants it.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- Helpers and bookkeeping the API does not expose.
create schema private;
grant usage on schema private to authenticated;

-- One counter per person. Every saved row takes the next number, so a device can ask for
-- "everything after 120". Taking a number locks this row until the transaction ends, which
-- makes the numbers appear in the order the changes were committed.
create table private.sync_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rev bigint not null default 0
);
alter table private.sync_state enable row level security;

-- Operations that were already applied, with what the device was told at the time. A repeated
-- upload gets the same answer instead of a second copy.
create table private.sync_operations (
  user_id uuid not null references auth.users (id) on delete cascade,
  op_id uuid not null,
  outcome jsonb not null,
  applied_at timestamptz not null default now(),
  primary key (user_id, op_id)
);
alter table private.sync_operations enable row level security;
grant select, insert on private.sync_operations to authenticated;

create policy "Owners read their operations" on private.sync_operations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Owners record their operations" on private.sync_operations
  for insert to authenticated with check (user_id = (select auth.uid()));

-- What a device tried to save after another device had already changed the same rows. The device
-- keeps its version and lets the person choose. This is a second copy in case the device is lost.
create table public.sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  op_id uuid not null,
  operation jsonb not null,
  server_rows jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, op_id)
);
alter table public.sync_conflicts enable row level security;
grant select, insert on public.sync_conflicts to authenticated;

create policy "Owners read their conflicts" on public.sync_conflicts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Owners record their conflicts" on public.sync_conflicts
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Runs as its owner so that nobody can edit the counter themselves.
create function private.stamp_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    -- Identity and origin never change.
    new.id := old.id;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  new.updated_at := now();

  -- Built-in rows have no owner and are delivered separately.
  if new.user_id is null then
    new.rev := 0;
    return new;
  end if;

  insert into private.sync_state as state (user_id, rev) values (new.user_id, 1)
    on conflict (user_id) do update set rev = state.rev + 1
    returning state.rev into new.rev;
  return new;
end;
$$;

-- Lets one upload per person run at a time.
create function private.lock_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.sync_state (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  perform 1 from private.sync_state where user_id = auth.uid() for update;
end;
$$;
grant execute on function private.lock_account() to authenticated;

-- Applies the rules above to a table. Call it once in the migration that creates the table.
create function private.protect_owned_table(target regclass) returns void
language plpgsql set search_path = '' as $$
begin
  execute format('alter table %s enable row level security', target);
  execute format('grant select, insert, update on %s to authenticated', target);
  execute format(
    'create policy "Owners read their rows" on %s for select to authenticated
       using (user_id = (select auth.uid()))', target);
  execute format(
    'create policy "Owners add their rows" on %s for insert to authenticated
       with check (user_id = (select auth.uid()))', target);
  execute format(
    'create policy "Owners change their rows" on %s for update to authenticated
       using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', target);
  execute format(
    'create trigger stamp_row before insert or update on %s
       for each row execute function private.stamp_row()', target);
  execute format('create index on %s (user_id, rev)', target);
end;
$$;

-- One profile per account, created with it.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  user_id uuid not null,
  display_name text check (char_length(display_name) between 1 and 80),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  -- Null follows the device.
  time_zone text check (char_length(time_zone) <= 64 and time_zone ~ '^[A-Za-z0-9_+/-]+$'),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint profile_belongs_to_its_account check (id = user_id)
);
select private.protect_owned_table('public.profiles');

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, user_id, display_name)
  values (new.id, new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 80), ''));
  return new;
end;
$$;

create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();
