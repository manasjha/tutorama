begin;

create table public.curriculum_versions (
  id uuid primary key default gen_random_uuid(),
  board text not null check (board in ('CBSE', 'ICSE')),
  academic_year text not null,
  source_name text not null,
  version_label text not null,
  is_current boolean not null default false,
  unique (board, version_label)
);
create unique index curriculum_current_board on public.curriculum_versions(board) where is_current;
alter table public.curriculum_versions enable row level security;
revoke all on public.curriculum_versions from public, anon, authenticated;
grant select on public.curriculum_versions to authenticated;
grant all on public.curriculum_versions to service_role;
create policy curriculum_current_read on public.curriculum_versions for select to authenticated using (is_current);

alter table public.topics
  add column curriculum_version_id uuid references public.curriculum_versions(id),
  add column external_topic_id text,
  add column source_id text,
  add column topic_group text,
  add column source_sequence integer,
  add column estimated_pages integer,
  add column sizing text,
  add column page_count_basis text,
  add column summary text,
  add column key_concepts text[],
  add column coverage_level text,
  add column difficulty_level text,
  add column self_practice_minutes integer,
  add unique (curriculum_version_id, external_topic_id),
  add constraint topics_catalogue_fields check (curriculum_version_id is null or (
    nullif(btrim(external_topic_id), '') is not null and nullif(btrim(source_id), '') is not null
    and nullif(btrim(page_count_basis), '') is not null and nullif(btrim(subject), '') is not null
    and nullif(btrim(topic_name), '') is not null and grade in ('6','7','8','9','10')
    and coalesce(source_sequence > 0 and estimated_pages > 0 and sequence_order > 0
      and sizing in ('Low','Medium','High'), false)
  ));
create index topics_catalogue_lookup on public.topics(curriculum_version_id, grade, subject, sequence_order) where is_active;

create view public.active_curriculum_topics with (security_invoker = true) as
select t.id, v.id as version_id, v.board, v.academic_year, t.grade, t.subject, t.topic_name,
       t.sequence_order, t.external_topic_id, t.source_id, t.source_sequence, t.topic_group,
       t.estimated_pages, t.sizing, t.page_count_basis, t.summary, t.key_concepts, t.self_practice_minutes
from public.topics t join public.curriculum_versions v on v.id = t.curriculum_version_id
where t.is_active and v.is_current;
revoke all on public.active_curriculum_topics from public, anon, authenticated;
grant select on public.active_curriculum_topics to authenticated, service_role;

create function public.import_topics_bank(bank jsonb, activate boolean)
returns table(inserted integer, updated integer, unchanged integer)
language plpgsql set search_path = '' as $$
begin
  lock table public.curriculum_versions in share row exclusive mode;
  if jsonb_array_length(bank) <> 433 or (select count(distinct r->>'topic_id') from jsonb_array_elements(bank) r) <> 433
    or (select count(distinct (r->>'board', r->>'class')) from jsonb_array_elements(bank) r) <> 10
    or exists (select from jsonb_array_elements(bank) r where
      (r->>'board' in ('CBSE','ICSE') and r->>'academic_year' = '2026-27'
       and r->>'is_active' in ('TRUE','FALSE')) is not true) then
    raise exception 'Invalid Topics Bank baseline';
  end if;
  insert into public.curriculum_versions(board, academic_year, source_name, version_label)
  values ('CBSE','2026-27','Tutorama Topics Bank','2026-27-baseline'),
         ('ICSE','2026-27','Tutorama Topics Bank','2026-27-baseline')
  on conflict (board, version_label) do nothing;

  return query
  with incoming as (
    select v.id as version_id, r->>'topic_id' as external_id, r->>'class' as grade,
      r->>'subject' as subject, r->>'topic_name' as topic_name, (r->>'display_order')::int as seq,
      (r->>'is_active')::boolean as active, r->>'source_id' as source_id,
      nullif(r->>'textbook_part_or_discipline','') as topic_group, (r->>'source_sequence')::int as source_seq,
      (r->>'estimated_pages')::int as pages, r->>'sizing' as sizing, r->>'page_count_basis' as basis
    from jsonb_array_elements(bank) r join public.curriculum_versions v
      on v.board = r->>'board' and v.version_label = '2026-27-baseline'
  ), compared as (
    select i.*, t.id as existing_id,
      row(i.grade,i.subject,i.topic_name,i.seq,i.active,i.source_id,i.topic_group,i.source_seq,i.pages,i.sizing,i.basis)
      is distinct from row(t.grade,t.subject,t.topic_name,t.sequence_order,t.is_active,t.source_id,t.topic_group,
                           t.source_sequence,t.estimated_pages,t.sizing,t.page_count_basis) as changed
    from incoming i left join public.topics t
      on t.curriculum_version_id = i.version_id and t.external_topic_id = i.external_id
  ), written as (
    insert into public.topics (curriculum_version_id,external_topic_id,grade,subject,topic_name,sequence_order,
      is_active,source_id,topic_group,source_sequence,estimated_pages,sizing,page_count_basis)
    select version_id,external_id,grade,subject,topic_name,seq,active,source_id,topic_group,source_seq,pages,sizing,basis
    from compared where changed
    on conflict (curriculum_version_id,external_topic_id) do update set grade=excluded.grade,subject=excluded.subject,
      topic_name=excluded.topic_name,sequence_order=excluded.sequence_order,is_active=excluded.is_active,
      source_id=excluded.source_id,topic_group=excluded.topic_group,source_sequence=excluded.source_sequence,
      estimated_pages=excluded.estimated_pages,sizing=excluded.sizing,page_count_basis=excluded.page_count_basis
    returning id
  )
  select count(*) filter (where existing_id is null)::int, count(*) filter (where existing_id is not null and changed)::int,
    count(*) filter (where not changed)::int from compared;

  if activate then
    update public.curriculum_versions set is_current = false where is_current and version_label <> '2026-27-baseline';
    update public.curriculum_versions set is_current = true where version_label = '2026-27-baseline';
  end if;
