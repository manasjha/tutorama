begin;

create table public.serviceable_pincodes (
  pincode text primary key check (pincode ~ '^[0-9]{6}$'),
  city text not null, state text not null, active boolean not null default true
);
insert into public.serviceable_pincodes values ('560102','Bengaluru','Karnataka',true);

create table public.student_addresses (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  line1 text not null check (char_length(btrim(line1)) between 1 and 200),
  line2 text check (char_length(line2) <= 200),
  landmark text check (char_length(landmark) <= 120),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  city text not null check (char_length(btrim(city)) between 1 and 80),
  state text not null check (char_length(btrim(state)) between 1 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index student_addresses_student on public.student_addresses(student_id);

alter table public.tutors
  add column public_profile_status text not null default 'draft' check (public_profile_status in ('draft','published')),
  add column avatar_url text,
  add column qualification text,
  add column institution text,
  add column bio text,
  add column teaching_approach text,
  add column languages text[] not null default '{}';

create table public.tutor_booking_eligibility (
  tutor_id uuid not null references public.tutors on delete cascade,
  board text not null check (board in ('CBSE','ICSE')),
  grade text not null check (grade in ('6','7','8','9','10')),
  subject text not null check (length(btrim(subject)) > 0),
  pincode text not null references public.serviceable_pincodes,
  supported_challenges text[] not null default '{}' check (supported_challenges <@ array['foundation','balanced','stretch']),
  primary key (board,grade,subject,pincode,tutor_id)
);
create index tutor_eligibility_tutor on public.tutor_booking_eligibility(tutor_id);

create table public.tutor_availability_rules (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors on delete cascade,
  weekday integer not null check (weekday between 1 and 7),
  start_time time not null, end_time time not null check (end_time > start_time),
  timezone text not null default 'Asia/Kolkata' check (timezone = 'Asia/Kolkata'),
  is_active boolean not null default true,
  unique (tutor_id,weekday,start_time,end_time)
);
create table public.tutor_availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors on delete cascade,
  local_date date not null,
  start_time time, end_time time,
  kind text not null check (kind in ('available','unavailable')),
  reason text,
  check ((start_time is null and end_time is null) or
    (start_time is not null and end_time is not null and start_time < end_time))
);
create index tutor_exceptions_date on public.tutor_availability_exceptions(tutor_id,local_date);

alter table public.booking_drafts
  add column selected_address_id uuid references public.student_addresses on delete set null,
  add column address_snapshot jsonb;

create table public.tutor_slot_holds (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors,
  booking_draft_id uuid not null references public.booking_drafts on delete cascade,
  student_id uuid not null references public.student_profiles on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at = start_at + interval '50 minutes'),
  held_until timestamptz not null,
  status text not null default 'active' check (status in ('active','converted','expired','released')),
  created_at timestamptz not null,
  updated_at timestamptz not null default now(),
  check (held_until = created_at + interval '10 minutes')
);
create unique index tutor_hold_one_active on public.tutor_slot_holds(booking_draft_id) where status = 'active';
create index tutor_hold_tutor_time on public.tutor_slot_holds(tutor_id,start_at) where status = 'active';
create index tutor_hold_student_time on public.tutor_slot_holds(student_id,start_at) where status = 'active';
create index tutor_hold_expiry on public.tutor_slot_holds(held_until) where status = 'active';

create table public.booking_assistance_requests (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles on delete cascade,
  student_id uuid not null references public.student_profiles on delete cascade,
  draft_id uuid not null references public.booking_drafts on delete cascade,
  reason text not null check (reason in ('no_slots','alternative_tutor','unsupported_area')),
  requirements jsonb not null,
  preferred_slots jsonb not null check (jsonb_typeof(preferred_slots) = 'array' and jsonb_array_length(preferred_slots) <= 3),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  remarks text check (char_length(remarks) <= 500),
  contact_channel text not null check (contact_channel in ('call','whatsapp','email')),
  contact_value text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null,
  promised_response_by timestamptz not null check (promised_response_by = created_at + interval '24 hours')
);
create index booking_assistance_queue on public.booking_assistance_requests(status,promised_response_by);
create index booking_assistance_draft on public.booking_assistance_requests(draft_id,created_at);

