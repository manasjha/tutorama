begin;

alter table public.pricing_config add column booking_version text unique;
update public.pricing_config set is_active = false where is_active and duration_minutes = 50;
create unique index booking_price_active on public.pricing_config(duration_minutes) where is_active;
insert into public.pricing_config(booking_version,regular_price_paise,first_class_discount_paise,currency,duration_minutes)
  values ('2026-12-v1',49900,30000,'INR',50);

alter table public.booking_drafts drop constraint booking_drafts_status_check;
alter table public.booking_drafts add check (status in ('active','expired','converted'));
alter table public.tuitions add column booking_board text;

create table public.booking_intents (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.booking_drafts,
  hold_id uuid not null unique references public.tutor_slot_holds,
  parent_id uuid not null references public.profiles,
  student_id uuid not null references public.student_profiles,
  tutor_id uuid not null references public.tutors,
  revision integer not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  original_expiry timestamptz not null,
  protected_until timestamptz not null,
  mode text not null check (mode = 'test'),
  pricing_version text not null references public.pricing_config(booking_version),
  regular integer not null,
  discount integer not null,
  amount integer generated always as (regular - discount) stored,
  currency text not null check (currency = 'INR'),
  snapshot jsonb not null,
  order_id text unique,
  captured_payment_id text unique,
  class_id uuid unique references public.classes,
  state text not null default 'creating_order' check (state in
    ('creating_order','checkout_ready','pending','failed','expired','captured','fulfilled','refund_required')),
  exception text,
  created_at timestamptz not null default clock_timestamp(),
  checked_at timestamptz
);
create index booking_intents_student on public.booking_intents(student_id,created_at desc);
create index booking_protected_tutor on public.booking_intents(tutor_id,protected_until);
create index booking_intents_parent on public.booking_intents(parent_id,created_at desc);

alter table public.payments add column booking_intent_id uuid references public.booking_intents;
create unique index razorpay_test_payment_key on public.payments(provider_payment_id) where provider = 'razorpay_test';

