-- Run as postgres on a disposable Supabase database after all migrations.
begin;

create function pg_temp.assert_true(result boolean, description text)
returns void language plpgsql as $$
begin
  if result is distinct from true then raise exception 'Assertion failed: %', description; end if;
end;
$$;

create function pg_temp.expect_error(statement text, expected_state text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected failure: %', statement;
exception when others then
  if sqlstate <> expected_state then raise; end if;
end;
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('a4100000-0000-0000-0000-000000000001', 'parent@example.test', now(), '{}'),
  ('a4100000-0000-0000-0000-000000000002', 'other@example.test', now(), '{}'),
  ('a4100000-0000-0000-0000-000000000003', 'founder@example.test', now(), '{}');
update public.profiles set role = 'admin' where email = 'founder@example.test';

set local role anon;
select pg_temp.expect_error('select * from public.pricing_config', '42501');
select pg_temp.expect_error($q$select public.save_learning_profile('1', '{}')$q$, '42501');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4100000-0000-0000-0000-000000000001', true);
select pg_temp.expect_error($q$
  select public.save_learning_profile('1', '{"student_name":"Éva Rao","grade":"11","board":"CBSE"}')
$q$, '22023');
select pg_temp.expect_error($q$select public.save_learning_profile('3', '{}')$q$, '22023');
select pg_temp.assert_true((select count(*) = 0 from public.student_profiles), 'invalid input leaves no student');

select public.save_learning_profile('1', '{"student_name":"  Éva Rao  ","grade":"6","board":"CBSE"}');
select public.save_learning_profile('1', '{"student_name":"Éva Rao","grade":"6","board":"CBSE"}');
select pg_temp.assert_true(
  (select count(*) = 1 and bool_and(student_name = 'Éva Rao' and onboarding_status = 'in_progress') from public.student_profiles),
  'Step 1 is persisted and retry-safe');
select pg_temp.assert_true((select onboarding_status = 'in_progress' from public.profiles), 'account is in progress');

select pg_temp.expect_error($q$
  select public.save_learning_profile('2', '{"subjects":[{"subject":"Mathematics","current_expertise":"invalid","desired_challenge":"foundation"}]}')
$q$, '23514');
select public.save_learning_profile('2', '{"subjects":[
  {"subject":"Mathematics","current_expertise":"foundation_support","desired_challenge":"foundation"},
  {"subject":"Debate & Communication Skills","current_expertise":"grade_level","desired_challenge":"stretch"}
]}');
select public.save_learning_profile('2', '{"subjects":[
  {"subject":"Debate & Communication Skills","current_expertise":"strong","desired_challenge":"balanced"}
]}');
select pg_temp.assert_true(
  (select count(*) = 1 and bool_and(subject = 'Debate & Communication Skills' and current_expertise = 'strong'
    and desired_challenge = 'balanced') from public.student_subject_preferences where is_preferred),
  'removed subjects become inactive and Debate-only preferences persist');

select pg_temp.expect_error($q$
  select public.save_learning_profile('3', '{"learning_goals":["Unknown"]}')
$q$, '22023');
select pg_temp.assert_true(
  (select onboarding_status = 'in_progress' from public.student_profiles)
  and (select onboarding_status = 'in_progress' from public.profiles), 'failed completion is atomic');
select public.save_learning_profile('3', '{"learning_goals":["Strengthen fundamentals","Improve school performance"],"learning_context":"Optional context"}');
select pg_temp.assert_true(
  not public.save_learning_profile('3', '{"learning_goals":["Get help with difficult concepts"]}'), 'completion retry is a no-op');
select pg_temp.assert_true(
  (select onboarding_status = 'completed' and first_class_offer_status = 'eligible'
    and learning_context = 'Optional context' from public.student_profiles)
  and (select onboarding_status = 'completed' from public.profiles), 'both statuses complete and offer eligible');
select pg_temp.assert_true(
  (select regular_price_paise - first_class_discount_paise = 19900 and duration_minutes = 50 from public.pricing_config),
  'configured price and duration');

