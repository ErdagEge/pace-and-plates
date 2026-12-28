-- Shows whether two databases have the same structure and the same access rules. Run it in the
-- local database and in the online one: every line has to be the same. It reads no personal data.
-- To see what differs, end it with: select * from facts where kind = '...' order by fact;

with
ours as (
  select oid from pg_namespace where nspname in ('public', 'private')
),
relations as (
  select oid, oid::regclass::text as name, relkind, relrowsecurity, relacl
  from pg_class where relnamespace in (select oid from ours) and relkind in ('r', 'v', 'm', 'p', 'f', 'S')
),
functions as (
  select oid, oid::regprocedure::text as name, proacl
  from pg_proc where pronamespace in (select oid from ours)
),
-- What visitors, signed-in people and everyone may do. A missing list means the default, in which
-- everyone may run a function.
rights as (
  select 'schema ' || nspname as target, nspacl as acl from pg_namespace where oid in (select oid from ours)
  union all
  select 'relation ' || name, relacl from relations
  union all
  select 'column ' || name || '.' || attname, attacl from relations join pg_attribute on attrelid = oid
    where attacl is not null
  union all
  select 'function ' || name, coalesce(proacl, acldefault('f', 'postgres'::regrole)) from functions
),
facts (kind, fact) as (
  select 'relations', concat_ws(' ', name, relkind, 'row security', relrowsecurity) from relations
  union all
  select 'columns', concat_ws(' ', name, attname, format_type(atttypid, atttypmod), attnotnull, pg_get_expr(adbin, adrelid))
    from relations join pg_attribute on attrelid = oid
    left join pg_attrdef on adrelid = attrelid and adnum = attnum
    where attnum > 0 and not attisdropped
  union all
  select 'constraints', concat_ws(' ', conrelid::regclass, conname, pg_get_constraintdef(oid))
    from pg_constraint where connamespace in (select oid from ours)
  union all
  select 'indexes', pg_get_indexdef(indexrelid)
    from pg_index where indrelid in (select oid from relations)
  union all
  select 'policies', concat_ws(' ', tablename, policyname, permissive, roles, cmd, qual, with_check)
    from pg_policies where schemaname in ('public', 'private')
  union all
  select 'functions', pg_get_functiondef(oid) from functions
  union all
  select 'triggers', concat_ws(' ', pg_get_triggerdef(oid), tgenabled)
    from pg_trigger where tgfoid in (select oid from functions) and not tgisinternal
  union all
  select 'rights', concat_ws(' ', target, coalesce(rolname, 'everyone'), privilege_type, is_grantable)
    from rights cross join lateral aclexplode(acl) left join pg_roles on pg_roles.oid = grantee
    where grantee = 0 or rolname in ('anon', 'authenticated')
  union all
  select 'built-in exercises', to_jsonb(e) - array['rev', 'created_at', 'updated_at'] #>> '{}'
    from public.exercises e where user_id is null
)
select kind, count(*) as facts, md5(string_agg(fact, e'\n' order by fact collate "C")) as fingerprint
from facts group by kind order by kind;
