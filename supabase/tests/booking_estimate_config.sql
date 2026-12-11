-- Apply all migrations and activate the disposable curriculum before running as postgres.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('a4250000-0000-0000-0000-000000000001','estimate-prd42@example.test',now(),'{}');
insert into public.student_profiles(parent_id,student_name,board,grade,onboarding_status)
values ('a4250000-0000-0000-0000-000000000001','Estimate learner','CBSE','6','completed');

create temp table estimate_fixture AS
select array[a.id,b.id] as topic_ids
from public.active_curriculum_topics a
join public.active_curriculum_topics b on a.id < b.id and (a.board,a.grade,a.subject) = (b.board,b.grade,b.subject)
where (a.board,a.grade,a.subject) = ('CBSE','6','Science')
  and public.booking_estimate(a.estimated_pages,a.sizing,'grade_level','balanced')
    + public.booking_estimate(b.estimated_pages,b.sizing,'grade_level','balanced') = 70
  and a.sizing <> 'High' and b.sizing <> 'High'
limit 1;
grant select on estimate_fixture to authenticated;

set local role anon;
do $$
begin
  begin
    perform from public.active_booking_estimate_config;
    raise exception 'Anonymous configuration read unexpectedly permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a4250000-0000-0000-0000-000000000001',true);
do $$
declare
  result jsonb;
begin
  assert (select version = '2026-27-v1' and page_rates = '{"Low":1,"Medium":2,"High":3}'::jsonb
    from public.active_booking_estimate_config), 'approved baseline';
  begin
    update public.booking_estimate_policy set active_version='2026-27-v1';
    raise exception 'Authenticated activation unexpectedly permitted';
  exception when insufficient_privilege then null;
  end;
  result := public.save_booking_draft(jsonb_build_object(
    'subject','Science', 'objective','revision', 'expertise','grade_level', 'challenge','balanced',
    'complete',true, 'topicIds',(select topic_ids from estimate_fixture), 'requestId',gen_random_uuid(),
    'configVersion','2026-27-v1'));
  assert (result->>'minutes')::int = 70 and result->>'configVersion' = '2026-27-v1', 'initial draft estimate';
end;
$$;
reset role;

do $$
begin
  begin
    update public.booking_estimate_versions set page_rates='{"Low":2,"Medium":2,"High":3}';
    raise exception 'Edit unexpectedly permitted';
  exception when raise_exception then
    if sqlerrm not like 'Estimate versions are immutable%' then raise; end if;
  end;
  begin
    insert into public.booking_estimate_versions
    select 'incomplete', '{"Low":1,"Medium":2}', expertise_percent, challenge_percent
    from public.booking_estimate_versions where version='2026-27-v1';
    raise exception 'Incomplete factors accepted';
  exception when check_violation then null;
  end;
end;
$$;

insert into public.booking_estimate_versions
select '2026-27-test-update', '{"Low":2,"Medium":3,"High":4}', expertise_percent,
  jsonb_set(challenge_percent,'{balanced}','110')
from public.booking_estimate_versions where version='2026-27-v1';
update public.booking_estimate_policy set active_version='2026-27-test-update';

set local role authenticated;
do $$
declare
  request jsonb;
  result jsonb;
begin
  select jsonb_build_object('id',id,'revision',revision,'subject',subject,'objective',learning_objective,
    'expertise',current_expertise_snapshot,'challenge',challenge_level_snapshot,'complete',true,
    'requestId',last_request_id,'configVersion',config_version, 'topicIds',(select topic_ids from estimate_fixture))
    into request from public.booking_drafts;
  begin
    perform public.save_booking_draft(request);
    raise exception 'Stale configuration unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm <> 'booking_estimate_changed' then raise; end if;
  end;
  request := request || jsonb_build_object('requestId',gen_random_uuid(),'configVersion','2026-27-test-update');
  begin
    perform public.save_booking_draft(request);
    raise exception 'Revised estimate above 70 unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm <> 'booking_topic_time' then raise; end if;
  end;
  assert (select total_minutes=70 and config_version='2026-27-v1' and revision=1 from public.booking_drafts),
    'estimate rejection changed saved draft';
  assert (select sum(applied_minutes)=70 from public.booking_draft_topics), 'original topic estimates changed';
  result := public.save_booking_draft(request || jsonb_build_object(
    'topicIds',jsonb_build_array(request->'topicIds'->0)));
  assert (result->>'completed')::boolean and result->>'configVersion' = '2026-27-test-update', 'repriced draft did not complete';
  assert (select catalogue_history->0->>'config_version' = '2026-27-v1'
      and (catalogue_history->0->>'total_minutes')::integer = 70
      and jsonb_array_length(catalogue_history->0->'topics') = 2
    from public.booking_drafts), 'prior draft snapshots lost';
  assert (select t.applied_minutes = public.booking_estimate(c.estimated_pages,c.sizing,'grade_level','balanced')
    from public.booking_draft_topics t join public.active_curriculum_topics c on t.topic_id = c.id),
    'recommendation differs from authoritative configuration';
end;
$$;

rollback;
