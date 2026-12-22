-- Synthetic checkout assertions. Transactions roll back all fixtures.
begin;
update public.launch_apartments set active = true where id = 'residency-park';

insert into public.serviceable_pincodes values ('569944','Bengaluru','Karnataka',true);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('a4400000-0000-0000-0000-000000000001','checkout@example.test',now(),'{}'),
       ('a4400000-0000-0000-0000-000000000002','other-checkout@example.test',now(),'{}'),
       ('a4400000-0000-0000-0000-000000000011','second-checkout@example.test',now(),'{}');
update public.profiles set onboarding_status = 'completed' where id::text like 'a4400000-%';
insert into public.student_profiles (id,parent_id,student_name,board,grade,onboarding_status)
values ('a4400000-0000-0000-0000-000000000003','a4400000-0000-0000-0000-000000000001','Learner','CBSE','6','completed'),
       ('a4400000-0000-0000-0000-000000000004','a4400000-0000-0000-0000-000000000011','Second learner','CBSE','6','completed'),
       ('a4400000-0000-0000-0000-000000000005','a4400000-0000-0000-0000-000000000002','Another learner','CBSE','6','completed');
insert into public.booking_drafts (id,account_id,student_id,board,grade,version_id,subject,
  learning_objective,current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,
  config_version,current_step,last_request_id)
select ('a4400000-0000-0000-0000-00000000000' || n.draft_suffix)::uuid,s.parent_id,s.id,s.board,s.grade,
  v.id,'Science','revision','grade_level','balanced',50,1,c.version,'address_timing',gen_random_uuid()
from (values (3,6),(4,7),(5,8)) n(student_suffix,draft_suffix)
join public.student_profiles s on s.id = ('a4400000-0000-0000-0000-00000000000' || n.student_suffix)::uuid
join public.curriculum_versions v on v.board = s.board and v.is_current
cross join public.active_booking_estimate_config c;

