begin;

create table public.booking_drafts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  student_id uuid not null,
  board text not null,
  grade text not null,
  version_id uuid not null references public.curriculum_versions(id),
  subject text not null,
  learning_objective text check (learning_objective in ('learn_from_scratch','concept_clarity','problem_solving',
    'exam_preparation','clear_doubts','revision')),
  learning_requirement text check (char_length(learning_requirement) <= 1000),
  current_expertise_snapshot text not null check (current_expertise_snapshot in ('foundation_support','developing','grade_level','strong')),
  challenge_level_snapshot text not null check (challenge_level_snapshot in ('foundation','balanced','stretch')),
  total_minutes integer not null,
  class_count integer not null,
  config_version text not null,
  current_step text not null check (current_step in ('learning_requirement','address_timing')),
  status text not null default 'active' check (status in ('active','expired')),
  revision integer not null default 1,
  last_request_id uuid not null,
  catalogue_history jsonb not null default '[]',
  expires_at timestamptz not null default now() + interval '4 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, account_id) references public.student_profiles(id,parent_id) on delete cascade
);
create unique index booking_one_active on public.booking_drafts(student_id) where status = 'active';

create table public.booking_draft_topics (
  draft_id uuid not null references public.booking_drafts(id) on delete cascade,
  topic_id uuid not null references public.topics(id),
  selection_order integer not null check (selection_order in (1,2)),
  topic_name text not null,
  external_topic_id text not null,
  source_id text not null,
  version_id uuid not null references public.curriculum_versions(id),
  estimated_pages integer not null,
  sizing text not null,
  applied_minutes integer not null,
  primary key (draft_id, topic_id),
  unique (draft_id, selection_order)
);

