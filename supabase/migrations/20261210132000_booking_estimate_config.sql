begin;

create function tutorama_private.valid_estimate_factors(factors jsonb, keys text[], max_factor integer)
returns boolean language sql immutable strict set search_path = '' as $$
  select case when jsonb_typeof(factors) = 'object' then
    factors ?& keys and not exists (
      select from jsonb_each(factors) e
      where not e.key = any(keys) or jsonb_typeof(e.value) <> 'number'
        or case when e.value::text ~ '^[1-9][0-9]{0,2}$'
          then e.value::text::integer > max_factor else true end)
    else false end
$$;

create table public.booking_estimate_versions (
  version text primary key check (version ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  page_rates jsonb not null check (tutorama_private.valid_estimate_factors(page_rates, array['Low','Medium','High'], 20)),
  expertise_percent jsonb not null check (tutorama_private.valid_estimate_factors(expertise_percent,
    array['foundation_support','developing','grade_level','strong'], 300)),
  challenge_percent jsonb not null check (tutorama_private.valid_estimate_factors(challenge_percent,
    array['foundation','balanced','stretch'], 300))
);

create table public.booking_estimate_policy (
  singleton boolean primary key default true check (singleton),
  active_version text not null references public.booking_estimate_versions(version)
);

insert into public.booking_estimate_versions values (
  '2026-27-v1', '{"Low":1,"Medium":2,"High":3}',
  '{"foundation_support":125,"developing":110,"grade_level":100,"strong":90}',
  '{"foundation":90,"balanced":100,"stretch":120}'
);
insert into public.booking_estimate_policy (active_version) values ('2026-27-v1');

create function tutorama_private.prevent_estimate_version_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Estimate versions are immutable. Insert a new version instead.';
end;
$$;
create trigger estimate_versions_immutable
before update or delete on public.booking_estimate_versions
for each row execute function tutorama_private.prevent_estimate_version_edit();

alter table public.booking_drafts add constraint booking_draft_estimate_version
  foreign key (config_version) references public.booking_estimate_versions(version);

alter table public.booking_estimate_versions enable row level security;
alter table public.booking_estimate_policy enable row level security;
revoke all on public.booking_estimate_versions, public.booking_estimate_policy from public, anon, authenticated, service_role;
grant select on public.booking_estimate_versions, public.booking_estimate_policy to authenticated;
create policy estimate_versions_read on public.booking_estimate_versions for select to authenticated using (true);
create policy estimate_policy_read on public.booking_estimate_policy for select to authenticated using (true);

create view public.active_booking_estimate_config with (security_invoker = true) as
select v.version, v.page_rates, v.expertise_percent, v.challenge_percent
from public.booking_estimate_policy p join public.booking_estimate_versions v on v.version = p.active_version;
revoke all on public.active_booking_estimate_config from public, anon, authenticated;
grant select on public.active_booking_estimate_config to authenticated;

create function tutorama_private.booking_estimate(pages integer, page_rate integer, expertise integer, challenge integer)
returns integer language sql immutable strict set search_path = '' as $$
  select case when pages > 0 then greatest(20, round(pages::numeric * page_rate * expertise * challenge / 100000) * 10)::integer end
$$;

-- Keep the existing public estimate RPC, now driven by the same configuration as booking.
create or replace function public.booking_estimate(pages integer, sizing text, expertise text, challenge text)
returns integer language sql stable strict set search_path = '' as $$
  select tutorama_private.booking_estimate(pages, (c.page_rates->>sizing)::integer,
    (c.expertise_percent->>expertise)::integer, (c.challenge_percent->>challenge)::integer)
  from public.active_booking_estimate_config c
$$;
revoke all on function public.booking_estimate(integer,text,text,text),
  tutorama_private.booking_estimate(integer,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.booking_estimate(integer,text,text,text),
  tutorama_private.booking_estimate(integer,integer,integer,integer) to authenticated;

create or replace function tutorama_private.save_booking_draft(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  student public.student_profiles%rowtype;
  draft public.booking_drafts%rowtype;
  version uuid;
  estimate public.active_booking_estimate_config%rowtype;
  expertise_factor integer;
  challenge_factor integer;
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
  estimate_changed boolean;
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
  -- Serialize activation with estimate validation and persistence.
  perform from public.booking_estimate_policy where singleton for share;
  select * into estimate from public.active_booking_estimate_config;
  if not found or estimate.version is distinct from payload->>'configVersion' then
    raise exception 'booking_estimate_changed';
  end if;
  expertise_factor := (estimate.expertise_percent->>expertise_input)::integer;
  challenge_factor := (estimate.challenge_percent->>challenge_input)::integer;
  if expertise_factor is null or challenge_factor is null then
    raise exception 'booking_estimate_inputs';
  end if;
  if not created and draft.last_request_id = request_id and draft.config_version = estimate.version then
    return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',draft.total_minutes,'classes',draft.class_count,
      'configVersion',draft.config_version,'step',draft.current_step,'created',false,'completed',false,'changed',false);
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
  select count(*), coalesce(sum(tutorama_private.booking_estimate(t.estimated_pages,
      (estimate.page_rates->>t.sizing)::integer,expertise_factor,challenge_factor)),0)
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
  estimate_changed := not created and draft.config_version <> estimate.version;
  reusable := not created and not snapshots_invalid and draft.subject = subject_input
    and not estimate_changed and draft.total_minutes = minutes
    and draft.learning_objective is not distinct from objective_input
    and draft.learning_requirement is not distinct from requirement_input
    and draft.current_expertise_snapshot = expertise_input and draft.challenge_level_snapshot = challenge_input
    and ids = array(select t.topic_id from public.booking_draft_topics t where t.draft_id = draft.id order by t.selection_order);
  if reusable and (not completing or draft.current_step = 'address_timing') then
    return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',minutes,'classes',draft.class_count,
      'configVersion',draft.config_version,'step',draft.current_step,'created',false,'completed',false,'changed',false);
  end if;

  completed_now := completing;
  if created then
    insert into public.booking_drafts(account_id,student_id,board,grade,version_id,subject,learning_objective,
      learning_requirement,current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,
      config_version,current_step,last_request_id)
    values(auth.uid(),student.id,student.board,regexp_replace(student.grade,'^Class ',''),version,subject_input,objective_input,
      requirement_input,expertise_input,challenge_input,minutes,ceil(minutes / 50.0),
      estimate.version,case when completing then 'address_timing' else 'learning_requirement' end,request_id)
    returning * into draft;
  else
    update public.booking_drafts d set version_id = version, subject = subject_input, learning_objective = objective_input,
      learning_requirement = requirement_input, current_expertise_snapshot = expertise_input,
      challenge_level_snapshot = challenge_input, total_minutes = minutes, class_count = ceil(minutes / 50.0),
      config_version = estimate.version, current_step = case when completing then 'address_timing' else 'learning_requirement' end,
      catalogue_history = case when snapshots_invalid or estimate_changed then d.catalogue_history || jsonb_build_array(jsonb_build_object(
        'version_id', d.version_id, 'subject', d.subject, 'config_version', d.config_version,
        'expertise', d.current_expertise_snapshot, 'challenge', d.challenge_level_snapshot,
        'total_minutes', d.total_minutes, 'class_count', d.class_count, 'current_step', d.current_step,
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
    tutorama_private.booking_estimate(t.estimated_pages,
      (estimate.page_rates->>t.sizing)::integer,expertise_factor,challenge_factor)
  from unnest(ids) with ordinality p(id,position) join public.active_curriculum_topics t on t.id = p.id;
  return jsonb_build_object('id',draft.id,'revision',draft.revision,'minutes',minutes,'classes',draft.class_count,
    'configVersion',draft.config_version,'step',draft.current_step,'created',created,'completed',completed_now,'changed',true);
end;
$$;

commit;
