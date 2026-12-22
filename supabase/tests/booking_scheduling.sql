-- Run after the PRD 4.2 catalogue is active, on a disposable database.
begin;
update public.launch_apartments set active = true where id = 'residency-park';

insert into public.serviceable_pincodes values ('569944','Bengaluru','Karnataka',true);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('a4300000-0000-0000-0000-000000000001','schedule@example.test',now(),'{}'),
       ('a4300000-0000-0000-0000-000000000002','other-schedule@example.test',now(),'{}'),
       ('a4300000-0000-0000-0000-000000000011','second-schedule@example.test',now(),'{}');
update public.profiles set onboarding_status = 'completed' where id::text like 'a4300000-%';
insert into public.student_profiles (id,parent_id,student_name,board,grade,onboarding_status)
values ('a4300000-0000-0000-0000-000000000003','a4300000-0000-0000-0000-000000000001','Learner','CBSE','6','completed'),
       ('a4300000-0000-0000-0000-000000000004','a4300000-0000-0000-0000-000000000011','Second learner','CBSE','6','completed'),
       ('a4300000-0000-0000-0000-000000000005','a4300000-0000-0000-0000-000000000002','Another learner','CBSE','6','completed');
insert into public.booking_drafts (id,account_id,student_id,board,grade,version_id,subject,
  learning_objective,current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,
  config_version,current_step,last_request_id)
select ('a4300000-0000-0000-0000-00000000000' || n.draft_suffix)::uuid,s.parent_id,s.id,s.board,s.grade,
  v.id,'Science','revision','grade_level','balanced',50,1,c.version,'address_timing',gen_random_uuid()
from (values (3,6),(4,7),(5,8)) n(student_suffix,draft_suffix)
join public.student_profiles s on s.id = ('a4300000-0000-0000-0000-00000000000' || n.student_suffix)::uuid
join public.curriculum_versions v on v.board = s.board and v.is_current
cross join public.active_booking_estimate_config c;