create table public.booking_scheduling_receipts (
  draft_id uuid not null references public.booking_drafts on delete cascade,
  request_id uuid not null,
  operation text not null,
  outcome text,
  assistance_id uuid references public.booking_assistance_requests on delete set null,
  primary key (draft_id, request_id)
);

do $$
declare name text;
begin
  foreach name in array array['serviceable_pincodes','student_addresses','tutor_booking_eligibility',
    'tutor_availability_rules','tutor_availability_exceptions','tutor_slot_holds','booking_assistance_requests',
    'booking_scheduling_receipts']
  loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',name);
  end loop;
end $$;

create index classes_tutor_booking_time on public.classes(tutor_id,scheduled_start_at);
create index classes_student_booking_time on public.classes(student_id,scheduled_start_at);

create function tutorama_private.scheduling_lock() returns void
language plpgsql volatile set search_path = '' as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Scheduling writes require READ COMMITTED isolation';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(437610, 1);
end
$$;

create function tutorama_private.occupies_schedule(value text) returns boolean
language sql immutable set search_path = '' as $$
  select value in ('payment_completed','tutor_assignment_pending','tutor_assigned',
    'class_scheduled','class_rescheduled','class_in_progress','class_completed')
$$;

create function tutorama_private.scheduling_start_allowed(starts timestamptz, at_time timestamptz)
returns boolean language sql stable strict set search_path = '' as $$
  select starts >= at_time + interval '24 hours'
    and (starts at time zone 'Asia/Kolkata')::date - (at_time at time zone 'Asia/Kolkata')::date between 1 and 7
$$;

create function tutorama_private.scheduling_conflict(
  tutor_key uuid, student_key uuid, starts timestamptz, ends timestamptz,
  at_time timestamptz, excluded_draft uuid, excluded_class uuid
) returns boolean language sql volatile set search_path = '' as $$
  select exists (
    select from public.tutor_slot_holds h join public.booking_drafts d on d.id = h.booking_draft_id
    where h.status = 'active' and h.held_until > at_time
      and d.status = 'active' and d.expires_at > at_time
      and h.booking_draft_id is distinct from excluded_draft
      and ((h.tutor_id = tutor_key and starts < h.end_at + interval '30 minutes'
             and ends > h.start_at - interval '30 minutes')
        or (h.student_id = student_key and starts < h.end_at and ends > h.start_at))
  ) or exists (
    select from public.classes c
    where c.id is distinct from excluded_class and tutorama_private.occupies_schedule(c.status)
      and ((c.tutor_id = tutor_key and starts < c.scheduled_end_at + interval '30 minutes'
             and ends > c.scheduled_start_at - interval '30 minutes')
        or (c.student_id = student_key and starts < c.scheduled_end_at and ends > c.scheduled_start_at))
  )
$$;

create function tutorama_private.guard_class_schedule() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and row(old.status,old.student_id,old.tutor_id,old.scheduled_start_at,old.scheduled_end_at)
    is not distinct from row(new.status,new.student_id,new.tutor_id,new.scheduled_start_at,new.scheduled_end_at)
  then return new; end if;
  if not tutorama_private.occupies_schedule(new.status) or new.scheduled_start_at is null
    or new.scheduled_end_at is null then return new; end if;
  perform tutorama_private.scheduling_lock();
  if new.scheduled_end_at <= new.scheduled_start_at or tutorama_private.scheduling_conflict(
    new.tutor_id,new.student_id,new.scheduled_start_at,new.scheduled_end_at,clock_timestamp(),null,new.id)
  then raise exception 'class_schedule_conflict' using errcode = '23P01'; end if;
  return new;
end
$$;
create trigger guard_class_schedule before insert or update of status,student_id,tutor_id,scheduled_start_at,scheduled_end_at
on public.classes for each row execute function tutorama_private.guard_class_schedule();

create function tutorama_private.lock_scheduling_configuration() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform tutorama_private.scheduling_lock();
  return null;
end
$$;

