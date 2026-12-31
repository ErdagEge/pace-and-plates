-- Sets can be added during a workout. Nobody planned them, so nothing is missing when they are not
-- done. It has to be recorded, because a planned set may have no reps and no load either.
alter table public.session_sets add column added boolean not null default false;
