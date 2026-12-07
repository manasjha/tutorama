-- Read-only inventory for comparing a pre-existing database with 0001–0004.
begin read only;

select to_regclass('supabase_migrations.schema_migrations') as migration_history;
-- If migration_history exists, also run:
-- select version, name from supabase_migrations.schema_migrations order by version;

select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relacl as grants
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by 1;

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns where table_schema = 'public'
order by table_name, ordinal_position;

select conrelid::regclass as table_name, conname, convalidated, pg_get_constraintdef(oid)
from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2;

select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public' order by tablename, indexname;

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, policyname;

select p.oid::regprocedure as function_name, pg_get_userbyid(p.proowner) as owner,
       p.proacl as grants, pg_get_functiondef(p.oid) as definition
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
order by 1;

select tgrelid::regclass as table_name, tgenabled, pg_get_triggerdef(oid)
from pg_trigger where not tgisinternal
  and (tgrelid = 'auth.users'::regclass or tgrelid in (
    select oid from pg_class where relnamespace = 'public'::regnamespace
  ))
order by 1, 3;

select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and grantee in ('PUBLIC', 'anon', 'authenticated')
order by table_name, column_name, grantee, privilege_type;

select count(*) as admin_profiles from public.profiles where role = 'admin';
select count(*) as mismatched_tuitions
from public.tuitions t join public.student_profiles s on s.id = t.student_id
where t.parent_id <> s.parent_id;
select count(*) as mismatched_classes
from public.classes c
join public.tuitions t on t.id = c.tuition_id
join public.student_profiles s on s.id = c.student_id
where c.parent_id <> t.parent_id or c.parent_id <> s.parent_id or c.student_id <> t.student_id;
select count(*) as payments_with_mismatched_owner
from public.payments p
left join public.classes c on c.id = p.class_id
left join public.tuitions t on t.id = p.tuition_id
left join public.student_profiles s on s.id = p.student_id
where p.parent_id <> c.parent_id or p.parent_id <> t.parent_id or p.parent_id <> s.parent_id;

commit;