end;
$$;
revoke all on function public.import_topics_bank(jsonb,boolean) from public, anon, authenticated;
grant execute on function public.import_topics_bank(jsonb,boolean) to service_role;

alter table public.student_subject_preferences drop constraint student_subject_preferences_subject_check;

create function tutorama_private.preference_subject(subject text)
returns text language sql immutable set search_path = '' as $$
  select case subject when 'Maths' then 'Mathematics' when 'SST' then 'Social Science' else subject end
$$;

create or replace function tutorama_private.valid_student_details(student_name text, grade text, board text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(char_length(regexp_replace(student_name, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 2 and 80
    and regexp_replace(grade, '^Class ', '') in ('6','7','8','9','10') and board in ('CBSE','ICSE'), false)
$$;

create or replace function tutorama_private.save_learning_profile(save_mode text, payload jsonb)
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
    and exists (select from public.student_subject_preferences p where p.student_id = student.id and p.is_preferred and (tutorama_private.preference_subject(p.subject) = 'Debate & Communication Skills' or exists (
      select from public.active_curriculum_topics t where t.board = student.board
        and t.grade = regexp_replace(student.grade, '^Class ', '') and t.subject = tutorama_private.preference_subject(p.subject))));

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

  if save_mode in ('1', 'edit') then
    update public.student_subject_preferences p set is_preferred = false
      where p.student_id = student.id and p.is_preferred and not (tutorama_private.preference_subject(p.subject) = 'Debate & Communication Skills' or exists (
      select from public.active_curriculum_topics t where t.board = student.board
        and t.grade = regexp_replace(student.grade, '^Class ', '') and t.subject = tutorama_private.preference_subject(p.subject)));
  end if;

  if save_mode in ('2', 'edit') then
    if jsonb_typeof(payload->'subjects') is distinct from 'array' then
      raise exception 'Subjects required' using errcode = '22023';
    end if;
    if jsonb_array_length(payload->'subjects') not between 1 and 25
      or exists (select from jsonb_array_elements(payload->'subjects') entry
        where (entry->>'subject' = 'Debate & Communication Skills' or exists (
          select from public.active_curriculum_topics t where t.board = student.board
            and t.grade = student.grade and t.subject = entry->>'subject')) is not true) then
      raise exception 'Invalid subject count' using errcode = '22023';
    end if;

    update public.student_subject_preferences p set is_preferred = false where p.student_id = student.id and p.is_preferred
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
      or not exists (select from public.student_subject_preferences p where p.student_id = student.id and p.is_preferred and (tutorama_private.preference_subject(p.subject) = 'Debate & Communication Skills' or exists (
      select from public.active_curriculum_topics t where t.board = student.board
        and t.grade = regexp_replace(student.grade, '^Class ', '') and t.subject = tutorama_private.preference_subject(p.subject)))) then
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

commit;
