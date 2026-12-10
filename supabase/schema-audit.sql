-- Read-only catalog comparison and ownership preflight. No account data is returned.
select 'columns' as area, table_name as object, jsonb_agg(jsonb_build_array(column_name,udt_name,is_nullable,column_default) order by ordinal_position) as details from information_schema.columns where table_schema='public' group by table_name
union all select 'constraints',conrelid::regclass::text,jsonb_agg(jsonb_build_array(conname,pg_get_constraintdef(oid)) order by conname) from pg_constraint where connamespace='public'::regnamespace group by conrelid
union all select 'tables',c.relname,jsonb_build_array(c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner),c.relacl) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
union all select 'indexes',tablename,jsonb_agg(indexdef order by indexname) from pg_indexes where schemaname='public' group by tablename
union all select 'triggers',tgrelid::regclass::text,jsonb_agg(jsonb_build_array(tgenabled,pg_get_triggerdef(t.oid)) order by tgname) from pg_trigger t join pg_class c on c.oid=tgrelid where not tgisinternal and (c.relnamespace='public'::regnamespace or tgrelid='auth.users'::regclass) group by tgrelid
union all select 'functions',p.oid::regprocedure::text,jsonb_build_array(pg_get_userbyid(proowner),proacl,pg_get_functiondef(p.oid)) from pg_proc p where pronamespace in ('public'::regnamespace, to_regnamespace('tutorama_private')) and prokind='f'
union all select 'policies',tablename,jsonb_agg(to_jsonb(p) - 'schemaname' - 'tablename' order by policyname) from pg_policies p where schemaname='public' group by tablename
union all select 'column grants',attrelid::regclass::text,jsonb_agg(jsonb_build_array(attname,attacl) order by attname) from pg_attribute where attrelid in (select oid from pg_class where relnamespace='public'::regnamespace) and attacl is not null group by attrelid
union all select 'extensions','pgcrypto',coalesce(jsonb_agg(extversion),'[]') from pg_extension where extname='pgcrypto'
union all select 'migration history','schema_migrations',to_jsonb(to_regclass('supabase_migrations.schema_migrations')::text)
order by 1,2;

select
  (select count(*) from public.profiles where role='admin') as admins,
  (select count(*) from auth.users u left join public.profiles p on p.id=u.id where p.id is null) as missing_profiles,
  (select count(*) from public.tuitions t join public.student_profiles s on s.id=t.student_id where t.parent_id<>s.parent_id) as tuition_mismatches,
  (select count(*) from public.classes c join public.tuitions t on t.id=c.tuition_id where (c.student_id,c.parent_id)<>(t.student_id,t.parent_id)) as class_mismatches,
  (select count(*) from public.payments p left join public.student_profiles s on s.id=p.student_id left join public.tuitions t on t.id=p.tuition_id left join public.classes c on c.id=p.class_id where p.parent_id<>s.parent_id or p.parent_id<>t.parent_id or p.parent_id<>c.parent_id) as payment_mismatches;
