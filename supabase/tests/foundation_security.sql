-- Run as postgres against a disposable, migrated PostgreSQL/Supabase database.
begin;

create function pg_temp.assert_true(result boolean, description text)
returns void language plpgsql as $$
begin
  if result is distinct from true then
    raise exception 'Assertion failed: %', description;
  end if;
end;
$$;

create function pg_temp.expect_denied(statement text, expected_state text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected denied statement: %', statement;
exception when others then
  if sqlstate <> expected_state then raise; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a4000000-0000-0000-0000-000000000001', 'foundation-parent@example.test', '{"role":"admin"}'),
  ('a4000000-0000-0000-0000-000000000002', 'foundation-other@example.test', '{}'),
  ('a4000000-0000-0000-0000-000000000003', 'foundation-admin@example.test', '{}'),
  ('a4000000-0000-0000-0000-000000000004', 'foundation-repair@example.test', '{}'),
  ('a4000000-0000-0000-0000-000000000005', 'foundation-other-repair@example.test', '{}');

select pg_temp.assert_true(
  (select role = 'parent' from public.profiles where id = 'a4000000-0000-0000-0000-000000000001'),
  'auth trigger ignores role metadata');
update public.profiles set role = 'admin' where id = 'a4000000-0000-0000-0000-000000000003';
delete from public.profiles where id in (
  'a4000000-0000-0000-0000-000000000004', 'a4000000-0000-0000-0000-000000000005'
);

insert into public.student_profiles (id, parent_id, student_name, grade) values
  ('a4100000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Student A', '6'),
  ('a4100000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000002', 'Student B', '6');

set local role service_role;
insert into public.tuitions (id, student_id, parent_id, subject, grade_snapshot)
values ('a4200000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000001',
        'a4000000-0000-0000-0000-000000000001', 'Maths', '6');
select pg_temp.expect_denied($sql$
  insert into public.tuitions (student_id, parent_id, subject, grade_snapshot)
  values ('a4100000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000001', 'Maths', '6')
$sql$, '23503');
insert into public.classes (id, tuition_id, student_id, parent_id, subject_snapshot, grade_snapshot)
values ('a4300000-0000-0000-0000-000000000001', 'a4200000-0000-0000-0000-000000000001',
        'a4100000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Maths', '6');
select pg_temp.expect_denied($sql$
  update public.classes set student_id = 'a4100000-0000-0000-0000-000000000002'
  where id = 'a4300000-0000-0000-0000-000000000001'
$sql$, '23503');
insert into public.payments (parent_id, class_id, amount_in_paise)
values ('a4000000-0000-0000-0000-000000000001', 'a4300000-0000-0000-0000-000000000001', 120000);
select pg_temp.expect_denied($sql$
  insert into public.payments (parent_id, class_id, amount_in_paise)
  values ('a4000000-0000-0000-0000-000000000002', 'a4300000-0000-0000-0000-000000000001', 120000)
$sql$, '23503');
select pg_temp.expect_denied('update public.profiles set role = ''admin'' where role = ''parent''', '42501');
insert into public.class_content (class_id, pre_class_notes)
values ('a4300000-0000-0000-0000-000000000001', 'Draft');
insert into public.tutors (full_name, notes) values ('Test tutor', 'Private');
reset role;

set local role anon;
select pg_temp.expect_denied('select * from public.profiles', '42501');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000004', true);
select pg_temp.expect_denied($sql$
  insert into public.profiles (id) values ('a4000000-0000-0000-0000-000000000005')
$sql$, '42501');
select pg_temp.expect_denied($sql$
  insert into public.profiles (id, role) values ('a4000000-0000-0000-0000-000000000004', 'admin')
$sql$, '42501');
insert into public.profiles (id, display_name)
values ('a4000000-0000-0000-0000-000000000004', 'Repaired parent');
select pg_temp.assert_true(
  (select role = 'parent' and onboarding_status = 'not_started' from public.profiles),
  'profile repair uses safe defaults');

select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000001', true);
select pg_temp.assert_true((select count(*) = 1 from public.profiles), 'own profile only');
select pg_temp.assert_true((select count(*) = 1 from public.student_profiles), 'own student only');
update public.profiles set display_name = 'Updated';
do $$
begin
  if to_regprocedure('public.save_learning_profile(text,jsonb)') is null then
    update public.student_profiles set grade = '7';
    perform pg_temp.assert_true((select grade = '7' from public.student_profiles), 'own student update on PRD 4.0');
  else
    perform pg_temp.expect_denied('update public.student_profiles set grade = ''7''', '42501');
  end if;
end;
$$;
select pg_temp.expect_denied('update public.profiles set role = ''admin''', '42501');
select pg_temp.expect_denied('update public.profiles set onboarding_status = ''completed''', '42501');
select pg_temp.expect_denied('update public.student_profiles set parent_id = gen_random_uuid()', '42501');
select pg_temp.expect_denied('update public.tuitions set status = ''active'', tutor_id = null', '42501');
select pg_temp.expect_denied('update public.classes set payment_status = ''completed'', status = ''class_completed'', tutor_id = null', '42501');
select pg_temp.expect_denied('insert into public.classes default values', '42501');
select pg_temp.expect_denied('update public.payments set status = ''completed'', amount_in_paise = 1, provider_payment_id = ''fake''', '42501');
select pg_temp.expect_denied($sql$
  insert into public.payments (parent_id, amount_in_paise, status)
  values ('a4000000-0000-0000-0000-000000000001', 1, 'completed')
$sql$, '42501');
select pg_temp.expect_denied('select tutorama_private.handle_new_user()', '42501');
select pg_temp.assert_true(not tutorama_private.is_admin('a4000000-0000-0000-0000-000000000003'), 'cannot probe another account role');
select pg_temp.assert_true((select count(*) = 0 from public.tutors), 'private tutors hidden');
select pg_temp.assert_true((select count(*) = 0 from public.class_content), 'draft content hidden');
select pg_temp.assert_true((select count(*) = 1 from public.classes), 'own class readable');
select pg_temp.assert_true((select count(*) = 1 from public.payments), 'own payment readable');
insert into public.events (user_id, event_name) values (auth.uid(), 'test_event');
select pg_temp.expect_denied($sql$
  insert into public.events (user_id, event_name) values ('a4000000-0000-0000-0000-000000000002', 'test_event')
$sql$, '42501');
select pg_temp.assert_true((select count(*) = 0 from public.events), 'events restricted to operations');

select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000002', true);
select pg_temp.assert_true((select count(*) = 0 from public.tuitions), 'other tuition hidden');
select pg_temp.assert_true((select count(*) = 0 from public.classes), 'other class hidden');
select pg_temp.assert_true((select count(*) = 0 from public.payments), 'other payment hidden');
with updated as (
  update public.profiles set display_name = 'Forbidden'
  where id = 'a4000000-0000-0000-0000-000000000001' returning id
)
select pg_temp.assert_true((select count(*) = 0 from updated), 'other profile cannot be updated');

select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000003', true);
select pg_temp.assert_true(tutorama_private.is_admin(auth.uid()), 'provisioned admin recognized');
select pg_temp.assert_true((select count(*) > 0 from public.tutors), 'admin can see private tutor');
update public.class_content set parent_visible = true
where class_id = 'a4300000-0000-0000-0000-000000000001';

select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000001', true);
select pg_temp.assert_true((select count(*) = 1 from public.class_content), 'published own content readable');
select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000002', true);
select pg_temp.assert_true((select count(*) = 0 from public.class_content), 'published content hidden from other family');

rollback;
