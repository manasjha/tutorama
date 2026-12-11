-- Run after activating the baseline on a disposable Supabase database.
begin;

do $$
declare
  original_ids uuid[];
  import_rows jsonb;
  report record;
begin
  select array_agg(id order by external_topic_id) into original_ids from public.active_curriculum_topics;
  assert cardinality(original_ids) = 433, 'expected all active topics';
  assert (select count(distinct (board,grade)) = 10 from public.active_curriculum_topics), '10 combinations';
  select jsonb_agg(jsonb_build_object('topic_id',external_topic_id,'board',board,'class',grade,'subject',subject,
    'topic_name',topic_name,'display_order',sequence_order,'academic_year',academic_year,'is_active','TRUE',
    'source_id',source_id,'textbook_part_or_discipline',topic_group,'source_sequence',source_sequence,
    'estimated_pages',estimated_pages,'sizing',sizing,'page_count_basis',page_count_basis) order by external_topic_id)
    into import_rows from public.active_curriculum_topics;
  select * into report from public.import_topics_bank(import_rows, true);
  assert report.inserted = 0 and report.updated = 0 and report.unchanged = 433, 'repeat import changed rows';
  assert original_ids = (select array_agg(id order by external_topic_id) from public.active_curriculum_topics), 'UUIDs changed';
  begin
    perform public.import_topics_bank(jsonb_set(import_rows,'{0,sizing}','"invalid"'),true);
    raise exception 'Invalid baseline accepted';
  exception when check_violation then
    null;
  end;
  assert original_ids = (select array_agg(id order by external_topic_id) from public.active_curriculum_topics), 'invalid import altered catalogue';
  perform public.import_topics_bank(jsonb_set(import_rows,'{0,is_active}','"FALSE"'),true);
  assert (select count(*) = 432 from public.active_curriculum_topics), 'inactive row still visible';
  assert (select count(*) = 433 from public.topics where curriculum_version_id is not null), 'row removed';
end;
$$;
rollback;