create table public.booking_class_topics (
  class_id uuid not null references public.classes on delete cascade,
  topic_id uuid not null references public.topics,
  snapshot jsonb not null,
  primary key (class_id,topic_id)
);
create table public.booking_class_materials (
  class_id uuid not null references public.classes on delete cascade,
  attachment_id uuid not null references public.booking_attachments,
  primary key (class_id,attachment_id)
);
create table public.booking_gateway_events (
  id text primary key,
  event_type text not null,
  order_id text,
  payment_id text,
  refund_id text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  attempts integer not null default 0
);
create table public.booking_refund_cases (
  payment_id text primary key,
  intent_id uuid not null references public.booking_intents,
  amount integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create table public.booking_refunds (
  id text primary key,
  payment_id text not null,
  amount integer not null,
  status text not null check (status in ('pending','processed','failed')),
  checked_at timestamptz not null default now()
);
create table public.booking_email_outbox (
  class_id uuid primary key references public.classes,
  intent_id uuid not null references public.booking_intents,
  attempts integer not null default 0,
  next_attempt timestamptz not null default now(),
  sent_at timestamptz
);
do $$
declare name text;
begin
  foreach name in array array['booking_intents','booking_class_topics','booking_class_materials',
    'booking_gateway_events','booking_refund_cases','booking_refunds','booking_email_outbox']
  loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public, anon, authenticated',name);
    execute format('grant select, insert, update on public.%I to service_role',name);
  end loop;
end $$;

-- The existing class guard and all PRD 4.3 slot searches use this function.
alter function tutorama_private.scheduling_conflict(uuid,uuid,timestamptz,timestamptz,timestamptz,uuid,uuid)
  rename to scheduling_conflict_before_checkout;
create function tutorama_private.scheduling_conflict(
  tutor_key uuid, student_key uuid, starts timestamptz, ends timestamptz,
  at_time timestamptz, excluded_draft uuid, excluded_class uuid
) returns boolean language sql volatile set search_path = '' as $$
  select tutorama_private.scheduling_conflict_before_checkout(
    tutor_key,student_key,starts,ends,at_time,excluded_draft,excluded_class)
    or exists (
      select from public.booking_intents i
      where i.state in ('creating_order','checkout_ready','pending','captured')
        and i.protected_until > at_time and i.draft_id is distinct from excluded_draft
        and ((i.tutor_id = tutor_key and starts < i.end_at + interval '30 minutes'
              and ends > i.start_at - interval '30 minutes')
          or (i.student_id = student_key and starts < i.end_at and ends > i.start_at))
    )
$$;

create function tutorama_private.guard_checkout_edits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform tutorama_private.scheduling_lock();
  if exists (select from public.booking_intents i where i.draft_id = old.id
    and (i.state in ('creating_order','pending','captured','refund_required')
      or (i.state in ('checkout_ready','failed') and i.protected_until > clock_timestamp()))) then
    raise exception 'checkout_in_progress';
  end if;
  return new;
end $$;
create trigger guard_checkout_edits before update of revision,selected_address_id,status on public.booking_drafts
for each row when (old.revision is distinct from new.revision or
  old.selected_address_id is distinct from new.selected_address_id or
  (old.status is distinct from new.status and new.status = 'expired'))
execute function tutorama_private.guard_checkout_edits();

create function tutorama_private.guard_checkout_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform tutorama_private.scheduling_lock();
  if exists (select from public.booking_intents i where i.draft_id = new.booking_draft_id
    and (i.state in ('creating_order','pending','captured','refund_required')
      or (i.state in ('checkout_ready','failed') and i.protected_until > clock_timestamp()))) then
    raise exception 'checkout_in_progress';
  end if;
  return new;
end $$;
create trigger guard_checkout_hold before insert on public.tutor_slot_holds
for each row execute function tutorama_private.guard_checkout_hold();

create function tutorama_private.guard_checkout_material() returns trigger
language plpgsql security definer set search_path = '' as $$
declare draft_key uuid := case when tg_op = 'INSERT' then new.draft_id else old.draft_id end;
begin
  if exists (select from public.booking_intents i where i.draft_id = draft_key
    and (i.state in ('creating_order','pending','captured','refund_required')
      or (i.state in ('checkout_ready','failed') and i.protected_until > clock_timestamp()))) then
    raise exception 'checkout_in_progress';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger guard_checkout_material before insert or update or delete on public.booking_attachments
for each row execute function tutorama_private.guard_checkout_material();

create function public.review_booking(owner_key uuid, draft_key uuid, hold_key uuid,
  accepted_version text default null, accepted_amount integer default null, accepted_revision integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.booking_drafts;
  h public.tutor_slot_holds;
  i public.booking_intents;
  price public.pricing_config;
  projection jsonb;
  topics jsonb;
  materials jsonb;
  student_name text;
  at_time timestamptz;
  price_discount integer;
begin
  select * into d from public.booking_drafts where id = draft_key and account_id = owner_key for update;
  if not found then return null; end if;
  perform tutorama_private.scheduling_lock();
  at_time := clock_timestamp();
  select * into i from public.booking_intents where draft_id = d.id and hold_id = hold_key;
  if found then return jsonb_build_object('intent',to_jsonb(i),'serverNow',at_time); end if;

  if exists (select from public.booking_intents x where x.student_id = d.student_id
    and (x.state in ('creating_order','pending','captured','refund_required')
      or (x.state in ('checkout_ready','failed') and x.protected_until > at_time)))
  then return jsonb_build_object('error','unresolved'); end if;

  select * into h from public.tutor_slot_holds where id = hold_key and booking_draft_id = d.id
    and held_until > at_time and status = 'active';
  if not found or d.status <> 'active' or d.expires_at <= at_time or d.current_step <> 'address_timing'
    or not exists (select from public.active_booking_estimate_config where version = d.config_version)
    or not exists (select from public.student_addresses a join public.serviceable_pincodes p
      on p.pincode = a.pincode and p.active and lower(p.city) = lower(a.city) and lower(p.state) = lower(a.state)
      where a.id = d.selected_address_id and a.student_id = d.student_id
        and tutorama_private.scheduling_address_snapshot(a) = d.address_snapshot)
    or tutorama_private.scheduling_conflict(h.tutor_id,h.student_id,h.start_at,h.end_at,at_time,d.id,null)
  then return null; end if;

  projection := tutorama_private.booking_hold_projection(h,d);
  if projection is null then return null; end if;
  select s.student_name into student_name from public.student_profiles s where s.id = d.student_id
    and s.parent_id = owner_key and s.board = d.board and regexp_replace(s.grade,'^Class ','') = d.grade;
  if not found then return null; end if;
  select jsonb_agg(to_jsonb(t) || jsonb_build_object('keyConcepts',c.key_concepts) order by t.selection_order)
    into topics from public.booking_draft_topics t left join public.active_curriculum_topics c
      on c.id = t.topic_id and c.version_id = d.version_id and c.board = d.board and c.grade = d.grade
      and c.subject = d.subject and c.topic_name = t.topic_name and c.source_id = t.source_id
      and c.estimated_pages = t.estimated_pages and c.sizing = t.sizing
    where t.draft_id = d.id having count(*) between 1 and 2 and count(*) = count(c.id);
  if topics is null or exists (select from public.booking_attachments where draft_id = d.id and state = 'pending')
    then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'filename',filename) order by created_at),'[]') into materials
    from public.booking_attachments where draft_id = d.id and account_id = owner_key and state = 'ready';
  projection := projection || jsonb_build_object('studentName',student_name,'board',d.board,'grade',d.grade,
    'subject',d.subject,'curriculumVersion',d.version_id,'objective',d.learning_objective,
    'challenge',d.challenge_level_snapshot,'expertise',d.current_expertise_snapshot,
    'requirement',d.learning_requirement,'minutes',d.total_minutes,'classes',d.class_count,
    'topics',topics,'materials',materials,'avatar',(select avatar_url from public.tutors where id = h.tutor_id));
  select * into strict price from public.pricing_config where is_active and duration_minutes = 50 and effective_at <= at_time;
  price_discount := case when exists (select from public.booking_intents x where x.student_id = d.student_id
    and x.mode = 'test' and x.discount > 0 and x.class_id is not null) then 0 else price.first_class_discount_paise end;
  if accepted_version is null then
    perform tutorama_private.scheduling_event(d,'booking_review_viewed',
      jsonb_build_object('price_version',price.booking_version,'offer',price_discount > 0,'mode','test'));
    return jsonb_build_object('snapshot',projection,'revision',d.revision,'version',price.booking_version,
      'regular',price.regular_price_paise,'discount',price_discount,'amount',price.regular_price_paise-price_discount,
      'currency',price.currency,'serverNow',at_time);
  end if;
  if accepted_revision is distinct from d.revision or accepted_amount is distinct from price.regular_price_paise-price_discount
    or accepted_version is distinct from price.booking_version then return jsonb_build_object('error','requote'); end if;
  insert into public.booking_intents(draft_id,hold_id,parent_id,student_id,tutor_id,revision,start_at,end_at,
    original_expiry,protected_until,mode,pricing_version,regular,discount,currency,snapshot)
  values (d.id,h.id,owner_key,d.student_id,h.tutor_id,d.revision,h.start_at,h.end_at,h.held_until,
    least(h.held_until+interval '5 minutes',greatest(h.held_until,at_time+interval '5 minutes')),
    'test',price.booking_version,price.regular_price_paise,price_discount,price.currency,projection)
  returning * into i;
  perform tutorama_private.scheduling_event(d,'payment_attempt_created',
    jsonb_build_object('intent_id',i.id,'amount',i.amount,'currency','INR','mode','test','provider','razorpay'));
  return jsonb_build_object('intent',to_jsonb(i),'createOrder',true,'serverNow',at_time);
