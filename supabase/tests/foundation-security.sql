-- Run as postgres against a local/disposable database with migration 0004 applied.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-000000000001', 'prd4-parent-a@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'prd4-parent-b@example.test'),
  ('00000000-0000-4000-8000-000000000003', 'prd4-founder@example.test');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000003';

insert into public.student_profiles (id, parent_id, student_name, grade)
values ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Fixture', '5');
insert into public.tuitions (id, student_id, parent_id, subject, grade_snapshot)
values ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000011',
        '00000000-0000-4000-8000-000000000001', 'Maths', '5');
insert into public.classes (id, tuition_id, student_id, parent_id, subject_snapshot, grade_snapshot)
values ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000021',
        '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001',
        'Maths', '5');
insert into public.payments (parent_id, class_id, amount_in_paise)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000031', 10000);
-- Simulate a missing profile for the OAuth fallback.
delete from public.profiles where id = '00000000-0000-4000-8000-000000000002';

set local role anon;
do $$
begin
  if has_table_privilege('public.profiles', 'SELECT')
    or has_table_privilege('public.classes', 'INSERT')
    or has_function_privilege('public.is_admin(uuid)', 'EXECUTE') then
    raise exception 'Anonymous role retains an unexpected grant';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare
  self uuid := auth.uid();
begin
  if public.is_admin('00000000-0000-4000-8000-000000000003')
    or exists (select 1 from public.profiles)
    or exists (select 1 from public.student_profiles)
    or exists (select 1 from public.tuitions)
    or exists (select 1 from public.classes)
    or exists (select 1 from public.payments) then
    raise exception 'Cross-account rows or role leaked';
  end if;

  begin
    insert into public.profiles (id, role) values (self, 'admin');
    raise exception 'Self-insert granted admin';
  exception when insufficient_privilege then null;
  end;
  insert into public.profiles (id, role, avatar_url, last_login_at, onboarding_status)
  values (self, 'parent', null, now(), 'not_started');

  update public.profiles set display_name = 'Parent B' where id = self;
  if not found then raise exception 'Own profile update failed'; end if;
  update public.profiles set display_name = 'Wrong parent' where id <> self;
  if found then raise exception 'Cross-account update succeeded'; end if;

  begin
    update public.profiles set role = 'admin' where id = self;
    raise exception 'Parent could change role';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  if not exists (select 1 from public.classes) or not exists (select 1 from public.payments) then
    raise exception 'Parent lost read access to own class or payment';
  end if;

  update public.classes set status = 'class_completed', payment_status = 'completed',
                            scheduled_start_at = now();
  if found then raise exception 'Parent modified protected class fields'; end if;
  update public.tuitions set status = 'active';
  if found then raise exception 'Parent modified tuition lifecycle'; end if;
  delete from public.student_profiles;
  if found then raise exception 'Parent could cascade-delete classes'; end if;
  update public.payments set amount_in_paise = 0, status = 'completed';
  if found then raise exception 'Parent modified payment state'; end if;

  begin
    insert into public.classes (tuition_id, student_id, parent_id, subject_snapshot,
                                grade_snapshot, status, payment_status)
    values ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000011',
            auth.uid(), 'Maths', '5', 'class_scheduled', 'completed');
    raise exception 'Parent could create a class with protected fields';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.payments (parent_id, amount_in_paise, status)
    values (auth.uid(), 0, 'completed');
    raise exception 'Parent could create a payment with an arbitrary amount and status';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
do $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Admin lookup failed'; end if;
  update public.classes set status = 'class_scheduled';
  if not found then raise exception 'Admin class update blocked'; end if;
  update public.payments set status = 'completed';
  if not found then raise exception 'Admin payment update blocked'; end if;
  begin
    update public.profiles set role = 'admin' where role = 'parent';
    raise exception 'App admin could assign roles';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.classes set parent_id = '00000000-0000-4000-8000-000000000002';
    raise exception 'Class ownership could diverge from its tuition and student';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
rollback;