do $$
declare name text;
begin
  foreach name in array array['serviceable_pincodes','tutor_booking_eligibility','tutor_availability_rules',
    'tutor_availability_exceptions','tutors','curriculum_versions']
  loop
    execute format('create trigger lock_scheduling_configuration before insert or update or delete on public.%I
      for each statement execute function tutorama_private.lock_scheduling_configuration()',name);
  end loop;
end $$;

create function tutorama_private.scheduling_event(
  draft public.booking_drafts, event text, extra jsonb default '{}'
) returns void language sql set search_path = '' as $$
  insert into public.events(user_id,event_name,page_path,properties)
  values (draft.account_id,event,'/classes/schedule/address',
    jsonb_build_object('draft_id',draft.id,'board',draft.board,'grade',draft.grade,'subject',draft.subject) || extra)
$$;

create function tutorama_private.invalidate_booking_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if row(old.revision,old.status,old.selected_address_id,old.address_snapshot)
    is distinct from row(new.revision,new.status,new.selected_address_id,new.address_snapshot) then
    update public.tutor_slot_holds set status = 'released', updated_at = clock_timestamp()
      where booking_draft_id = new.id and status = 'active';
    if found then perform tutorama_private.scheduling_event(new,'slot_hold_released', '{"reason":"draft_changed"}'); end if;
  end if;
  return new;
end
$$;
create trigger invalidate_booking_hold after update on public.booking_drafts
for each row execute function tutorama_private.invalidate_booking_hold();

create function tutorama_private.scheduling_address_snapshot(address public.student_addresses)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(address) - array['id','student_id','is_default','created_at','updated_at']
$$;

create function tutorama_private.booking_candidates(draft public.booking_drafts, local_day date)
returns table(tutor_id uuid, starts timestamptz, fits boolean, continuity boolean, window_count bigint)
language sql stable set search_path = '' as $$
  with eligible as (
    select e.tutor_id, draft.challenge_level_snapshot = any(e.supported_challenges) as fits,
      exists (select from public.classes c where c.tutor_id = e.tutor_id and c.student_id = draft.student_id
        and c.subject_snapshot = draft.subject and c.status = 'class_completed') as continuity
    from public.tutor_booking_eligibility e
    join public.tutors t on t.id = e.tutor_id and t.status = 'active' and t.public_profile_status = 'published'
    join public.serviceable_pincodes p on p.pincode = e.pincode and p.active
    where e.board = draft.board and e.grade = draft.grade and e.subject = draft.subject
      and e.pincode = draft.address_snapshot->>'pincode'
  ), windows as (
    select e.*, av.periods, coalesce(blocked_windows.periods,'{}'::tsmultirange) as blocked
    from eligible e
    cross join lateral (
      select range_agg(period) as periods from (
        select tsrange(local_day + r.start_time, local_day + r.end_time) as period
        from public.tutor_availability_rules r
        where r.tutor_id = e.tutor_id and r.is_active and r.weekday = extract(isodow from local_day)
        union all
        select tsrange(local_day + coalesce(x.start_time,time '00:00'),
          local_day + coalesce(x.end_time,time '24:00'))
        from public.tutor_availability_exceptions x
        where x.tutor_id = e.tutor_id and x.local_date = local_day and x.kind = 'available'
      ) periods
    ) av
    cross join lateral (
      select range_agg(tsrange(local_day + coalesce(x.start_time,time '00:00'),
        local_day + coalesce(x.end_time,time '24:00'))) as periods
      from public.tutor_availability_exceptions x
      where x.tutor_id = e.tutor_id and x.local_date = local_day and x.kind = 'unavailable'
    ) blocked_windows
  )
  select w.tutor_id, grid.start_local at time zone 'Asia/Kolkata', w.fits, w.continuity,
    count(*) over (partition by w.tutor_id)
  from windows w
  cross join generate_series(local_day::timestamp, local_day + time '23:00', interval '30 minutes') grid(start_local)
  where (w.periods - w.blocked) @> tsrange(grid.start_local, grid.start_local + interval '50 minutes')
$$;

create function tutorama_private.booking_hold_projection(hold public.tutor_slot_holds, draft public.booking_drafts)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',hold.id,'draftId',draft.id,'tutorId',t.id,'start',hold.start_at,'end',hold.end_at,
    'expiresAt',hold.held_until,'addressSnapshot',draft.address_snapshot,'tutor',jsonb_build_object(
    'name',t.full_name,'qualification',t.qualification,'institution',t.institution,'bio',t.bio,
    'teachingApproach',t.teaching_approach,'languages',t.languages,
    'assignments',(select jsonb_agg(distinct jsonb_build_object('board',e.board,'grade',e.grade,'subject',e.subject))
      from public.tutor_booking_eligibility e where e.tutor_id = t.id and e.pincode = draft.address_snapshot->>'pincode'),
    'challengeFit',candidate.fits,'continuity',candidate.continuity))
  from public.tutors t
  join tutorama_private.booking_candidates(draft,(hold.start_at at time zone 'Asia/Kolkata')::date) candidate
    on candidate.tutor_id = t.id and candidate.starts = hold.start_at
  where t.id = hold.tutor_id
