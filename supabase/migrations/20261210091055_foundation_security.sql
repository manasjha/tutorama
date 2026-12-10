-- Apply after verifying and reconciling migrations 0001–0004.
-- The CLI runs this file transactionally. Keep the locks bounded on a live system.
set local lock_timeout = '5s';

revoke all privileges on table
  public.profiles, public.student_profiles, public.tutors, public.tuitions,
  public.topics, public.classes, public.class_content, public.payments, public.events
from public, anon, authenticated;

-- A table-level REVOKE leaves the separate column ACLs from 0004 in place.
revoke insert (id, email, phone, display_name, avatar_url, onboarding_status,
               last_login_at, role, created_at, updated_at),
       update (email, phone, display_name, avatar_url, onboarding_status,
               last_login_at, updated_at)
on public.profiles from public, anon, authenticated;

grant select on table
  public.profiles, public.student_profiles, public.tutors, public.tuitions,
  public.topics, public.classes, public.class_content, public.payments, public.events
to authenticated;

grant select, insert, update, delete on table
  public.profiles, public.student_profiles, public.tutors, public.tuitions,
  public.topics, public.classes, public.class_content, public.payments, public.events
to service_role;

-- Repair uses database defaults for role, onboarding status, and timestamps.
drop policy if exists "profiles insert own parent" on public.profiles;
create policy "profiles insert own parent" on public.profiles for insert to authenticated
with check (id = (select auth.uid()) and role = 'parent' and onboarding_status = 'not_started');

-- The updated_at trigger overwrites any supplied update timestamp. Keeping this
-- grant also allows the previous app build to sync existing profiles on rollback.
grant insert (id, email, phone, display_name, avatar_url, last_login_at),
      update (email, phone, display_name, avatar_url, last_login_at, updated_at)
on public.profiles to authenticated;

grant insert (parent_id, student_name, grade, board, city, service_area),
      update (student_name, grade, board, city, service_area)
on public.student_profiles to authenticated;

-- Student removal can cascade into managed records and belongs to trusted operations.
drop policy "student profiles parent delete" on public.student_profiles;

drop policy "tuitions parent insert" on public.tuitions;
drop policy "tuitions parent update" on public.tuitions;
drop policy "classes parent insert" on public.classes;
drop policy "classes parent update" on public.classes;
drop policy "payments parent insert" on public.payments;
drop policy "payments admin update" on public.payments;

-- Existing admin-only policies govern these managed catalog and content tables.
grant insert, update, delete on public.tutors, public.topics, public.class_content to authenticated;
alter table public.class_content alter column parent_visible set default false;

grant insert (user_id, anonymous_id, event_name, properties, page_path)
on public.events to authenticated;

-- Enforce ownership even for trusted writes. Preserve existing delete semantics.
alter table public.student_profiles
  add constraint student_profiles_id_parent_key unique (id, parent_id);
alter table public.tuitions
  add constraint tuitions_id_parent_key unique (id, parent_id),
  add constraint tuitions_id_student_parent_key unique (id, student_id, parent_id),
  add constraint tuitions_student_parent_fkey foreign key (student_id, parent_id)
    references public.student_profiles (id, parent_id) on delete cascade;
alter table public.classes
  add constraint classes_id_parent_key unique (id, parent_id),
  add constraint classes_tuition_student_parent_fkey foreign key (tuition_id, student_id, parent_id)
    references public.tuitions (id, student_id, parent_id) on delete cascade;
alter table public.payments
  add constraint payments_student_parent_fkey foreign key (student_id, parent_id)
    references public.student_profiles (id, parent_id) on delete set null (student_id),
  add constraint payments_tuition_parent_fkey foreign key (tuition_id, parent_id)
    references public.tuitions (id, parent_id) on delete set null (tuition_id),
  add constraint payments_class_parent_fkey foreign key (class_id, parent_id)
    references public.classes (id, parent_id) on delete set null (class_id);

-- Moving functions preserves their OIDs and the policy and trigger dependencies.
create schema tutorama_private;
revoke all on schema tutorama_private from public, anon, authenticated;
grant usage on schema tutorama_private to authenticated;

alter function public.set_updated_at() set schema tutorama_private;
alter function public.handle_new_user() set schema tutorama_private;
alter function public.is_admin(uuid) set schema tutorama_private;
alter function public.prevent_profile_role_escalation() set schema tutorama_private;

alter function tutorama_private.set_updated_at() set search_path = '';
alter function tutorama_private.handle_new_user() set search_path = '';

create or replace function tutorama_private.is_admin(user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select user_id = (select auth.uid()) and exists (
    select 1 from public.profiles where id = user_id and role = 'admin'
  );
$$;

-- current_user is the invoking SQL role. Use the database owner for explicit
-- founder provisioning and revocation. API clients have no UPDATE(role) grant.
create or replace function tutorama_private.prevent_profile_role_escalation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.role is distinct from new.role and current_user <> 'postgres' then
    raise exception 'Profile roles require a database owner operation.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function tutorama_private.set_updated_at(),
  tutorama_private.handle_new_user(), tutorama_private.is_admin(uuid),
  tutorama_private.prevent_profile_role_escalation()
from public, anon, authenticated, service_role;
grant execute on function tutorama_private.is_admin(uuid) to authenticated;
