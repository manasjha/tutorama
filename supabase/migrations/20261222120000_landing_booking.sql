begin;

-- IDs map to the display config in serviceArea.ts. Only operations can activate coverage.
create table public.launch_apartments (
  id text primary key,
  active boolean not null default false
);
alter table public.launch_apartments enable row level security;
revoke all on public.launch_apartments from public, anon, authenticated, service_role;
grant select on public.launch_apartments to service_role;
insert into public.launch_apartments(id) values ('residency-park'),('innovative-timberleaf'),
  ('sobha-daffodil'),('nd-oliva'),('sai-poorna-paradise');

alter table public.student_addresses add column apartment_id text references public.launch_apartments;
-- Approval is for an exact address, including the selected apartment. Edits invalidate it.
create table tutorama_private.approved_visits (
  address_id uuid primary key references public.student_addresses on delete cascade,
  verified_snapshot jsonb not null
);
revoke all on tutorama_private.approved_visits from public, anon, authenticated, service_role;
create trigger lock_apartments before insert or update or delete on public.launch_apartments
for each statement execute function tutorama_private.lock_scheduling_configuration();
create trigger lock_visits before insert or update or delete on tutorama_private.approved_visits
for each statement execute function tutorama_private.lock_scheduling_configuration();

create function tutorama_private.visit_approved(d public.booking_drafts) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.student_addresses a
    join public.launch_apartments l on l.id = a.apartment_id and l.active
    join tutorama_private.approved_visits v on v.address_id = a.id
    join public.serviceable_pincodes p on p.pincode = a.pincode and p.active
      and lower(a.city) = lower(p.city) and lower(a.state) = lower(p.state)
    where a.id = d.selected_address_id and a.student_id = d.student_id
      and v.verified_snapshot = d.address_snapshot
      and tutorama_private.scheduling_address_snapshot(a) = d.address_snapshot
  )
$$;
revoke all on function tutorama_private.visit_approved(public.booking_drafts) from public,anon,authenticated,service_role;

create function public.parent_intro_available(owner_key uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from public.student_profiles where parent_id = owner_key and first_class_offer_status = 'used')
    and not exists (select from public.classes where parent_id = owner_key and payment_status in ('completed','refunded'))
    and not exists (select from public.booking_intents where parent_id = owner_key
      and (class_id is not null or state in ('creating_order','pending','captured','refund_required')
        or (state in ('checkout_ready','failed') and protected_until > clock_timestamp())))
$$;
revoke all on function public.parent_intro_available(uuid) from public,anon,authenticated;
grant execute on function public.parent_intro_available(uuid) to service_role;

-- Patch only the checks inside the existing locked transactions. Abort on schema drift.
-- Preserve the RPC signatures, grants, retry, release and late-refund paths.
create function pg_temp.patch_booking(fn regprocedure, needle text, replacement text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(fn);
begin
  if cardinality(string_to_array(body,needle)) <> 2 then
    raise exception 'Unexpected function definition for %',fn;
  end if;
  execute replace(body,needle,replacement);
end $$;
do $$
declare
  schedule_fn regprocedure := 'public.booking_schedule(uuid,text,jsonb)';
  review_fn regprocedure := 'public.review_booking(uuid,uuid,uuid,text,integer,integer)';
  fulfill_fn regprocedure := 'public.fulfill_booking(uuid)';
begin
  perform pg_temp.patch_booking(schedule_fn,'(student_id,label,line1,line2,landmark,pincode,city,state)',
    '(student_id,label,line1,line2,landmark,pincode,city,state,apartment_id)');
  perform pg_temp.patch_booking(schedule_fn,'pincode_value,city_value,state_value)',
    $s$pincode_value,city_value,state_value,nullif(payload->>'apartment_id',''))$s$);
  perform pg_temp.patch_booking(schedule_fn,'pincode=pincode_value,city=city_value',
    $s$apartment_id=nullif(payload->>'apartment_id',''),pincode=pincode_value,city=city_value$s$);
  perform pg_temp.patch_booking(schedule_fn,
    $s$select exists(select from public.serviceable_pincodes p
    where p.pincode = draft.address_snapshot->>'pincode' and p.active) into covered;$s$,
    'covered := tutorama_private.visit_approved(draft);');
  perform pg_temp.patch_booking(schedule_fn,
    'select exists (select from public.serviceable_pincodes p where p.pincode = address.pincode and p.active) into covered;',
    'covered := tutorama_private.visit_approved(draft);');

  -- scheduling_lock serializes quote acceptance for all children and fulfillment.
  perform pg_temp.patch_booking(review_fn,'select * into i from public.booking_intents where draft_id',
    $s$if not tutorama_private.visit_approved(d) then return null; end if;
  select * into i from public.booking_intents where draft_id$s$);
  perform pg_temp.patch_booking(review_fn,
    'if found then return jsonb_build_object(''intent'',to_jsonb(i),',
    'if found then return jsonb_build_object(''visitApproved'',true,''intent'',to_jsonb(i),');
  perform pg_temp.patch_booking(review_fn,'x.student_id = d.student_id
    and (x.state','x.parent_id = d.account_id
    and (x.state');
  perform pg_temp.patch_booking(review_fn,
    $s$price_discount := case when exists (select from public.booking_intents x where x.student_id = d.student_id
    and x.mode = 'test' and x.discount > 0 and x.class_id is not null) then 0 else price.first_class_discount_paise end;$s$,
    'price_discount := case when public.parent_intro_available(d.account_id) then price.first_class_discount_paise else 0 end;');
  perform pg_temp.patch_booking(review_fn,'''createOrder'',true','''visitApproved'',true,''createOrder'',true');
  perform pg_temp.patch_booking(fulfill_fn,'if d.status <>',
    'if not tutorama_private.visit_approved(d) or d.status <>');
  perform pg_temp.patch_booking(fulfill_fn,'i.discount > 0 and exists (select from public.booking_intents x where x.student_id = i.student_id',
    'i.discount > 0 and exists (select from public.booking_intents x where x.parent_id = i.parent_id');
end $$;
notify pgrst, 'reload schema';
commit;