-- The launch profile is intentionally pending verification. Use test-only data.
do $$ begin
  assert not exists (select from public.tutor_booking_eligibility
    where tutor_id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313'), 'unverified launch eligibility';
end $$;
insert into public.tutors (id,full_name,status,public_profile_status,phone)
values ('a4400000-0000-0000-0000-000000000009','Test tutor A','active','published','9999999999'),
       ('a4400000-0000-0000-0000-000000000010','Test tutor B','active','draft',null);
insert into public.tutor_booking_eligibility
values ('a4400000-0000-0000-0000-000000000009','CBSE','6','Science','569944','{balanced}'),
       ('a4400000-0000-0000-0000-000000000010','CBSE','6','Science','569944','{}');
insert into public.tutor_availability_rules(tutor_id,weekday,start_time,end_time)
select t.id,d.day,case when d.day <= 5 then time '16:00' else time '11:00' end,
  case when d.day <= 5 then time '20:00' else time '19:00' end
from public.tutors t cross join generate_series(1,7) d(day) where t.id::text like 'a4400000-%';

insert into public.booking_draft_topics(draft_id,topic_id,selection_order,topic_name,external_topic_id,source_id,
  version_id,estimated_pages,sizing,applied_minutes)
select d.id,t.id,1,t.topic_name,t.external_topic_id,t.source_id,t.version_id,t.estimated_pages,t.sizing,50
from public.booking_drafts d cross join lateral (
  select * from public.active_curriculum_topics where board = d.board and grade = d.grade and subject = d.subject
  order by sequence_order,id limit 1
) t where d.id::text like 'a4400000-%';

do $$
declare
  draft uuid := 'a4400000-0000-0000-0000-000000000006';
  other_draft uuid := 'a4400000-0000-0000-0000-000000000007';
  parent uuid := 'a4400000-0000-0000-0000-000000000001';
  other_parent uuid := 'a4400000-0000-0000-0000-000000000011';
  address jsonb := '{"apartment_id":"residency-park","label":"Home","line1":"Synthetic street","pincode":"569944","city":"Bengaluru","state":"Karnataka"}';
  updated jsonb;
  held uuid;
  quote jsonb;
  intent public.booking_intents;
  lesson uuid;
  original_slot timestamptz;
  next_draft uuid;
begin
  assert not has_function_privilege('authenticated','public.review_booking(uuid,uuid,uuid,text,integer,integer)','execute');
  assert not has_function_privilege('anon','public.fulfill_booking(uuid)','execute');
  assert not has_table_privilege('authenticated','public.booking_intents','select,insert,update');
  assert not has_table_privilege('authenticated','public.booking_class_materials','select');

  perform set_config('request.jwt.claim.sub',parent::text,true);
  updated := public.booking_schedule(draft,'save_address',address || jsonb_build_object('requestId',gen_random_uuid()));
  assert not (updated->>'covered')::boolean, 'unverified address offered slots';
  insert into tutorama_private.approved_visits
    select selected_address_id,address_snapshot from public.booking_drafts where id = draft;
  updated := public.booking_schedule(draft,'state');
  select (value->>'start')::timestamptz into original_slot from jsonb_array_elements(updated->'slots')
    where (value->>'available')::boolean limit 1;
  updated := public.booking_schedule(draft,'reserve',jsonb_build_object('requestId',gen_random_uuid(),
    'addressId',updated->'addressId','revision',updated->'revision','start',original_slot));
  held := (updated->'hold'->>'id')::uuid;
  assert held is not null, 'reservation absent';
  update public.launch_apartments set active = false where id = 'residency-park';
  assert public.review_booking(parent,draft,held) is null, 'disabled apartment offered checkout';
  update public.launch_apartments set active = true where id = 'residency-park';
  assert public.review_booking(other_parent,draft,held) is null, 'foreign review readable';
  quote := public.review_booking(parent,draft,held);
  assert (quote->>'amount')::integer = 19900 and (quote->>'discount')::integer = 30000;
  assert public.review_booking(parent,draft,held,quote->>'version',1,1)->>'error' = 'requote';
  assert public.review_booking(parent,draft,held,'old-version',19900,1)->>'error' = 'requote';
  assert public.review_booking(parent,draft,held,quote->>'version',19900,999)->>'error' = 'requote';
  assert not exists(select from public.booking_intents where draft_id = draft), 'tampering created intent';

  update public.tutor_slot_holds set created_at = now() - interval '9 minutes',
    held_until = now() + interval '1 minute' where id = held;
  updated := public.review_booking(parent,draft,held,quote->>'version',19900,1);
  assert not public.parent_intro_available(parent), 'second intro available during checkout';
  assert updated->>'visitApproved' = 'true';
  assert updated->>'createOrder' = 'true', 'initial order lease absent';
  select * into strict intent from public.booking_intents where hold_id = held;
  assert intent.protected_until > intent.original_expiry and intent.protected_until <= intent.original_expiry + interval '5 minutes';
  updated := public.review_booking(parent,draft,held,quote->>'version',19900,1);
  assert updated->>'createOrder' is null and (updated->'intent'->>'protected_until')::timestamptz = intent.protected_until;
  assert tutorama_private.scheduling_conflict(intent.tutor_id,null,original_slot + interval '60 minutes',
    original_slot + interval '110 minutes',intent.original_expiry + interval '1 second',null,null),
    'protecting checkout did not extend shared buffer';
  assert not tutorama_private.scheduling_conflict(intent.tutor_id,null,original_slot + interval '60 minutes',
    original_slot + interval '110 minutes',intent.protected_until + interval '1 second',null,null),
    'checkout did not release occupancy';
  assert not exists (select from public.classes where parent_id = parent);
  update public.booking_intents set order_id = 'order_SQLfixture1',state = 'checkout_ready' where id = intent.id;

  begin
    perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture1',49900,'INR','captured');
    raise exception 'wrong amount passed';
  exception when raise_exception then
    assert sqlerrm = 'invalid_payment_evidence';
  end;
  begin
    perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture1',19900,'USD','captured');
    raise exception 'wrong currency passed';
  exception when raise_exception then
    assert sqlerrm = 'invalid_payment_evidence';
  end;

  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture1',19900,'INR','authorized');
  assert public.fulfill_booking(intent.id) is null, 'authorization created class';
  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture1',19900,'INR','failed');
  assert (select state = 'failed' and protected_until = original_expiry from public.booking_intents where id = intent.id);
  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture2',19900,'INR','captured');
  assert (select state = 'captured' and class_id is null from public.booking_intents where id = intent.id),
    'capture not durable independently of fulfillment';
  lesson := public.fulfill_booking(intent.id);
  assert lesson is not null and public.fulfill_booking(intent.id) = lesson;
  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture2',19900,'INR','authorized');
  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture2',19900,'INR','captured');
  perform public.record_booking_payment(intent.id,'order_SQLfixture1','pay_SQLfixture3',19900,'INR','captured');
  assert (select count(*) = 1 from public.classes where parent_id = parent);
  assert (select count(*) = 1 from public.booking_email_outbox where class_id = lesson);
  assert (select count(*) = 1 from public.booking_class_topics where class_id = lesson);
  assert (select count(*) = 1 from public.booking_refund_cases where intent_id = intent.id and reason = 'duplicate_capture');
  perform public.record_booking_refund('rfnd_SQLfixture1','pay_SQLfixture3',5000,'processed');
  perform public.record_booking_refund('rfnd_SQLfixture1','pay_SQLfixture3',5000,'pending');
  assert (select status = 'processed' from public.booking_refunds where id = 'rfnd_SQLfixture1');
  assert (select status = 'completed' from public.payments where provider_payment_id = 'pay_SQLfixture3');
  perform public.record_booking_refund('rfnd_SQLfixture2','pay_SQLfixture3',14900,'processed');
  assert (select status = 'refunded' from public.payments where provider_payment_id = 'pay_SQLfixture3');

  insert into public.booking_drafts(account_id,student_id,board,grade,version_id,subject,learning_objective,
    current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,config_version,current_step,last_request_id)
  select account_id,student_id,board,grade,version_id,subject,learning_objective,current_expertise_snapshot,
    challenge_level_snapshot,total_minutes,class_count,config_version,'address_timing',gen_random_uuid()
  from public.booking_drafts where id = draft returning id into next_draft;
  insert into public.booking_draft_topics
    select next_draft,topic_id,selection_order,topic_name,external_topic_id,source_id,version_id,estimated_pages,sizing,applied_minutes
    from public.booking_draft_topics where draft_id = draft;
  updated := public.booking_schedule(next_draft,'save_address',address || jsonb_build_object('requestId',gen_random_uuid()));
  assert not (updated->>'covered')::boolean, 'unverified address offered slots';
  insert into tutorama_private.approved_visits
    select selected_address_id,address_snapshot from public.booking_drafts where id = next_draft;
  updated := public.booking_schedule(next_draft,'state');
  select (value->>'start')::timestamptz into original_slot from jsonb_array_elements(updated->'slots')
    where (value->>'available')::boolean limit 1;
  updated := public.booking_schedule(next_draft,'reserve',jsonb_build_object('requestId',gen_random_uuid(),
    'addressId',updated->'addressId','revision',updated->'revision','start',original_slot));
  held := (updated->'hold'->>'id')::uuid;
  quote := public.review_booking(parent,next_draft,held);
  assert (quote->>'amount')::integer = 49900 and (quote->>'discount')::integer = 0, 'repeat price wrong';

  updated := public.review_booking(parent,next_draft,held,quote->>'version',49900,1);
  select * into strict intent from public.booking_intents where hold_id = held;
  update public.booking_intents set order_id = 'order_SQLfixture2',state = 'checkout_ready',
    protected_until = now() - interval '1 minute' where id = intent.id;
  update public.tutor_slot_holds set status = 'expired' where id = held;
  perform public.record_booking_payment(intent.id,'order_SQLfixture2','pay_SQLfixture4',49900,'INR','captured');
  assert public.fulfill_booking(intent.id) is not null, 'safe late capture did not reacquire';
  assert (select count(distinct tuition_id) = 1 from public.classes where parent_id = parent), 'repeat did not reuse tuition';

  perform set_config('request.jwt.claim.sub',other_parent::text,true);
  updated := public.booking_schedule(other_draft,'save_address',address || jsonb_build_object('requestId',gen_random_uuid()));
  assert not (updated->>'covered')::boolean, 'unverified address offered slots';
  insert into tutorama_private.approved_visits
    select selected_address_id,address_snapshot from public.booking_drafts where id = other_draft;
  updated := public.booking_schedule(other_draft,'state');
  select (value->>'start')::timestamptz into original_slot from jsonb_array_elements(updated->'slots')
    where (value->>'available')::boolean limit 1;
  updated := public.booking_schedule(other_draft,'reserve',jsonb_build_object('requestId',gen_random_uuid(),
    'addressId',updated->'addressId','revision',updated->'revision','start',original_slot));
  held := (updated->'hold'->>'id')::uuid;
  quote := public.review_booking(other_parent,other_draft,held);
  updated := public.review_booking(other_parent,other_draft,held,quote->>'version',19900,1);
  select * into strict intent from public.booking_intents where hold_id = held;
  update public.booking_intents set order_id = 'order_SQLfixture3',state = 'checkout_ready',
    protected_until = now() - interval '1 minute' where id = intent.id;
  update public.tutor_slot_holds set status = 'expired' where id = held;
  insert into public.tuitions(student_id,parent_id,tutor_id,subject,grade_snapshot)
    values(intent.student_id,intent.parent_id,intent.tutor_id,'Science','6') returning id into lesson;
  insert into public.classes(tuition_id,student_id,parent_id,tutor_id,subject_snapshot,grade_snapshot,
    scheduled_start_at,scheduled_end_at,status) values(lesson,intent.student_id,intent.parent_id,intent.tutor_id,
    'Science','6',intent.start_at,intent.end_at,'class_scheduled');
  perform public.record_booking_payment(intent.id,'order_SQLfixture3','pay_SQLfixture5',19900,'INR','captured');
  assert public.fulfill_booking(intent.id) is null, 'conflicting late capture produced a class';
  assert exists(select from public.booking_refund_cases where payment_id = 'pay_SQLfixture5');
end $$;
rollback;