reset role;
insert into public.tuitions (id, student_id, parent_id, subject, grade_snapshot)
select 'a4300000-0000-0000-0000-000000000001', id, parent_id, 'Maths', '6'
from public.student_profiles where parent_id = 'a4100000-0000-0000-0000-000000000001';
insert into public.classes (id, tuition_id, student_id, parent_id, subject_snapshot, grade_snapshot)
select 'a4400000-0000-0000-0000-000000000001', id, student_id, parent_id, subject, grade_snapshot
from public.tuitions where id = 'a4300000-0000-0000-0000-000000000001';
insert into public.payments (class_id, parent_id, amount_in_paise)
select id, parent_id, 39900 from public.classes where id = 'a4400000-0000-0000-0000-000000000001';
set local role authenticated;

select pg_temp.expect_error($q$
  select public.save_learning_profile('edit', '{
    "student_name":"Changed","grade":"8","board":"ICSE",
    "subjects":[{"subject":"Physics","current_expertise":"developing","desired_challenge":"balanced"}],
    "learning_goals":["Invalid"]
  }')
$q$, '22023');
select pg_temp.assert_true(
  (select student_name = 'Éva Rao' from public.student_profiles)
  and (select subject = 'Debate & Communication Skills' from public.student_subject_preferences where is_preferred),
  'failed edit rolls back details and preferences');
select public.save_learning_profile('edit', '{
  "student_name":"Éva R.","grade":"8","board":"ICSE",
  "subjects":[{"subject":"Physics","current_expertise":"developing","desired_challenge":"balanced"}],
  "learning_goals":["Get help with difficult concepts"]
}');
select pg_temp.assert_true(
  (select count(*) = 1 and bool_and(grade = '8' and onboarding_status = 'completed') from public.student_profiles),
  'profile edits preserve one completed student');
select pg_temp.assert_true(
  (select subject_snapshot = 'Maths' and grade_snapshot = '6' from public.classes)
  and (select amount_in_paise = 39900 from public.payments)
  and (select subject = 'Maths' and grade_snapshot = '6' from public.tuitions),
  'profile edits preserve historical snapshots');

select pg_temp.assert_true(public.submit_support_request('a4200000-0000-0000-0000-000000000001',
  'booking', 'Please help us book a class.', 'email', null), 'first submission succeeds');
select pg_temp.assert_true(not public.submit_support_request('a4200000-0000-0000-0000-000000000001',
  'booking', 'Please help us book a class.', 'email', null), 'support retry succeeds without inserting twice');
select pg_temp.assert_true((select count(*) = 1 and bool_and(contact_email = 'parent@example.test'
  and student_id is not null and class_id is null and status = 'new') from public.support_requests),
  'request uses verified account email and owned student');
select pg_temp.expect_error('update public.support_requests set status = ''closed''', '42501');
select pg_temp.expect_error('update public.pricing_config set regular_price_paise = 0', '42501');
select pg_temp.expect_error('update public.student_profiles set student_name = ''Changed''', '42501');
select pg_temp.expect_error('delete from public.student_subject_preferences', '42501');

select set_config('request.jwt.claim.sub', 'a4100000-0000-0000-0000-000000000002', true);
select pg_temp.assert_true((select count(*) = 0 from public.student_profiles)
  and (select count(*) = 0 from public.student_subject_preferences)
  and (select count(*) = 0 from public.support_requests), 'another family cannot read learning and support records');
select pg_temp.expect_error($q$
  select public.submit_support_request('a4200000-0000-0000-0000-000000000001', 'other', 'A duplicate id from another family.', 'email', null)
$q$, '42501');
select pg_temp.expect_error($q$
  select public.submit_support_request('a4200000-0000-0000-0000-000000000002', 'other', 'Contact us about a class.', 'call', 'invalid')
$q$, '23514');
select public.submit_support_request('a4200000-0000-0000-0000-000000000002',
  'other', 'Contact us about a class.', 'whatsapp', '+91 99999 99999');
select pg_temp.assert_true(
  (select student_id is null and contact_phone = '+919999999999' from public.support_requests),
  'pre-onboarding support and normalized callback number');

select set_config('request.jwt.claim.sub', 'a4100000-0000-0000-0000-000000000003', true);
select pg_temp.assert_true(
  (select count(*) = 2 from public.support_requests where id in (
    'a4200000-0000-0000-0000-000000000001', 'a4200000-0000-0000-0000-000000000002'
  )), 'founder can read both test requests before onboarding');
select pg_temp.expect_error('update public.support_requests set status = ''closed''', '42501');
reset role;

select pg_temp.expect_error($q$
  insert into public.student_profiles (parent_id, student_name, grade)
    values ('a4100000-0000-0000-0000-000000000001', 'Duplicate', '6')
$q$, '23505');

rollback;
