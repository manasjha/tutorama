begin;

-- Restore the fallback used by the existing OAuth profile synchronisation.
drop policy if exists "profiles insert own parent" on public.profiles;
create policy "profiles insert own parent" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()) and role = 'parent');

-- Retain the signature used by existing RLS policies and limit it to the caller.
create or replace function public.is_admin(user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = user_id and id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke execute on function public.is_admin(uuid) from public, anon, service_role;
grant execute on function public.is_admin(uuid) to authenticated;

-- Role changes require the trusted SQL operator. App admins can still use
-- the existing RLS administrative policies and edit ordinary profile fields.
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
begin
  if old.role is distinct from new.role and current_user <> 'postgres' then
    raise insufficient_privilege using message = 'Profile role changes require the database operator.';
  end if;
  return new;
end;
$$;

alter function public.handle_new_user() set search_path = '';
alter function public.set_updated_at() set search_path = '';
revoke execute on function public.handle_new_user(),
  public.prevent_profile_role_escalation(), public.set_updated_at()
  from public, anon, authenticated, service_role;

revoke all privileges on table public.profiles, public.student_profiles,
  public.tutors, public.tuitions, public.topics, public.classes,
  public.class_content, public.payments, public.events
  from public, anon, authenticated;

grant select on table public.profiles, public.student_profiles, public.tutors,
  public.tuitions, public.topics, public.classes, public.class_content,
  public.payments, public.events to authenticated;
grant insert (id, email, phone, display_name, avatar_url, onboarding_status,
  last_login_at, role, created_at, updated_at) on public.profiles to authenticated;
grant update (email, phone, display_name, avatar_url, onboarding_status,
  last_login_at, updated_at) on public.profiles to authenticated;
grant insert, update on table public.student_profiles, public.tuitions,
  public.classes, public.payments to authenticated;
grant delete on public.student_profiles to authenticated;
grant insert, update, delete on table public.tutors, public.topics,
  public.class_content to authenticated;
grant insert on public.events to authenticated;

-- Student deletes can cascade into existing classes and tuitions. Reserve
-- them for admins while booking and lifecycle management are out of scope.
alter policy "student profiles parent delete" on public.student_profiles
  using ((select public.is_admin(auth.uid())));
alter policy "tuitions parent insert" on public.tuitions
  with check ((select public.is_admin(auth.uid())) and exists (
    select 1 from public.student_profiles s
    where s.id = tuitions.student_id and s.parent_id = tuitions.parent_id
  ));
alter policy "tuitions parent update" on public.tuitions
  using ((select public.is_admin(auth.uid())))
  with check ((select public.is_admin(auth.uid())) and exists (
    select 1 from public.student_profiles s
    where s.id = tuitions.student_id and s.parent_id = tuitions.parent_id
  ));

alter policy "classes parent insert" on public.classes
  with check ((select public.is_admin(auth.uid())) and exists (
    select 1 from public.tuitions t
    join public.student_profiles s on s.id = t.student_id
    where t.id = classes.tuition_id and t.student_id = classes.student_id
      and t.parent_id = classes.parent_id and s.parent_id = classes.parent_id
  ));
alter policy "classes parent update" on public.classes
  using ((select public.is_admin(auth.uid())))
  with check ((select public.is_admin(auth.uid())) and exists (
    select 1 from public.tuitions t
    join public.student_profiles s on s.id = t.student_id
    where t.id = classes.tuition_id and t.student_id = classes.student_id
      and t.parent_id = classes.parent_id and s.parent_id = classes.parent_id
  ));

alter policy "payments parent insert" on public.payments
  with check ((select public.is_admin(auth.uid())));
-- The existing payments admin update policy already restricts changes to admins.

commit;
