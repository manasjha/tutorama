begin;

create table public.academic_releases (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id),
  version integer not null check (version > 0),
  schema_version text not null,
  repository jsonb not null check (jsonb_typeof(repository) = 'object'),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  published_by uuid not null,
  created_at timestamptz not null default now(),
  unique (topic_id, version),
  unique (topic_id, id)
);

create table public.academic_release_notes (
  release_id uuid not null references public.academic_releases(id),
  note_id text not null check (btrim(note_id) <> ''),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  concept_id text,
  display_order integer not null check (display_order >= 0),
  primary key (release_id, note_id),
  unique (release_id, display_order)
);

create table public.academic_publication_events (
  id uuid primary key,
  topic_id uuid not null references public.topics(id),
  action text not null check (action in ('publish', 'reactivate')),
  previous_release_id uuid,
  release_id uuid not null,
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (topic_id, previous_release_id) references public.academic_releases(topic_id, id),
  foreign key (topic_id, release_id) references public.academic_releases(topic_id, id),
  unique (topic_id, release_id, id)
);
create index academic_events_topic_time on public.academic_publication_events(topic_id, created_at desc);

create table public.academic_active_releases (
  topic_id uuid primary key references public.topics(id),
  release_id uuid not null,
  revision uuid not null,
  foreign key (topic_id, release_id, revision)
    references public.academic_publication_events(topic_id, release_id, id)
);

alter table public.academic_releases enable row level security;
alter table public.academic_release_notes enable row level security;
alter table public.academic_publication_events enable row level security;
alter table public.academic_active_releases enable row level security;
revoke all on public.academic_releases, public.academic_release_notes,
  public.academic_publication_events, public.academic_active_releases from public, anon, authenticated, service_role;
grant select, insert on public.academic_releases, public.academic_release_notes,
  public.academic_publication_events to service_role;
grant select, insert, update on public.academic_active_releases to service_role;

create function public.academic_change_release(
  p_topic uuid, p_actor uuid, p_request uuid, p_revision uuid,
  p_repository jsonb, p_hash text, p_target uuid
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  prior public.academic_publication_events%rowtype;
  current_pointer public.academic_active_releases%rowtype;
  release public.academic_releases%rowtype;
  operation text := case when p_target is null then 'publish' else 'reactivate' end;
begin
  perform 1 from public.profiles where id = p_actor and role = 'admin';
  if not found then
    raise exception 'Publisher access required' using errcode = '42501';
  end if;

  -- Serialize both retries and changes to a topic, in the same order on every call.
  perform pg_catalog.pg_advisory_xact_lock(71120, pg_catalog.hashtext(p_request::text));
  perform pg_catalog.pg_advisory_xact_lock(71121, pg_catalog.hashtext(p_topic::text));
  select * into prior from public.academic_publication_events where id = p_request;
  if found then
    select * into release from public.academic_releases where id = prior.release_id;
    if prior.topic_id <> p_topic or prior.actor_id <> p_actor or prior.action <> operation
      or (operation = 'publish' and release.content_hash is distinct from p_hash)
      or (operation = 'reactivate' and prior.release_id is distinct from p_target) then
      raise exception 'Request ID already used for another change' using errcode = 'PT409';
    end if;
    return jsonb_build_object('releaseId', release.id, 'version', release.version);
  end if;

  if not exists (select 1 from public.active_curriculum_topics where id = p_topic) then
    raise exception 'Curriculum topic is no longer active' using errcode = 'PT409';
  end if;
  select * into current_pointer from public.academic_active_releases where topic_id = p_topic;
  if current_pointer.revision is distinct from p_revision then
    raise exception 'Active release changed. Refresh the preview.' using errcode = 'PT409';
  end if;

  if operation = 'publish' then
    if jsonb_typeof(p_repository->'student_notes') is distinct from 'array'
      or jsonb_array_length(p_repository->'student_notes') = 0 then
      raise exception 'Student notes are required' using errcode = '22023';
    end if;
    insert into public.academic_releases (topic_id, version, schema_version, repository, content_hash, published_by)
    select p_topic, coalesce(max(version), 0) + 1, p_repository->>'schema_version', p_repository, p_hash, p_actor
    from public.academic_releases where topic_id = p_topic
    returning * into release;
    insert into public.academic_release_notes (release_id, note_id, title, body, concept_id, display_order)
    select release.id, entry->>'id', entry->>'title', entry->>'body', entry->>'concept_id', (position - 1)::int
    from jsonb_array_elements(p_repository->'student_notes') with ordinality as notes(entry, position);
  else
    select * into release from public.academic_releases where topic_id = p_topic and id = p_target;
    if not found then
      raise exception 'Release not found for this chapter' using errcode = 'PT404';
    end if;
  end if;

  insert into public.academic_publication_events (id, topic_id, action, previous_release_id, release_id, actor_id)
  values (p_request, p_topic, operation, current_pointer.release_id, release.id, p_actor);
  insert into public.academic_active_releases (topic_id, release_id, revision)
  values (p_topic, release.id, p_request)
  on conflict (topic_id) do update set release_id = excluded.release_id, revision = excluded.revision;
  return jsonb_build_object('releaseId', release.id, 'version', release.version);
end;
$$;

revoke all on function public.academic_change_release(uuid, uuid, uuid, uuid, jsonb, text, uuid)
  from public, anon, authenticated;
grant execute on function public.academic_change_release(uuid, uuid, uuid, uuid, jsonb, text, uuid) to service_role;

commit;