-- The launch profile is intentionally pending verification. Use test-only data.
do $$ begin
  assert not exists (select from public.tutor_booking_eligibility
    where tutor_id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313'), 'unverified launch eligibility';
end $$;
insert into public.tutors (id,full_name,status,public_profile_status,phone)
values ('a4300000-0000-0000-0000-000000000009','Test tutor A','active','published','9999999999'),
       ('a4300000-0000-0000-0000-000000000010','Test tutor B','active','draft',null);
insert into public.tutor_booking_eligibility
values ('a4300000-0000-0000-0000-000000000009','CBSE','6','Science','569944','{balanced}'),
       ('a4300000-0000-0000-0000-000000000010','CBSE','6','Science','569944','{}');
insert into public.tutor_availability_rules(tutor_id,weekday,start_time,end_time)
select t.id,d.day,case when d.day <= 5 then time '16:00' else time '11:00' end,
  case when d.day <= 5 then time '20:00' else time '19:00' end
from public.tutors t cross join generate_series(1,7) d(day) where t.id::text like 'a4300000-%';

select set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000001',true);
do $$
declare
  draft_id uuid := 'a4300000-0000-0000-0000-000000000006';
  second_id uuid := 'a4300000-0000-0000-0000-000000000007';
  other_id uuid := 'a4300000-0000-0000-0000-000000000008';
  tutor_a uuid := 'a4300000-0000-0000-0000-000000000009';
  tutor_b uuid := 'a4300000-0000-0000-0000-000000000010';
  today date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  weekday date;
  weekend date;
  slot timestamptz;
  result jsonb;
  draft public.booking_drafts%rowtype;
  save_address jsonb := '{"apartment_id":"residency-park","label":"Home","line1":"Example street","city":"Bengaluru","state":"Karnataka","pincode":"569944"}';
  assist jsonb := '{"channel":"email","contact":"schedule@example.test","preferredSlots":[]}';
  request_data jsonb;
  address_id uuid;
  hold_id uuid;
  expires timestamptz;
  tuition_key uuid;
begin
  assert tutorama_private.scheduling_start_allowed('2026-12-12 16:00+05:30','2026-12-11 16:00+05:30'),
    'exact 24-hour lead was rejected';
  assert not tutorama_private.scheduling_start_allowed('2026-12-12 15:59:59.999+05:30','2026-12-11 16:00+05:30'),
    'less than 24 hours was accepted';
  assert tutorama_private.scheduling_start_allowed('2026-12-18 23:30+05:30','2026-12-11 16:00+05:30'),
    'seventh IST calendar date was rejected';
  assert not tutorama_private.scheduling_start_allowed('2026-12-19 00:00+05:30','2026-12-11 16:00+05:30'),
    'eighth IST calendar date was accepted';
  select min(d::date) into weekday from generate_series(today + 2,today + 7,'1 day') d where extract(isodow from d) <= 5;
  select min(d::date) into weekend from generate_series(today + 1,today + 7,'1 day') d where extract(isodow from d) >= 6;
  slot := (weekday + time '16:00') at time zone 'Asia/Kolkata';
  result := public.booking_schedule(draft_id,'save_address',save_address || jsonb_build_object('requestId',gen_random_uuid()));
  assert not (result->>'covered')::boolean, 'unverified address offered slots';
  insert into tutorama_private.approved_visits
    select selected_address_id,address_snapshot from public.booking_drafts where id = draft_id;
  result := public.booking_schedule(draft_id,'state');
  address_id := (result->>'addressId')::uuid;
  assert (result->>'covered')::boolean and jsonb_array_length(result->'addresses') = 1, 'address not saved';
  assert not exists (select from jsonb_array_elements(result->'slots') x
    where (x->>'start')::timestamptz < clock_timestamp() + interval '23 hours 59 minutes'
      or ((x->>'start')::timestamptz at time zone 'Asia/Kolkata')::date not between today+1 and today+7),
    'lead or horizon violated';

  select * into draft from public.booking_drafts d where d.id = draft_id;
  assert (select max(starts at time zone 'Asia/Kolkata')::time = time '19:00'
    from tutorama_private.booking_candidates(draft,weekday)), 'weekday closing boundary';
  assert (select max(starts at time zone 'Asia/Kolkata')::time = time '18:00'
    from tutorama_private.booking_candidates(draft,weekend)), 'weekend closing boundary';
  assert not exists (select from tutorama_private.booking_candidates(draft,weekday) c where c.tutor_id = tutor_b),
    'unpublished tutor leaked';
  draft.board := 'ICSE';
  assert not exists (select from tutorama_private.booking_candidates(draft,weekday)), 'CBSE coverage was inferred for ICSE';
  draft.board := 'CBSE';

  insert into public.tutor_availability_exceptions(tutor_id,local_date,start_time,end_time,kind)
    values (tutor_a,weekday,time '10:00',time '12:00','available'),
           (tutor_a,weekday,time '10:30',time '11:00','unavailable');
  assert not exists (select from tutorama_private.booking_candidates(draft,weekday) c
    where c.starts at time zone 'Asia/Kolkata' = weekday + time '10:00'), 'leave failed to override extra hours';
  assert exists (select from tutorama_private.booking_candidates(draft,weekday) c
    where c.starts at time zone 'Asia/Kolkata' = weekday + time '11:00'), 'touching end of leave should be usable';

  request_data := jsonb_build_object('requestId',gen_random_uuid(),'start',slot,'addressId',address_id,'revision',1);
  result := public.booking_schedule(draft_id,'reserve',request_data);
  hold_id := (result->'hold'->>'id')::uuid;
  expires := (result->'hold'->>'expiresAt')::timestamptz;
  assert hold_id is not null and result->'hold'->>'tutorId' = tutor_a::text, 'eligible hold missing';
  assert result->'hold'->'tutor'->>'phone' is null, 'private contact exposed';
  assert (select held_until - created_at = interval '10 minutes' from public.tutor_slot_holds where id = hold_id),
    'incorrect hold duration';
  assert (public.booking_schedule(draft_id,'reserve',request_data)->'hold'->>'expiresAt')::timestamptz = expires,
    'retry extended hold';
  assert (public.booking_schedule(draft_id,'state')->'hold'->>'expiresAt')::timestamptz = expires, 'resume extended hold';
  result := public.booking_schedule(draft_id,'reserve',
    request_data || jsonb_build_object('requestId',gen_random_uuid(),'start',slot + interval '12 hours'));
  assert (result->'hold'->>'id')::uuid = hold_id and result->>'notice' = 'slot_unavailable', 'failed replacement lost original hold';
  assert tutorama_private.scheduling_conflict(tutor_a,draft.student_id,slot+interval '30 minutes',slot+interval '80 minutes',now(),null,null),
    'overlap with same tutor';
  assert tutorama_private.scheduling_conflict(tutor_a,draft.student_id,slot+interval '60 minutes',slot+interval '110 minutes',now(),null,null),
    'shared gap was ignored';
  assert not tutorama_private.scheduling_conflict(tutor_a,draft.student_id,slot+interval '80 minutes',slot+interval '130 minutes',now(),null,null),
    'exact gap rejected';
  assert tutorama_private.scheduling_conflict(tutor_b,draft.student_id,slot,slot+interval '50 minutes',now(),null,null),
    'same student with different tutor allowed';

  insert into public.tuitions (student_id,parent_id,subject,grade_snapshot,tutor_id)
    values (draft.student_id,draft.account_id,draft.subject,draft.grade,tutor_a) returning id into tuition_key;
  begin
    insert into public.classes(tuition_id,student_id,parent_id,tutor_id,subject_snapshot,grade_snapshot,
      scheduled_start_at,scheduled_end_at,status)
    values (tuition_key,draft.student_id,draft.account_id,tutor_a,draft.subject,draft.grade,slot,
      slot+interval '50 minutes','class_scheduled');
    raise exception 'class write bypassed reservation';
  exception when exclusion_violation then null;
  end;

  result := public.booking_schedule(draft_id,'handoff',jsonb_build_object('requestId',gen_random_uuid(),'holdId',hold_id));
  assert (result->'handoff'->>'id')::uuid = hold_id and result->'handoff'->'addressSnapshot'->>'pincode' = '569944',
    'handoff missing active hold or snapshot';
  assert not exists (select from public.classes where student_id = draft.student_id), 'handoff created class';

  perform set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000011',true);
  result := public.booking_schedule(second_id,'save_address',save_address || jsonb_build_object('requestId',gen_random_uuid()));
  assert not (result->>'covered')::boolean, 'unverified address offered slots';
  insert into tutorama_private.approved_visits
    select selected_address_id,address_snapshot from public.booking_drafts where id = second_id;
  result := public.booking_schedule(second_id,'state');
  request_data := request_data || jsonb_build_object('requestId',gen_random_uuid(),'addressId',result->>'addressId');
  result := public.booking_schedule(second_id,'reserve',request_data);
  assert result->>'notice' = 'slot_unavailable', 'same tutor double-reserved';
  update public.tutors set public_profile_status = 'published' where id = tutor_b;
  result := public.booking_schedule(second_id,'reserve',request_data || jsonb_build_object('requestId',gen_random_uuid()));
  assert (result->'hold'->>'tutorId')::uuid = tutor_b, 'different students with different tutors should overlap';

  perform set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000001',true);
  request_data := assist || jsonb_build_object('reason','alternative_tutor','holdId',hold_id,'requestId',gen_random_uuid(),
    'addressId',address_id,'revision',1);
  result := public.booking_schedule(draft_id,'assist',request_data);
  assert result->>'hold' is null and result->>'responseBy' is not null, 'alternative tutor did not release and request';
  assert public.booking_schedule(draft_id,'assist',request_data)->>'responseBy' = result->>'responseBy', 'assistance retry changed deadline';
  assert (select count(*) = 1 and bool_and(promised_response_by - created_at = interval '24 hours')
    from public.booking_assistance_requests r where r.draft_id = draft.id and reason = 'alternative_tutor'),
    'assistance SLA or idempotency';

  request_data := assist || jsonb_build_object('reason','no_slots','requestId',gen_random_uuid(),'addressId',address_id,'revision',1,
    'preferredSlots',jsonb_build_array(to_char(weekday + time '17:30','YYYY-MM-DD"T"HH24:MI')));
  result := public.booking_schedule(draft_id,'assist',request_data);
  assert result->>'responseBy' is not null, 'no-slot assistance failed';
  assert public.booking_schedule(draft_id,'assist',request_data || jsonb_build_object('requestId',gen_random_uuid()))
    ->>'responseBy' = result->>'responseBy', 'identical open request was not reused';

  result := public.booking_schedule(draft_id,'save_address',save_address ||
    jsonb_build_object('requestId',gen_random_uuid(),'label','Other home','pincode','110001','city','New Delhi','state','Delhi'));
  assert not (result->>'covered')::boolean and jsonb_array_length(result->'slots') = 0
    and jsonb_array_length(result->'addresses') = 2, 'unsupported address could not be saved or showed slots';
  result := public.booking_schedule(draft_id,'assist',assist || jsonb_build_object('reason','unsupported_area',
    'requestId',gen_random_uuid(),'addressId',result->>'addressId','revision',1));
  assert result->>'responseBy' is not null, 'area request required a timing';

  update public.tutor_slot_holds set created_at = now()-interval '11 minutes',held_until = now()-interval '1 minute'
    where booking_draft_id = second_id and status = 'active';
  assert not tutorama_private.scheduling_conflict(tutor_b,null,slot,slot+interval '50 minutes',now(),null,null),
    'expired hold still blocks';
  perform set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000011',true);
  result := public.booking_schedule(second_id,'state');
  assert result->>'notice' = 'expired' and result->>'hold' is null and result->>'addressId' is not null,
    'expiry did not preserve draft address';

  perform set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000001',true);
  result := public.booking_schedule(draft_id,'select_address',jsonb_build_object('requestId',gen_random_uuid(),'id',address_id));
  result := public.booking_schedule(draft_id,'reserve',jsonb_build_object('requestId',gen_random_uuid(),'start',slot,
    'addressId',address_id,'revision',1));
  assert result->>'hold' is not null, 'fixture reserve failed';
  result := public.booking_schedule(draft_id,'save_address',save_address || jsonb_build_object('requestId',gen_random_uuid(),
    'id',address_id,'line1','Edited street'));
  assert result->>'hold' is null and result->>'addressId' = address_id::text, 'selected address edit did not invalidate';
  assert not (result->>'covered')::boolean, 'edited street retained approval';
  update tutorama_private.approved_visits v set verified_snapshot = d.address_snapshot
    from public.booking_drafts d where d.id = draft_id and v.address_id = d.selected_address_id;

  result := public.booking_schedule(draft_id,'reserve',jsonb_build_object('requestId',gen_random_uuid(),'start',slot,
    'addressId',address_id,'revision',1));
  assert result->>'hold' is not null, 'fixture reserve after edit failed';
  update public.booking_drafts set revision = revision + 1 where id = draft.id;
  assert public.booking_schedule(draft_id,'state')->>'hold' is null, 'learning change retained stale hold';

  result := public.booking_schedule(draft_id,'reserve',jsonb_build_object('requestId',gen_random_uuid(),'start',slot,
    'addressId',address_id,'revision',2));
  hold_id := (result->'hold'->>'id')::uuid;
  result := public.booking_schedule(draft_id,'reserve',jsonb_build_object('requestId',gen_random_uuid(),'start',slot + interval '90 minutes',
    'addressId',address_id,'revision',2));
  assert result->'hold'->>'id' is not null and (result->'hold'->>'id')::uuid <> hold_id,
    'successful replacement did not create a new hold';
  assert (select status = 'released' from public.tutor_slot_holds where id = hold_id), 'old hold not released';

  hold_id := (result->'hold'->>'id')::uuid;
  insert into public.tutor_availability_exceptions(tutor_id,local_date,kind) values (tutor_a,weekday,'unavailable');
  result := public.booking_schedule(draft_id,'handoff',jsonb_build_object('requestId',gen_random_uuid(),'holdId',hold_id));
  assert result->>'hold' is null and result->>'handoff' is null and result->>'notice' = 'availability_changed',
    'review handed off a hold after leave was added';
  assert result->>'addressId' = address_id::text, 'availability change discarded the address';

  begin
    perform public.booking_schedule(other_id,'state');
    raise exception 'other parent draft was exposed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000002',true);
  begin
    perform public.booking_schedule(other_id,'select_address',jsonb_build_object('requestId',gen_random_uuid(),'id',address_id));
    raise exception 'other parent address was selectable';
  exception when insufficient_privilege then null;
  end;
end
$$;

set local role authenticated;
do $$ begin
  begin
    perform from public.student_addresses;
    raise exception 'direct address read was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.tutor_slot_holds set held_until = now();
    raise exception 'direct hold mutation was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