$$;

create function public.booking_schedule(draft_id uuid, operation text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
<<scheduling>>
declare
  draft public.booking_drafts%rowtype;
  address public.student_addresses%rowtype;
  hold public.tutor_slot_holds%rowtype;
  selected public.tutor_slot_holds%rowtype;
  profile jsonb;
  at_time timestamptz;
  today date;
  requested timestamptz;
  request_key uuid;
  tutor_key uuid;
  covered boolean;
  replay boolean := false;
  notice text;
  preferences jsonb;
  reason text;
  channel text;
  contact text;
  response_by timestamptz;
  assistance_key uuid;
  replay_notice text;
  requirements jsonb;
  addresses jsonb;
  slots jsonb;
  pincode_value text;
  city_value text;
  state_value text;
  address_key uuid;
  has_selection boolean;
begin
  if operation is null or operation not in ('state','save_address','select_address','reserve','release','assist','handoff','view')
    then raise exception 'invalid_operation'; end if;
  select * into draft from public.booking_drafts d
    where d.id = draft_id and d.account_id = auth.uid() for update;
  if not found then raise exception 'booking_schedule_unavailable' using errcode = '42501'; end if;
  perform tutorama_private.scheduling_lock();
  at_time := clock_timestamp();
  today := (at_time at time zone 'Asia/Kolkata')::date;
  if draft.status <> 'active' or draft.expires_at <= at_time or draft.current_step <> 'address_timing'
    or not exists (select from public.active_curriculum_topics t where t.version_id = draft.version_id
      and t.board = draft.board and t.grade = draft.grade and t.subject = draft.subject)
    or not exists (select from public.active_booking_estimate_config c where c.version = draft.config_version)
  then
    update public.tutor_slot_holds set status = 'released', updated_at = at_time
      where booking_draft_id = draft.id and status = 'active';
    if found then perform tutorama_private.scheduling_event(draft,'slot_hold_released','{"reason":"requirements"}'); end if;
    return jsonb_build_object('error','requirements');
  end if;

  if operation = 'view' then
    if payload->>'event' in ('address_step_viewed','scheduling_viewed','tutor_profile_expanded') then
      perform tutorama_private.scheduling_event(draft,payload->>'event');
    end if;
    return '{}';
  end if;

  select * into hold from public.tutor_slot_holds h where h.booking_draft_id = draft.id and h.status = 'active';
  select exists(select from public.serviceable_pincodes p
    where p.pincode = draft.address_snapshot->>'pincode' and p.active) into covered;
  if hold.id is not null then
    profile := tutorama_private.booking_hold_projection(hold,draft);
    if hold.held_until <= at_time or profile is null or not covered then
      notice := case when hold.held_until <= at_time then 'expired' else 'availability_changed' end;
      update public.tutor_slot_holds set status = case when notice = 'expired' then 'expired' else 'released' end,
        updated_at = at_time where id = hold.id;
      perform tutorama_private.scheduling_event(draft,
        case when notice = 'expired' then 'slot_hold_expired' else 'slot_hold_released' end,
        jsonb_build_object('reason',notice,'start',hold.start_at));
      hold := null;
      profile := null;
    end if;
  end if;

  if operation in ('save_address','select_address','reserve','release','assist','handoff') then
    request_key := (payload->>'requestId')::uuid;
    if request_key is null then raise exception 'invalid_request'; end if;
    insert into public.booking_scheduling_receipts(draft_id,request_id,operation)
      values (draft.id,request_key,operation) on conflict do nothing;
    replay := not found;
    if replay then
      select r.outcome,r.assistance_id into replay_notice,assistance_key from public.booking_scheduling_receipts r
        where r.draft_id = draft.id and r.request_id = request_key and r.operation = booking_schedule.operation;
      if not found then raise exception 'invalid_request'; end if;
      notice := coalesce(notice,replay_notice);
    end if;
  end if;

  if not replay and operation in ('save_address','select_address') then
    address_key := (payload->>'id')::uuid;
    if address_key is not null then
      select * into address from public.student_addresses a where a.id = address_key and a.student_id = draft.student_id;
      if not found then raise exception 'invalid_address' using errcode = '42501'; end if;
    end if;
    if operation = 'save_address' then
      pincode_value := btrim(payload->>'pincode');
      select p.city,p.state into city_value,state_value from public.serviceable_pincodes p where p.pincode = pincode_value;
      city_value := coalesce(city_value,btrim(payload->>'city'));
      state_value := coalesce(state_value,btrim(payload->>'state'));
      if address_key is null then
        insert into public.student_addresses (student_id,label,line1,line2,landmark,pincode,city,state)
        values (draft.student_id,btrim(payload->>'label'),btrim(payload->>'line1'),nullif(btrim(payload->>'line2'),''),
          nullif(btrim(payload->>'landmark'),''),pincode_value,city_value,state_value)
        returning * into address;
      else
        update public.student_addresses set label=btrim(payload->>'label'),line1=btrim(payload->>'line1'),
          line2=nullif(btrim(payload->>'line2'),''),landmark=nullif(btrim(payload->>'landmark'),''),
          pincode=pincode_value,city=city_value,state=state_value,updated_at=at_time
        where id = address_key and student_id = draft.student_id returning * into address;
      end if;
      perform tutorama_private.scheduling_event(draft,'address_saved');
    end if;
    if address.id is null then raise exception 'invalid_address'; end if;
    if operation = 'select_address' or address_key is null or draft.selected_address_id = address.id then
      if row(draft.selected_address_id,draft.address_snapshot) is distinct from
        row(address.id,tutorama_private.scheduling_address_snapshot(address)) then
        update public.booking_drafts set selected_address_id = address.id,
          address_snapshot = tutorama_private.scheduling_address_snapshot(address)
          where id = draft.id returning * into draft;
        hold := null;
        profile := null;
      end if;
      select exists (select from public.serviceable_pincodes p where p.pincode = address.pincode and p.active) into covered;
      perform tutorama_private.scheduling_event(draft,'address_selected');
      perform tutorama_private.scheduling_event(draft,'serviceability_checked',jsonb_build_object('outcome',covered));
    end if;

  elsif not replay and operation = 'reserve' then
    requested := (payload->>'start')::timestamptz;
    perform tutorama_private.scheduling_event(draft,'slot_selected',jsonb_build_object('start',requested));
    if covered and draft.expires_at >= at_time + interval '10 minutes'
      and draft.selected_address_id = (payload->>'addressId')::uuid and draft.revision = (payload->>'revision')::int
      and tutorama_private.scheduling_start_allowed(requested,at_time)
      and exists (select from public.student_addresses a where a.id = draft.selected_address_id
        and a.student_id = draft.student_id and tutorama_private.scheduling_address_snapshot(a) = draft.address_snapshot)
    then
      if hold.start_at = requested then
        tutor_key := hold.tutor_id;
      else
        select candidate.tutor_id into tutor_key
        from tutorama_private.booking_candidates(draft,(requested at time zone 'Asia/Kolkata')::date) candidate
        where candidate.starts = requested and not tutorama_private.scheduling_conflict(
          candidate.tutor_id,draft.student_id,requested,requested + interval '50 minutes',at_time,draft.id,null)
        order by candidate.fits desc,candidate.continuity desc,candidate.window_count desc,candidate.tutor_id limit 1;
      end if;
    end if;
    if tutor_key is null then
      notice := 'slot_unavailable';
      perform tutorama_private.scheduling_event(draft,'slot_hold_failed',jsonb_build_object('reason',notice,'start',requested));
    elsif hold.start_at is distinct from requested then
      if hold.id is not null then
        update public.tutor_slot_holds set status = 'released', updated_at = at_time where id = hold.id;
        perform tutorama_private.scheduling_event(draft,'slot_hold_released','{"reason":"replaced"}');
      end if;
      at_time := clock_timestamp();
      insert into public.tutor_slot_holds(tutor_id,booking_draft_id,student_id,start_at,end_at,held_until,created_at)
        values (tutor_key,draft.id,draft.student_id,requested,requested + interval '50 minutes',
          at_time + interval '10 minutes',at_time) returning * into hold;
      profile := tutorama_private.booking_hold_projection(hold,draft);
      perform tutorama_private.scheduling_event(draft,'slot_hold_created',jsonb_build_object('start',requested));
      perform tutorama_private.scheduling_event(draft,'tutor_recommended',jsonb_build_object('start',requested));
    end if;

  elsif operation = 'assist' then
    reason := payload->>'reason';
    if replay then
      select r.promised_response_by into response_by from public.booking_assistance_requests r
        where r.id = assistance_key and r.draft_id = draft.id;
    else
      preferences := coalesce(payload->'preferredSlots','[]');
      channel := payload->>'channel';
      contact := btrim(payload->>'contact');
      if draft.selected_address_id is null or (payload->>'addressId')::uuid is distinct from draft.selected_address_id
        or (payload->>'revision')::int is distinct from draft.revision or reason is null or
        not ((reason = 'unsupported_area' and not covered) or (reason = 'no_slots' and covered)
          or (reason = 'alternative_tutor' and hold.id is not null and hold.id = (payload->>'holdId')::uuid))
        or jsonb_typeof(preferences) <> 'array' or jsonb_array_length(preferences) > 3
        or exists (select from jsonb_array_elements(preferences) x
          where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
            or ((x #>> '{}')::timestamp at time zone 'Asia/Kolkata') <= at_time)
        or contact is null or channel is null
        or not ((channel = 'email' and length(contact) <= 254 and contact ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
             or (channel in ('call','whatsapp') and contact ~ '^\+?[0-9]{10,15}$'))
      then raise exception 'invalid_assistance'; end if;
      if reason = 'alternative_tutor' then
        preferences := jsonb_build_array(hold.start_at);
      elsif reason = 'unsupported_area' then
        preferences := '[]';
      else
        select coalesce(jsonb_agg((x #>> '{}')::timestamp at time zone 'Asia/Kolkata' order by x),'[]')
          into preferences from jsonb_array_elements(preferences) x;
      end if;
      requirements := jsonb_build_object('board',draft.board,'grade',draft.grade,'subject',draft.subject,
        'objective',draft.learning_objective,'challenge',draft.challenge_level_snapshot,
        'topics',(select jsonb_agg(jsonb_build_object('id',t.topic_id,'name',t.topic_name) order by t.selection_order)
          from public.booking_draft_topics t where t.draft_id = draft.id));

      select r.id,r.promised_response_by into assistance_key,response_by
      from public.booking_assistance_requests r
      where r.draft_id = draft.id and r.reason = scheduling.reason
        and r.requirements = scheduling.requirements and r.preferred_slots = preferences
        and r.pincode = draft.address_snapshot->>'pincode' and r.status in ('open','in_progress')
        and r.contact_channel = channel and r.contact_value = contact
        and r.remarks is not distinct from nullif(btrim(payload->>'remarks'),'')
      order by r.created_at desc limit 1;
      if assistance_key is null then
        insert into public.booking_assistance_requests (parent_id,student_id,draft_id,reason,requirements,preferred_slots,
          pincode,remarks,contact_channel,contact_value,created_at,promised_response_by)
        values (draft.account_id,draft.student_id,draft.id,reason,requirements,preferences,
          draft.address_snapshot->>'pincode',nullif(btrim(payload->>'remarks'),''),channel,contact,at_time,at_time + interval '24 hours')
        returning id,promised_response_by into assistance_key,response_by;
        perform tutorama_private.scheduling_event(draft,'assistance_requested',jsonb_build_object('reason',reason));
        if reason = 'alternative_tutor' then
          perform tutorama_private.scheduling_event(draft,'alternative_tutor_requested',jsonb_build_object('start',hold.start_at));
        end if;
      end if;
    end if;
  end if;

  if request_key is not null and not replay then
    update public.booking_scheduling_receipts r set outcome = notice, assistance_id = assistance_key
    where r.draft_id = draft.id and r.request_id = request_key;
  end if;

  if not replay and ((operation = 'release' and hold.id = (payload->>'holdId')::uuid)
    or (operation = 'assist' and reason = 'alternative_tutor')) then
    update public.tutor_slot_holds set status = 'released', updated_at = at_time where id = hold.id;
    perform tutorama_private.scheduling_event(draft,'slot_hold_released',
      jsonb_build_object('reason',case when operation = 'assist' then reason else 'cancelled' end));
    hold := null;
    profile := null;
  end if;

  if operation = 'handoff' then
    if hold.id is null or hold.id is distinct from (payload->>'holdId')::uuid then
      notice := coalesce(notice,'slot_unavailable');
    else
      selected := hold;
      if not replay then perform tutorama_private.scheduling_event(draft,'review_handoff',jsonb_build_object('start',hold.start_at)); end if;
    end if;
  end if;

  has_selection := draft.selected_address_id is not null;
  select coalesce(jsonb_agg(tutorama_private.scheduling_address_snapshot(a) || jsonb_build_object('id',a.id)
    order by a.is_default desc,a.created_at,a.id),'[]') into addresses
    from public.student_addresses a where a.student_id = draft.student_id;
  if covered and has_selection then
    select coalesce(jsonb_agg(jsonb_build_object('start',options.starts,'available',options.available)
      order by options.starts),'[]') into slots
    from (
      select c.starts,bool_or(not tutorama_private.scheduling_conflict(
        c.tutor_id,draft.student_id,c.starts,c.starts + interval '50 minutes',at_time,draft.id,null)) as available
      from generate_series(1,7) day(offset_days)
      cross join lateral tutorama_private.booking_candidates(draft,today + day.offset_days) c
      where tutorama_private.scheduling_start_allowed(c.starts,at_time)
      group by c.starts
    ) options;
  end if;
  return jsonb_build_object('addresses',addresses,'addressId',draft.selected_address_id,'revision',draft.revision,'covered',covered,
    'slots',coalesce(slots,'[]'),'today',today,'serverNow',clock_timestamp(),'hold',profile,
    'notice',notice,'responseBy',response_by,'handoff',case when selected.id is not null then profile end);
end
$$;

revoke all on function public.booking_schedule(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.booking_schedule(uuid,text,jsonb) to authenticated;
revoke all on function tutorama_private.scheduling_lock(),
  tutorama_private.occupies_schedule(text),
  tutorama_private.scheduling_start_allowed(timestamptz,timestamptz),
  tutorama_private.scheduling_conflict(uuid,uuid,timestamptz,timestamptz,timestamptz,uuid,uuid),
  tutorama_private.guard_class_schedule(), tutorama_private.lock_scheduling_configuration(),
  tutorama_private.scheduling_event(public.booking_drafts,text,jsonb),
  tutorama_private.invalidate_booking_hold(),
  tutorama_private.scheduling_address_snapshot(public.student_addresses),
  tutorama_private.booking_candidates(public.booking_drafts,date),
  tutorama_private.booking_hold_projection(public.tutor_slot_holds,public.booking_drafts)
from public,anon,authenticated,service_role;

-- Profile credentials are provided by the PRD. Eligibility stays empty until operations verifies it.
with seed as (
  insert into public.tutors (id,full_name,status,public_profile_status,qualification,institution,languages,teaching_approach)
  values ('db162cc0-0846-4d21-bbf4-1c8efeae4313','Manas Jha','pending_review','draft','M.Sc. (Hons.) Physics',
    'BITS Pilani',array['English','Hindi'],
    'Focuses on concepts rather than memorising steps, using questions, structured problem solving and gradually harder challenges.')
  on conflict (id) do nothing returning id
)
insert into public.tutor_availability_rules(tutor_id,weekday,start_time,end_time)
select seed.id,day,
  case when day <= 5 then time '16:00' else time '11:00' end,
  case when day <= 5 then time '20:00' else time '19:00' end
from seed cross join generate_series(1,7) d(day)
on conflict do nothing;

commit;
