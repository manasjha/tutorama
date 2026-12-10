begin;

set local lock_timeout = '5s';

lock table public.student_profiles in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.student_profiles group by parent_id having count(*) > 1) then
    raise exception 'Resolve duplicate student profiles before applying this migration';
  end if;
end;
$$;

alter table public.student_profiles
  add constraint student_profiles_parent_key unique (parent_id),
  add column learning_goals text[] not null default '{}',
  add column learning_context text check (char_length(learning_context) <= 1000),
  add column first_class_offer_status text not null default 'eligible'
    check (first_class_offer_status in ('eligible', 'used', 'restored')),
  add column first_class_offer_used_at timestamptz,
  add column first_class_offer_restored_at timestamptz;

revoke insert (parent_id, student_name, grade, board, city, service_area),
       update (student_name, grade, board, city, service_area)
on public.student_profiles from public, anon, authenticated;

create table public.student_subject_preferences (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(id) on delete cascade,
  subject text not null check (subject in ('Maths', 'Science', 'SST', 'Debate & Communication Skills')),
  current_expertise text not null check (current_expertise in ('foundation_support', 'developing', 'grade_level', 'strong')),
  desired_challenge text not null check (desired_challenge in ('foundation', 'balanced', 'stretch')),
  is_preferred boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, subject)
);

create table public.pricing_config (
  id uuid primary key default gen_random_uuid(),
  regular_price_paise integer not null check (regular_price_paise >= 0),
  first_class_discount_paise integer not null check (first_class_discount_paise between 0 and regular_price_paise),
  currency text not null check (currency = 'INR'),
  duration_minutes integer not null check (duration_minutes > 0),
  is_active boolean not null default true,
  effective_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pricing_config_effective_idx on public.pricing_config (effective_at desc) where is_active;
insert into public.pricing_config (regular_price_paise, first_class_discount_paise, currency, duration_minutes)
values (39900, 20000, 'INR', 50);

create table public.support_requests (
  id uuid primary key,
  account_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid,
  class_id uuid,
  category text not null check (category in ('booking', 'tutor_matching', 'class_issue', 'payment', 'progress', 'other')),
  message text not null check (char_length(message) between 10 and 2000),
  preferred_response_channel text not null check (preferred_response_channel in ('call', 'whatsapp', 'email')),
  contact_phone text,
  contact_email text,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, account_id) references public.student_profiles (id, parent_id) on delete set null (student_id),
  foreign key (class_id, account_id) references public.classes (id, parent_id) on delete set null (class_id),
  check (
    (preferred_response_channel = 'email' and contact_email is not null and contact_phone is null)
    or (preferred_response_channel in ('call', 'whatsapp') and contact_email is null
        and contact_phone is not null and contact_phone ~ '^\+?[0-9]{10,15}$')
  )
);
create index support_requests_account_idx on public.support_requests (account_id);
create index support_requests_created_idx on public.support_requests (created_at desc, id desc);

create trigger student_subject_preferences_updated before update on public.student_subject_preferences
for each row execute function tutorama_private.set_updated_at();
create trigger pricing_config_updated before update on public.pricing_config
for each row execute function tutorama_private.set_updated_at();
create trigger support_requests_updated before update on public.support_requests
for each row execute function tutorama_private.set_updated_at();

alter table public.student_subject_preferences enable row level security;
alter table public.pricing_config enable row level security;
alter table public.support_requests enable row level security;
revoke all on public.student_subject_preferences, public.pricing_config, public.support_requests from public, anon, authenticated;
grant select on public.student_subject_preferences, public.pricing_config, public.support_requests to authenticated;
grant all on public.student_subject_preferences, public.pricing_config, public.support_requests to service_role;

create policy preferences_owner_read on public.student_subject_preferences for select to authenticated
using (exists (select 1 from public.student_profiles s where s.id = student_id and s.parent_id = (select auth.uid())));
create policy pricing_active_read on public.pricing_config for select to authenticated
using (is_active and effective_at <= now());
create policy support_owner_or_admin_read on public.support_requests for select to authenticated
using (account_id = (select auth.uid()) or (select tutorama_private.is_admin(auth.uid())));

