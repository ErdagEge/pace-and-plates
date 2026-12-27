-- Exercises, the plan (programs) and what was actually done (sessions).
--
-- Loads are kilograms. Five decimals let pounds survive the round trip.
-- Null always means "not known" and never zero.

-- One row per variation, because history only compares like with like.
-- Rows without an owner are built in: everyone can read them and nobody can change them.
create table public.exercises (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- Groups variations of one lift, such as every kind of bench press.
  movement text not null check (char_length(btrim(movement)) between 1 and 80),
  equipment text not null check (
    equipment in ('barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'band', 'bodyweight', 'other')
  ),
  load_type text not null check (
    load_type in ('total', 'per_hand', 'bodyweight', 'bodyweight_added', 'assisted')
  ),
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  notes text check (char_length(notes) <= 2000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint known_muscles check (
    primary_muscles || secondary_muscles <@ array[
      'chest', 'front delts', 'side delts', 'rear delts', 'upper back', 'lats', 'traps', 'lower back',
      'biceps', 'triceps', 'forearms', 'abs', 'obliques',
      'glutes', 'quads', 'hamstrings', 'adductors', 'abductors', 'calves'
    ]
  )
);
create unique index built_in_exercise_names on public.exercises (lower(name)) where user_id is null;
create index on public.exercises (user_id, rev);

alter table public.exercises enable row level security;
grant select, insert, update on public.exercises to authenticated;
create policy "Read built-in and own exercises" on public.exercises
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy "Owners add their exercises" on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Owners change their exercises" on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger stamp_row before insert or update on public.exercises
  for each row execute function private.stamp_row();

-- The plan --------------------------------------------------------------------------------------

create table public.programs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  notes text check (char_length(notes) <= 2000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);
select private.protect_owned_table('public.programs');

create table public.program_workouts (
  id uuid primary key,
  user_id uuid not null,
  program_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position integer not null check (position >= 0),
  notes text check (char_length(notes) <= 2000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (program_id, user_id) references public.programs (id, user_id) on delete cascade
);
create index on public.program_workouts (program_id);
select private.protect_owned_table('public.program_workouts');

-- References to exercises wait until the end of a transaction, so that deleting an account can
-- remove its custom exercises and its records in any order. Uploads check them immediately.
create table public.program_exercises (
  id uuid primary key,
  user_id uuid not null,
  program_workout_id uuid not null,
  exercise_id uuid not null references public.exercises (id) deferrable initially deferred,
  position integer not null check (position >= 0),
  -- Exercises that share a number are done back to back.
  superset_group smallint check (superset_group >= 1),
  rest_seconds integer check (rest_seconds between 0 and 3600),
  notes text check (char_length(notes) <= 2000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (program_workout_id, user_id)
    references public.program_workouts (id, user_id) on delete cascade
);
create index on public.program_exercises (program_workout_id);
create index on public.program_exercises (exercise_id);
select private.protect_owned_table('public.program_exercises');

create table public.program_sets (
  id uuid primary key,
  user_id uuid not null,
  program_exercise_id uuid not null,
  position integer not null check (position >= 0),
  kind text not null default 'working' check (kind in ('warmup', 'working')),
  rep_min integer check (rep_min between 1 and 1000),
  rep_max integer check (rep_max between 1 and 1000),
  target_load_kg numeric(9, 5) check (target_load_kg >= 0),
  effort_type text check (effort_type in ('rpe', 'rir')),
  effort_target numeric(3, 1) check (effort_target between 0 and 10),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint rep_range_in_order check (rep_min <= rep_max),
  constraint effort_target_has_a_type check ((effort_type is null) = (effort_target is null)),
  foreign key (program_exercise_id, user_id)
    references public.program_exercises (id, user_id) on delete cascade
);
create index on public.program_sets (program_exercise_id);
select private.protect_owned_table('public.program_sets');

-- What was done ----------------------------------------------------------------------------------
-- Names, load types and prescriptions are copied from the plan when a session starts, so editing
-- the plan never changes the past.

create table public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Where it was started from. Only used to find the plan again.
  program_workout_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  status text not null default 'active' check (status in ('active', 'completed', 'discarded')),
  started_at timestamptz not null,
  finished_at timestamptz,
  -- The day it counts for, fixed when it starts. Never recalculated when the time zone changes.
  local_date date not null,
  time_zone text not null check (char_length(time_zone) <= 64 and time_zone ~ '^[A-Za-z0-9_+/-]+$'),
  rest_started_at timestamptz,
  rest_ends_at timestamptz,
  notes text check (char_length(notes) <= 4000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  constraint closed_sessions_have_an_end check ((status = 'active') = (finished_at is null)),
  foreign key (program_workout_id, user_id)
    references public.program_workouts (id, user_id) deferrable initially deferred
);
create index on public.sessions (user_id, local_date);
create index on public.sessions (program_workout_id);
select private.protect_owned_table('public.sessions');

create table public.session_exercises (
  id uuid primary key,
  user_id uuid not null,
  session_id uuid not null,
  exercise_id uuid not null references public.exercises (id) deferrable initially deferred,
  position integer not null check (position >= 0),
  exercise_name text not null check (char_length(btrim(exercise_name)) between 1 and 120),
  load_type text not null check (
    load_type in ('total', 'per_hand', 'bodyweight', 'bodyweight_added', 'assisted')
  ),
  superset_group smallint check (superset_group >= 1),
  rest_seconds integer check (rest_seconds between 0 and 3600),
  notes text check (char_length(notes) <= 2000),
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, session_id, user_id),
  foreign key (session_id, user_id) references public.sessions (id, user_id) on delete cascade
);
create index on public.session_exercises (session_id);
create index on public.session_exercises (exercise_id);
select private.protect_owned_table('public.session_exercises');

create table public.session_sets (
  id uuid primary key,
  user_id uuid not null,
  session_id uuid not null,
  session_exercise_id uuid not null,
  position integer not null check (position >= 0),
  kind text not null default 'working' check (kind in ('warmup', 'working')),
  -- What the plan asked for.
  rep_min integer check (rep_min between 1 and 1000),
  rep_max integer check (rep_max between 1 and 1000),
  target_load_kg numeric(9, 5) check (target_load_kg >= 0),
  effort_type text check (effort_type in ('rpe', 'rir')),
  effort_target numeric(3, 1) check (effort_target between 0 and 10),
  -- What was done.
  status text not null default 'planned' check (status in ('planned', 'completed', 'skipped')),
  load_kg numeric(9, 5) check (load_kg >= 0),
  reps integer check (reps between 0 and 1000),
  effort numeric(3, 1) check (effort between 0 and 10),
  completed_at timestamptz,
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint completed_sets_have_reps check (status <> 'completed' or reps is not null),
  constraint completed_sets_have_a_time check ((status = 'completed') = (completed_at is not null)),
  -- The set, its exercise and its session must all belong together and to the same person.
  foreign key (session_exercise_id, session_id, user_id)
    references public.session_exercises (id, session_id, user_id) on delete cascade
);
create index on public.session_sets (session_exercise_id);
create index on public.session_sets (session_id);
select private.protect_owned_table('public.session_sets');

-- A custom exercise belongs to one person. These add to the ownership rules, so both must pass.
create policy "Use built-in or own exercises" on public.program_exercises
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.exercises e where e.id = exercise_id));
create policy "Keep built-in or own exercises" on public.program_exercises
  as restrictive for update to authenticated
  with check (exists (select 1 from public.exercises e where e.id = exercise_id));
create policy "Use built-in or own exercises" on public.session_exercises
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.exercises e where e.id = exercise_id));
create policy "Keep built-in or own exercises" on public.session_exercises
  as restrictive for update to authenticated
  with check (exists (select 1 from public.exercises e where e.id = exercise_id));
