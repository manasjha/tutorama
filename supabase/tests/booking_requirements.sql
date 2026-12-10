-- Run after activating the baseline on a disposable Supabase database.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('a4200000-0000-0000-0000-000000000001','legacy-prd42@example.test',now(),'{}');
update public.profiles set onboarding_status='completed' where id='a4200000-0000-0000-0000-000000000001';
insert into public.student_profiles(id,parent_id,student_name,board,grade,onboarding_status,learning_goals)
values ('a4200000-0000-0000-0000-000000000002','a4200000-0000-0000-0000-000000000001',
  'Legacy learner','Other','Class 6','completed',array['Strengthen fundamentals']);
insert into public.student_subject_preferences(student_id,subject,current_expertise,desired_challenge)
values ('a4200000-0000-0000-0000-000000000002','Maths','strong','stretch');

set local role authenticated;
select set_config('request.jwt.claim.sub','a4200000-0000-0000-0000-000000000001',true);
do $$
declare
  base jsonb := '{"configVersion":"2026-27-v1","subject":"Science","objective":"revision","expertise":"grade_level","challenge":"balanced","complete":true}';
  topic_pair uuid[];
  result jsonb;
  request_id uuid := gen_random_uuid();
begin
  assert (select board = 'Other' from public.student_profiles), 'legacy board was changed';
  perform public.save_learning_profile('1','{"student_name":"Legacy learner","board":"CBSE","grade":"6"}');
  assert (select id = 'a4200000-0000-0000-0000-000000000002' from public.student_profiles), 'student was replaced';
  assert (select current_expertise = 'strong' and is_preferred from public.student_subject_preferences where subject='Maths'), 'compatible preference lost';
  perform public.save_learning_profile('2','{"subjects":[{"subject":"Mathematics","current_expertise":"strong","desired_challenge":"stretch"}]}');
  perform public.save_learning_profile('3','{"learning_goals":["Strengthen fundamentals"]}');
  assert (select not is_preferred from public.student_subject_preferences where subject='Maths'), 'legacy preference not retained';

  select array[a.id,b.id] into topic_pair from public.active_curriculum_topics a
  join public.active_curriculum_topics b on a.id < b.id and (a.board,a.grade,a.subject) = (b.board,b.grade,b.subject)
  where (a.board,a.grade,a.subject) = ('CBSE','6','Science')
    and public.booking_estimate(a.estimated_pages,a.sizing,'grade_level','balanced')
      + public.booking_estimate(b.estimated_pages,b.sizing,'grade_level','balanced') = 80 limit 1;
  assert cardinality(topic_pair) = 2, 'expected baseline test pair';
  begin
    perform public.save_booking_draft(base || jsonb_build_object('topicIds',topic_pair,'requestId', request_id));
    raise exception '80 minutes accepted';
  exception when raise_exception then
    if sqlerrm <> 'booking_topic_time' then raise; end if;
  end;

  select array[a.id,b.id] into topic_pair from public.active_curriculum_topics a
  join public.active_curriculum_topics b on a.id < b.id and (a.board,a.grade,a.subject) = (b.board,b.grade,b.subject)
  where (a.board,a.grade,a.subject) = ('CBSE','6','Science')
    and public.booking_estimate(a.estimated_pages,a.sizing,'grade_level','balanced')
      + public.booking_estimate(b.estimated_pages,b.sizing,'grade_level','balanced') = 70 limit 1;
  assert cardinality(topic_pair) = 2, 'expected baseline test pair';
  base := base || jsonb_build_object('topicIds',topic_pair,'requestId',request_id);
  result := public.save_booking_draft(base);
  assert (result->>'minutes')::int = 70 and (result->>'classes')::int = 2, '70-minute boundary';
  assert (result->>'completed')::boolean, 'completion was not recorded';
  assert not (public.save_booking_draft(base)->>'completed')::boolean, 'duplicate completion';
  assert (select count(*) = 1 and bool_and(revision=1) from public.booking_drafts), 'duplicate write';
  assert (select count(*) = 2 from public.booking_draft_topics), 'topic snapshots missing';
  assert (select count(*) = 0 from public.classes), 'class unexpectedly created';
  assert (select first_class_offer_status = 'eligible' from public.student_profiles), 'offer unexpectedly consumed';
end;
$$;

rollback;