create function tutorama_private.valid_student_details(student_name text, grade text, board text)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(char_length(regexp_replace(student_name, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 2 and 80
    and regexp_replace(grade, '^Class ', '') in ('6', '7', '8', '9', '10')
    and board in ('CBSE', 'ICSE', 'Karnataka State Board', 'Other'), false)
$$;

create function tutorama_private.valid_learning_goals(goals text[])
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(cardinality(goals) between 1 and 7 and goals <@ array[
    'Strengthen fundamentals', 'Improve school performance', 'Prepare for tests and exams',
    'Build problem-solving confidence', 'Revise the current syllabus',
    'Get help with difficult concepts', 'Develop advanced subject understanding'
  ], false)
$$;

create function tutorama_private.save_learning_profile(save_mode text, payload jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  account_status text;
  student public.student_profiles%rowtype;
  is_complete boolean;
  name_input text := regexp_replace(payload->>'student_name', '^[[:space:]]+|[[:space:]]+$', '', 'g');
  goals text[];
  context_input text := nullif(btrim(payload->>'learning_context'), '');
begin
  if account is null or save_mode is null or save_mode not in ('1', '2', '3', 'edit') then
    raise insufficient_privilege;
  end if;

  -- All saves for an account serialize on its profile row, including the first insert.
  select onboarding_status into account_status from public.profiles where id = account for update;
  if not found then raise insufficient_privilege; end if;
  select * into student from public.student_profiles where parent_id = account for update;

  is_complete := coalesce(account_status = 'completed' and student.onboarding_status = 'completed', false)
    and tutorama_private.valid_student_details(student.student_name, student.grade, student.board)
    and tutorama_private.valid_learning_goals(student.learning_goals)
    and exists (select 1 from public.student_subject_preferences where student_id = student.id and is_preferred);

  if save_mode = 'edit' and not is_complete then raise insufficient_privilege; end if;
  if save_mode <> 'edit' and is_complete then return false; end if;

  if save_mode in ('1', 'edit') then
    if not tutorama_private.valid_student_details(name_input, payload->>'grade', payload->>'board') then
      raise exception 'Invalid student details' using errcode = '22023';
    end if;
    insert into public.student_profiles (parent_id, student_name, grade, board, onboarding_status)
    values (account, name_input, regexp_replace(payload->>'grade', '^Class ', ''), payload->>'board', 'in_progress')
    on conflict (parent_id) do update set student_name = excluded.student_name,
      grade = excluded.grade, board = excluded.board
    returning * into student;
  end if;

  if not tutorama_private.valid_student_details(student.student_name, student.grade, student.board) then
    raise exception 'Student details required' using errcode = '22023';
  end if;

  if save_mode in ('2', 'edit') then
    if jsonb_typeof(payload->'subjects') is distinct from 'array' then
      raise exception 'Subjects required' using errcode = '22023';
    end if;
    if jsonb_array_length(payload->'subjects') not between 1 and 4 then
      raise exception 'Invalid subject count' using errcode = '22023';
    end if;

    delete from public.student_subject_preferences p where p.student_id = student.id
      and not exists (select 1 from jsonb_array_elements(payload->'subjects') entry where entry->>'subject' = p.subject);
    insert into public.student_subject_preferences (student_id, subject, current_expertise, desired_challenge)
    select student.id, entry.subject, entry.current_expertise, entry.desired_challenge
    from jsonb_to_recordset(payload->'subjects') as entry(subject text, current_expertise text, desired_challenge text)
    on conflict (student_id, subject) do update set current_expertise = excluded.current_expertise,
      desired_challenge = excluded.desired_challenge, is_preferred = true;
  end if;

  if save_mode in ('3', 'edit') then
    if jsonb_typeof(payload->'learning_goals') is distinct from 'array' then
      raise exception 'Learning goals required' using errcode = '22023';
    end if;
    select array(select jsonb_array_elements_text(payload->'learning_goals')) into goals;
    if not tutorama_private.valid_learning_goals(goals) or char_length(context_input) > 1000
      or not exists (select 1 from public.student_subject_preferences where student_id = student.id and is_preferred) then
      raise exception 'Incomplete learning profile' using errcode = '22023';
    end if;

    update public.student_profiles set learning_goals = goals, learning_context = context_input,
      onboarding_status = 'completed' where id = student.id;
    update public.profiles set onboarding_status = 'completed' where id = account and onboarding_status <> 'completed';
  else
    update public.student_profiles set onboarding_status = 'in_progress' where id = student.id and onboarding_status <> 'in_progress';
    update public.profiles set onboarding_status = 'in_progress' where id = account and onboarding_status <> 'in_progress';
  end if;
  return true;
end;
$$;

create function public.save_learning_profile(save_mode text, payload jsonb)
returns boolean language sql security invoker set search_path = ''
as $$ select tutorama_private.save_learning_profile(save_mode, payload) $$;

create function tutorama_private.submit_support_request(request_id uuid, request_category text, request_message text, response_channel text, callback_phone text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  verified_email text;
  linked_student uuid;
  saved_phone text;
begin
  if account is null or request_id is null then raise insufficient_privilege; end if;
  if exists (select 1 from public.support_requests where id = request_id and account_id = account) then
    return false;
  end if;
  select phone into saved_phone from public.profiles where id = account;
  if not found then raise insufficient_privilege; end if;
  select id into linked_student from public.student_profiles where parent_id = account;
  if response_channel = 'email' then
    select email into verified_email from auth.users where id = account and email_confirmed_at is not null;
  end if;
  insert into public.support_requests (id, account_id, student_id, category, message, preferred_response_channel, contact_phone, contact_email)
  values (request_id, account, linked_student, request_category,
    regexp_replace(request_message, '^[[:space:]]+|[[:space:]]+$', '', 'g'), response_channel,
    case when response_channel in ('call', 'whatsapp') then regexp_replace(coalesce(nullif(btrim(callback_phone), ''), saved_phone), '[ ()-]', '', 'g') end,
    verified_email)
  on conflict (id) do nothing;
  if found then return true; end if;
  if exists (select 1 from public.support_requests where id = request_id and account_id = account) then
    return false;
  end if;
  raise insufficient_privilege;
end;
$$;

create function public.submit_support_request(request_id uuid, request_category text, request_message text, response_channel text, callback_phone text)
returns boolean language sql security invoker set search_path = ''
as $$ select tutorama_private.submit_support_request(request_id, request_category, request_message, response_channel, callback_phone) $$;

revoke all on function tutorama_private.valid_student_details(text,text,text),
  tutorama_private.valid_learning_goals(text[]),
  tutorama_private.save_learning_profile(text,jsonb), public.save_learning_profile(text,jsonb),
  tutorama_private.submit_support_request(uuid,text,text,text,text), public.submit_support_request(uuid,text,text,text,text)
from public, anon, authenticated, service_role;
grant execute on function tutorama_private.save_learning_profile(text,jsonb), public.save_learning_profile(text,jsonb),
  tutorama_private.submit_support_request(uuid,text,text,text,text), public.submit_support_request(uuid,text,text,text,text)
to authenticated;

commit;