create table public.booking_attachments (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.booking_drafts(id) on delete cascade,
  account_id uuid not null,
  object_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  category text not null check (category in ('Homework','School test','Report card','Textbook pages',
    'Doubt questions','Teacher notes','Other')),
  note text check (char_length(note) <= 500),
  replaces uuid,
  state text not null default 'pending' check (state in ('pending','ready')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index booking_attachments_draft on public.booking_attachments(draft_id);
create unique index booking_replacement_pending on public.booking_attachments(replaces) where state = 'pending';

alter table public.booking_drafts enable row level security;
alter table public.booking_draft_topics enable row level security;
alter table public.booking_attachments enable row level security;
revoke all on public.booking_drafts, public.booking_draft_topics, public.booking_attachments from public, anon, authenticated;
grant select on public.booking_drafts, public.booking_draft_topics, public.booking_attachments to authenticated;
grant all on public.booking_drafts, public.booking_draft_topics, public.booking_attachments to service_role;
create policy booking_drafts_read on public.booking_drafts for select to authenticated
using (account_id = (select auth.uid()) or (select tutorama_private.is_admin(auth.uid())));
create policy booking_topics_read on public.booking_draft_topics for select to authenticated
using (exists (select from public.booking_drafts d where d.id = draft_id));
create policy booking_attachments_read on public.booking_attachments for select to authenticated
using (state = 'ready' and exists (select from public.booking_drafts d where d.id = draft_id
  and d.status = 'active' and d.expires_at > now()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booking-materials','booking-materials',false,10485760,array['application/pdf','image/jpeg','image/png']);

create function tutorama_private.expire_changed_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_drafts set status = 'expired', updated_at = now()
  where student_id = new.id and status = 'active';
  return new;
end;
$$;
create trigger booking_profile_change after update of board, grade on public.student_profiles
for each row when (old.board is distinct from new.board or regexp_replace(old.grade,'^Class ','') <> regexp_replace(new.grade,'^Class ',''))
execute function tutorama_private.expire_changed_booking();

create function public.booking_estimate(pages integer, sizing text, expertise text, challenge text)
returns integer language sql immutable strict set search_path = '' as $$
  select case when pages > 0 and sizing in ('Low','Medium','High')
    and expertise in ('foundation_support','developing','grade_level','strong')
    and challenge in ('foundation','balanced','stretch') then greatest(20,
    round(pages::numeric * (case sizing when 'Low' then 1 when 'Medium' then 2 else 3 end)
      * (case expertise when 'foundation_support' then 1.25 when 'developing' then 1.10 when 'strong' then 0.90 else 1 end)
      * (case challenge when 'foundation' then 0.90 when 'stretch' then 1.20 else 1 end) / 10) * 10)::integer end
$$;

create function tutorama_private.save_booking_draft(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  student public.student_profiles%rowtype;
  draft public.booking_drafts%rowtype;
  version uuid;
  subject_input text := payload->>'subject';
  expertise_input text := payload->>'expertise';
  challenge_input text := payload->>'challenge';
  objective_input text := nullif(payload->>'objective','');
  requirement_input text := nullif(btrim(payload->>'context'),'');
  request_id uuid := (payload->>'requestId')::uuid;
  completing boolean := coalesce((payload->>'complete')::boolean,false);
  ids uuid[];
  matched integer;
  minutes integer;
  created boolean;
  completed_now boolean;
  reusable boolean;
  snapshots_invalid boolean;
begin
  lock table public.curriculum_versions in share mode;
  select * into student from public.student_profiles
    where parent_id = auth.uid() and onboarding_status = 'completed' for update;
  if not found then raise insufficient_privilege; end if;

  select * into draft from public.booking_drafts where student_id = student.id and status = 'active' for update;
  if found and draft.expires_at <= now() then
    update public.booking_drafts set status = 'expired' where id = draft.id;
    draft := null;
  end if;
  created := draft.id is null;
  if not created and draft.last_request_id = request_id then
    return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',draft.total_minutes,'classes',draft.class_count,
      'step',draft.current_step,'created',false,'completed',false,'changed',false);
  end if;
  if draft.id is distinct from (payload->>'id')::uuid or draft.revision is distinct from (payload->>'revision')::integer then
    raise exception 'booking_conflict';
  end if;

  select v.id into version from public.curriculum_versions v where v.board = student.board and v.is_current;
  if version is null or not exists (select from public.active_curriculum_topics t where t.version_id = version
      and t.grade = regexp_replace(student.grade,'^Class ','') and t.subject = subject_input) then
    raise exception 'booking_catalogue';
  end if;
  select array(select jsonb_array_elements_text(payload->'topicIds')::uuid) into ids;
  if cardinality(ids) > 2 or (completing and cardinality(ids) < 1)
    or cardinality(ids) <> (select count(distinct id) from unnest(ids) id) then
    raise exception 'booking_topic_count';
  end if;
  select count(*), coalesce(sum(public.booking_estimate(t.estimated_pages,t.sizing,expertise_input,challenge_input)),0)
    into matched, minutes from public.active_curriculum_topics t where t.id = any(ids)
      and t.version_id = version and t.grade = regexp_replace(student.grade,'^Class ','') and t.subject = subject_input;
  if matched <> cardinality(ids) then raise exception 'booking_catalogue'; end if;
  if completing and cardinality(ids) = 2 and minutes > 70 then raise exception 'booking_topic_time'; end if;
  if completing and objective_input is null then raise exception 'booking_objective'; end if;
  if completing and exists (select from public.booking_attachments a where a.draft_id = draft.id
    and a.state = 'pending' and a.created_at > now() - interval '15 minutes') then
    raise exception 'booking_upload_pending';
  end if;

  snapshots_invalid := not created and (draft.version_id <> version or exists (
    select from public.booking_draft_topics snapshot
    left join public.active_curriculum_topics t on t.id = snapshot.topic_id
    where snapshot.draft_id = draft.id and (t.id is null or
      row(snapshot.topic_name,snapshot.external_topic_id,snapshot.source_id,snapshot.estimated_pages,snapshot.sizing)
      is distinct from row(t.topic_name,t.external_topic_id,t.source_id,t.estimated_pages,t.sizing))));
  reusable := not created and not snapshots_invalid and draft.subject = subject_input
    and draft.config_version = '2026-27-v1' and draft.total_minutes = minutes
    and draft.learning_objective is not distinct from objective_input
    and draft.learning_requirement is not distinct from requirement_input
    and draft.current_expertise_snapshot = expertise_input and draft.challenge_level_snapshot = challenge_input
    and ids = array(select t.topic_id from public.booking_draft_topics t where t.draft_id = draft.id order by t.selection_order);
  if reusable and (not completing or draft.current_step = 'address_timing') then
    return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',minutes,'classes',draft.class_count,
      'step',draft.current_step,'created',false,'completed',false,'changed',false);
  end if;

  completed_now := completing;
  if created then
    insert into public.booking_drafts(account_id,student_id,board,grade,version_id,subject,learning_objective,
      learning_requirement,current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,
      config_version,current_step,last_request_id)
    values(auth.uid(),student.id,student.board,regexp_replace(student.grade,'^Class ',''),version,subject_input,objective_input,
      requirement_input,expertise_input,challenge_input,minutes,ceil(minutes / 50.0),
      '2026-27-v1',case when completing then 'address_timing' else 'learning_requirement' end,request_id)
    returning * into draft;
  else
    update public.booking_drafts d set version_id = version, subject = subject_input, learning_objective = objective_input,
      learning_requirement = requirement_input, current_expertise_snapshot = expertise_input,
      challenge_level_snapshot = challenge_input, total_minutes = minutes, class_count = ceil(minutes / 50.0),
      config_version = '2026-27-v1', current_step = case when completing then 'address_timing' else 'learning_requirement' end,
      catalogue_history = case when snapshots_invalid then d.catalogue_history || jsonb_build_array(jsonb_build_object(
        'version_id', d.version_id, 'subject', d.subject, 'config_version', d.config_version,
        'expertise', d.current_expertise_snapshot, 'challenge', d.challenge_level_snapshot,
        'topics', (select jsonb_agg(to_jsonb(t) order by t.selection_order)
            from public.booking_draft_topics t where t.draft_id = d.id)
      )) else d.catalogue_history end,
      last_request_id = request_id, revision = d.revision + 1, updated_at = now(), expires_at = now() + interval '4 days'
    where d.id = draft.id returning d.* into draft;
  end if;
  delete from public.booking_draft_topics where draft_id = draft.id;
  insert into public.booking_draft_topics (draft_id,topic_id,selection_order,topic_name,external_topic_id,source_id,
    version_id,estimated_pages,sizing,applied_minutes)
  select draft.id,t.id,p.position,t.topic_name,t.external_topic_id,t.source_id,t.version_id,t.estimated_pages,t.sizing,
    public.booking_estimate(t.estimated_pages,t.sizing,expertise_input,challenge_input)
  from unnest(ids) with ordinality p(id,position) join public.active_curriculum_topics t on t.id = p.id;
  return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',minutes,'classes',draft.class_count,
    'step',draft.current_step,'created',created,'completed',completed_now,'changed',true);
end;
$$;

create function public.save_booking_draft(payload jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select tutorama_private.save_booking_draft(payload) $$;
revoke all on function tutorama_private.expire_changed_booking(), tutorama_private.save_booking_draft(jsonb),
  public.save_booking_draft(jsonb) from public, anon, authenticated;
grant execute on function tutorama_private.save_booking_draft(jsonb), public.save_booking_draft(jsonb) to authenticated;

create function public.mutate_booking_attachment(account uuid, draft_key uuid, operation text, payload jsonb)
returns public.booking_attachments
language plpgsql set search_path = '' as $$
declare
  attachment public.booking_attachments%rowtype;
  new_key uuid := gen_random_uuid();
  file_key uuid := (payload->>'id')::uuid;
  replacing uuid := (payload->>'replaces')::uuid;
begin
  perform from public.booking_drafts d where d.id = draft_key and d.account_id = account
    and d.status = 'active' and d.expires_at > now() for update;
  if not found then raise insufficient_privilege; end if;
  if operation = 'reserve' then
    delete from public.booking_attachments where draft_id = draft_key and state = 'pending'
      and created_at <= now() - interval '15 minutes';
    if replacing is not null then
      if not exists (select from public.booking_attachments where id = replacing and draft_id = draft_key and state = 'ready') then
        raise insufficient_privilege;
      end if;
    elsif (select count(*) from public.booking_attachments where draft_id = draft_key
      and (state = 'ready' or replaces is null)) >= 5 then
      raise exception 'booking_file_limit';
    end if;
    insert into public.booking_attachments(id,draft_id,account_id,object_path,filename,mime_type,size_bytes,category,note,replaces)
    values (new_key,draft_key,account,draft_key::text || '/' || new_key::text,payload->>'filename',payload->>'mime',
      (payload->>'size')::integer,payload->>'category',nullif(btrim(payload->>'note'),''),replacing)
    returning * into attachment;
  elsif operation in ('pending','finish','cancel','delete') then
    select * into attachment from public.booking_attachments where id = file_key and draft_id = draft_key
      and (case when operation = 'delete' then state = 'ready' else state = 'pending' end);
    if not found then raise insufficient_privilege; end if;
    if operation in ('pending','finish') and attachment.created_at <= now() - interval '15 minutes' then
      raise exception 'booking_upload_expired';
    end if;
    if operation = 'finish' then
      if attachment.replaces is not null then
        delete from public.booking_attachments where id = attachment.replaces and draft_id = draft_key and state = 'ready';
        if not found then raise exception 'booking_replacement_conflict'; end if;
      end if;
      update public.booking_attachments set state = 'ready', replaces = null, updated_at = now()
        where id = file_key returning * into attachment;
    elsif operation in ('cancel','delete') then
      delete from public.booking_attachments where id = file_key;
    end if;
  else
    raise insufficient_privilege;
  end if;
  if operation in ('finish','delete') then
    update public.booking_drafts set expires_at = now() + interval '4 days', updated_at = now() where id = draft_key;
  end if;
  return attachment;
end;
$$;
revoke all on function public.mutate_booking_attachment(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.mutate_booking_attachment(uuid,uuid,text,jsonb) to service_role;

create function public.booking_materials_to_clean()
returns setof text language plpgsql set search_path = '' as $$
begin
  update public.booking_drafts set status = 'expired' where status = 'active' and expires_at <= now();
  delete from public.booking_attachments a where
    (a.state = 'pending' and a.created_at <= now() - interval '15 minutes') or
    exists (select from public.booking_drafts d where d.id = a.draft_id and d.status = 'expired');
  -- Upload tokens live for two hours. Keep unreferenced objects eligible on every subsequent run.
  return query select o.name from storage.objects o where o.bucket_id = 'booking-materials'
    and o.created_at < now() - interval '2 hours'
    and not exists (select from public.booking_attachments a where a.object_path = o.name)
    order by o.created_at limit 100;
end;
$$;
revoke all on function public.booking_materials_to_clean() from public, anon, authenticated;
grant execute on function public.booking_materials_to_clean() to service_role;

commit;