end $$;

create function public.record_booking_payment(intent_key uuid, order_key text, payment_key text,
  amount_paid integer, currency_code text, payment_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.booking_intents;
begin
  select * into strict i from public.booking_intents where id = intent_key for update;
  if i.order_id is distinct from order_key or i.amount <> amount_paid or i.currency <> currency_code
    or payment_state not in ('authorized','failed','captured','refunded') or payment_key is null then
    raise exception 'invalid_payment_evidence';
  end if;
  update public.booking_intents set checked_at = clock_timestamp() where id = i.id;
  if payment_state in ('authorized','failed') then
    update public.booking_intents set state = case when payment_state = 'authorized' then 'pending' else 'failed' end,
      protected_until = case when payment_state = 'failed' then original_expiry else protected_until end
    where id = i.id and (state in ('checkout_ready','failed','expired')
      or (state = 'pending' and exception = payment_key));
    if payment_state = 'authorized' then
      update public.booking_intents set exception = payment_key where id = i.id and state = 'pending';
    end if;
    return;
  end if;
  insert into public.payments(parent_id,student_id,booking_intent_id,amount_in_paise,currency,status,provider,
    provider_order_id,provider_payment_id)
  values (i.parent_id,i.student_id,i.id,i.amount,i.currency,
    case when payment_state = 'refunded' then 'refunded' else 'completed' end,'razorpay_test',order_key,payment_key)
  on conflict (provider_payment_id) where provider = 'razorpay_test' do update
    set status = case when payment_state = 'refunded' then 'refunded' else payments.status end,
      updated_at = now()
    where payments.booking_intent_id = i.id;
  if not found then raise exception 'payment_assigned_elsewhere'; end if;
  if i.captured_payment_id is null then
    update public.booking_intents set captured_payment_id = payment_key,
      state = case when payment_state = 'refunded' then 'refund_required' else 'captured' end,
      exception = case when payment_state = 'refunded' then 'already_refunded' end where id = i.id;
    insert into public.events(user_id,event_name,page_path,properties)
      values(i.parent_id,'payment_captured','/classes',jsonb_build_object('intent_id',i.id,'amount',i.amount,'mode',i.mode));
  elsif i.captured_payment_id <> payment_key then
    insert into public.booking_refund_cases(payment_id,intent_id,amount,reason)
      values(payment_key,i.id,i.amount,'duplicate_capture') on conflict do nothing;
  elsif payment_state = 'refunded' and i.state = 'captured' then
    update public.booking_intents set state = 'refund_required',exception = 'already_refunded' where id = i.id;
  end if;
end $$;

create function public.fulfill_booking(intent_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  i public.booking_intents;
  d public.booking_drafts;
  tuition_key uuid;
  class_key uuid;
  at_time timestamptz;
  late boolean;
begin
  select * into strict i from public.booking_intents where id = intent_key;
  select * into strict d from public.booking_drafts where id = i.draft_id for update;
  perform tutorama_private.scheduling_lock();
  select * into strict i from public.booking_intents where id = intent_key for update;
  if i.state <> 'captured' then return i.class_id; end if;
  at_time := clock_timestamp();
  late := i.protected_until <= at_time;
  if d.status <> 'active' or d.revision <> i.revision
    or not exists (select from public.student_addresses a join public.serviceable_pincodes p
      on p.pincode = a.pincode and p.active and lower(p.city) = lower(a.city) and lower(p.state) = lower(a.state)
      where a.id = d.selected_address_id and a.student_id = d.student_id
        and tutorama_private.scheduling_address_snapshot(a) = d.address_snapshot)
    or exists (select from jsonb_array_elements(i.snapshot->'materials') material
      where not exists (select from public.booking_attachments a where a.id = (material->>'id')::uuid
        and a.account_id = i.parent_id and a.draft_id = d.id and a.state = 'ready'))
    or d.address_snapshot is distinct from i.snapshot->'addressSnapshot'
    or i.start_at <= at_time or (late and i.start_at < at_time + interval '24 hours')
    or exists (select from public.booking_intents x where x.student_id = i.student_id and x.mode = i.mode
      and x.created_at > i.created_at and (x.class_id is not null or x.state in
        ('creating_order','checkout_ready','pending','captured','refund_required')))
    or (i.discount > 0 and exists (select from public.booking_intents x where x.student_id = i.student_id
      and x.mode = i.mode and x.discount > 0 and x.class_id is not null))
    or not exists (select from tutorama_private.booking_candidates(d,(i.start_at at time zone 'Asia/Kolkata')::date)
      where tutor_id = i.tutor_id and starts = i.start_at)
    or tutorama_private.scheduling_conflict(i.tutor_id,i.student_id,i.start_at,i.end_at,at_time,d.id,null)
  then
    update public.booking_intents set state = 'refund_required', exception = 'original_slot_unavailable' where id = i.id;
    insert into public.booking_refund_cases(payment_id,intent_id,amount,reason)
      values(i.captured_payment_id,i.id,i.amount,'original_slot_unavailable') on conflict do nothing;
    perform tutorama_private.scheduling_event(d,'refund_required',jsonb_build_object('intent_id',i.id,'mode',i.mode));
    return null;
  end if;

  select id into tuition_key from public.tuitions where student_id = i.student_id
    and parent_id = i.parent_id and subject = d.subject and grade_snapshot = d.grade
    and booking_board = d.board and status = 'active' order by created_at,id limit 1;
  if not found then
    insert into public.tuitions(student_id,parent_id,subject,grade_snapshot,booking_board,service_area,tutor_id,status)
      values(i.student_id,i.parent_id,d.subject,d.grade,d.board,d.address_snapshot->>'city',i.tutor_id,'active')
      returning id into tuition_key;
  end if;
  update public.booking_intents set state = 'fulfilled', exception = null where id = i.id;
  update public.tutor_slot_holds set status = case when id = i.hold_id then 'converted' else 'released' end,
    updated_at = at_time where booking_draft_id = d.id and (id = i.hold_id or status = 'active');
  insert into public.classes(tuition_id,student_id,parent_id,tutor_id,subject_snapshot,grade_snapshot,topic_id,topic_text,
    scheduled_start_at,scheduled_end_at,status,payment_status)
  values(tuition_key,i.student_id,i.parent_id,i.tutor_id,d.subject,d.grade,
    (i.snapshot->'topics'->0->>'topic_id')::uuid,
    (select string_agg(topic->>'topic_name',', ' order by ordinal) from
      jsonb_array_elements(i.snapshot->'topics') with ordinality as topics(topic,ordinal)),
    i.start_at,i.end_at,'class_scheduled','completed') returning id into class_key;
  insert into public.booking_class_topics select class_key,(topic->>'topic_id')::uuid,topic
    from jsonb_array_elements(i.snapshot->'topics') topic;
  insert into public.booking_class_materials
    select class_key, a.id from jsonb_array_elements(i.snapshot->'materials') material
      join public.booking_attachments a on a.id = (material->>'id')::uuid
      where a.account_id = i.parent_id and a.draft_id = d.id and a.state = 'ready';
  update public.booking_drafts set status = 'converted' where id = d.id;
  update public.booking_intents set class_id = class_key where id = i.id;
  update public.payments set tuition_id = tuition_key,class_id = class_key
    where provider = 'razorpay_test' and provider_payment_id = i.captured_payment_id;
  insert into public.booking_email_outbox(class_id,intent_id) values(class_key,i.id);
  perform tutorama_private.scheduling_event(d,'booking_confirmed',jsonb_build_object(
    'intent_id',i.id,'class_id',class_key,'mode',i.mode,'offer',i.discount > 0,'late',late));
  return class_key;
end $$;

create function public.record_booking_refund(refund_key text, payment_key text, amount_refunded integer, refund_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  total integer;
begin
  select * into strict p from public.payments where provider = 'razorpay_test' and provider_payment_id = payment_key;
  if amount_refunded <= 0 or amount_refunded > p.amount_in_paise then raise exception 'invalid_refund'; end if;
  perform 1 from public.booking_intents where id = p.booking_intent_id for update;
  insert into public.booking_refunds(id,payment_id,amount,status) values(refund_key,payment_key,amount_refunded,refund_state)
  on conflict (id) do update set status = excluded.status, checked_at = clock_timestamp()
    where booking_refunds.payment_id = excluded.payment_id and booking_refunds.amount = excluded.amount
      and booking_refunds.status <> 'processed'
      and (booking_refunds.status = 'pending' or excluded.status = 'processed');
  select coalesce(sum(amount),0) into total from public.booking_refunds
    where payment_id = payment_key and status = 'processed';
  if total = p.amount_in_paise then
    update public.payments set status = 'refunded' where id = p.id;
    update public.classes set payment_status = 'refunded' where id = p.class_id;
    -- Keep historical fulfillment and the consumed offer. An unfulfilled, fully refunded attempt
    -- can release the discount claim without affecting any confirmed class.
    update public.booking_intents set state = 'expired', exception = 'refund_processed'
      where id = p.booking_intent_id and class_id is null and captured_payment_id = payment_key;
  end if;
end $$;

-- Keep automatic cleanup from invalidating unresolved bookings. Converted draft files stay private.
create or replace function public.booking_materials_to_clean()
returns setof text language plpgsql set search_path = '' as $$
begin
  update public.booking_drafts d set status = 'expired' where d.status = 'active' and d.expires_at <= now()
    and not exists (select from public.booking_intents i where i.draft_id = d.id
      and (i.state in ('creating_order','pending','captured','refund_required')
        or (i.state in ('checkout_ready','failed') and i.protected_until > clock_timestamp())));
  delete from public.booking_attachments a where
    (a.state = 'pending' and a.created_at <= now() - interval '15 minutes') or
    exists (select from public.booking_drafts d where d.id = a.draft_id and d.status = 'expired');
  return query select o.name from storage.objects o where o.bucket_id = 'booking-materials'
    and o.created_at < now() - interval '2 hours'
    and not exists (select from public.booking_attachments a where a.object_path = o.name)
    order by o.created_at limit 100;
end $$;

alter policy booking_attachments_read on public.booking_attachments to authenticated
using (state = 'ready' and exists (select from public.booking_drafts d where d.id = draft_id
  and ((d.status = 'active' and d.expires_at > now()) or d.status = 'converted')));

revoke all on function public.review_booking(uuid,uuid,uuid,text,integer,integer),
  public.record_booking_payment(uuid,text,text,integer,text,text), public.fulfill_booking(uuid),
  public.record_booking_refund(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.review_booking(uuid,uuid,uuid,text,integer,integer),
  public.record_booking_payment(uuid,text,text,integer,text,text), public.fulfill_booking(uuid),
  public.record_booking_refund(text,text,integer,text) to service_role;
commit;
