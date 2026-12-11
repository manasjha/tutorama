# PRD 4.3 release and verification

The accepted MVP scope is one student profile per parent. Different students can reserve the same time with different eligible tutors. Sibling booking through one parent account is outside this release.

## 1. Prepare the disposable Supabase database

Create a separate Supabase project with synthetic accounts and data. Use a PostgreSQL connection to that project with a database-owner account and SSL. Use the direct connection or session pooler from **Connect**. Confirm the project reference before running any writes. From the repository root, use the Supabase CLI to keep migration history:

```sh
# Set TUTORAMA_PREVIEW_DB_URL from the disposable project's Connect dialog.
supabase db push --db-url "$TUTORAMA_PREVIEW_DB_URL" --dry-run
supabase db push --db-url "$TUTORAMA_PREVIEW_DB_URL"
```

The exact order for a fresh project is:

1. `0001_initial_schema.sql`
2. `0002_profiles_self_insert_policy.sql`
3. `0003_profiles_google_onboarding.sql`
4. `0004_foundation_stabilisation.sql`
5. `20261210091055_foundation_security.sql`
6. `20261210120000_student_onboarding.sql`
7. `20261210130000_curriculum.sql`
8. `20261210131000_booking_requirements.sql`
9. `20261210132000_booking_estimate_config.sql`
10. `20261211100000_booking_scheduling.sql`

For a test database already migrated through PRD 4.2, the dry run should list only step 10. Resolve unexpected migration history before applying. The migration files under `supabase/migrations/` contain the setup DDL. With the same disposable project selected through libpq's `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGSSLMODE=require` and a protected password file, run the checked-in importer. It sends the 433 versioned topics and calls the database import function with activation enabled.

```sh
python3 scripts/import-curriculum.py --apply --activate
```

Run this in the disposable project's SQL Editor. Expect 433 topics, ten board/grade combinations, estimate policy `2026-27-v1`, and coverage `560102` pending any operator changes.

```sql
select count(*) as active_topics, count(distinct (board, grade)) as board_grade_combinations
from public.active_curriculum_topics;
select board, version_label from public.curriculum_versions where is_current order by board;
select version from public.active_booking_estimate_config;
select pincode, city, state, active from public.serviceable_pincodes order by pincode;
```

## 2. Inspect and configure the seeded tutor

```sql
select id, full_name, status, public_profile_status, qualification, institution, languages, teaching_approach
from public.tutors where id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313';
select distinct board, grade, subject from public.active_curriculum_topics order by board, grade, subject;
select board, grade, subject, pincode, supported_challenges
from public.tutor_booking_eligibility
where tutor_id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313' order by board, grade, subject, pincode;
select weekday, start_time, end_time, timezone, is_active
from public.tutor_availability_rules
where tutor_id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313' order by weekday, start_time;
select local_date, start_time, end_time, kind, reason
from public.tutor_availability_exceptions
where tutor_id = 'db162cc0-0846-4d21-bbf4-1c8efeae4313' order by local_date, start_time;
```

On a fresh test project the seed is pending review, the eligibility query returns zero rows, and the weekly rules show 16:00–20:00 weekdays and 11:00–19:00 weekends in IST. The following block atomically applies approved exact combinations and publishes the seeded profile. Replace the empty JSON array with entries containing `board`, `grade`, `subject`, and `pincode` from the inspected data. Optional `supported_challenges` accepts only verified values from `foundation`, `balanced`, and `stretch`. An empty array aborts the transaction. Use the separate synthetic fixture below for preview if real eligibility is still pending.

```sql
begin;

insert into public.serviceable_pincodes (pincode, city, state, active)
values ('560102', 'Bengaluru', 'Karnataka', true)
on conflict (pincode) do update set city = excluded.city, state = excluded.state, active = true;

do $$
declare
  verified jsonb := '[]'::jsonb; -- Replace with the exact combinations approved by operations.
  seed_id constant uuid := 'db162cc0-0846-4d21-bbf4-1c8efeae4313';
begin
  if jsonb_array_length(verified) = 0 then
    raise exception 'Provide at least one verified curriculum combination';
  end if;
  if exists (
    select from jsonb_to_recordset(verified) as v(board text, grade text, subject text, pincode text)
    where not exists (
      select from public.active_curriculum_topics t
      where (t.board, t.grade, t.subject) = (v.board, v.grade, v.subject)
    ) or not exists (select from public.serviceable_pincodes p where p.pincode = v.pincode and p.active)
  ) then
    raise exception 'Every row must match the active curriculum and an active pincode';
  end if;

  insert into public.tutor_booking_eligibility (tutor_id, board, grade, subject, pincode, supported_challenges)
  select seed_id, board, grade, subject, pincode, coalesce(supported_challenges, '{}')
  from jsonb_to_recordset(verified) as v(
    board text, grade text, subject text, pincode text, supported_challenges text[]
  )
  on conflict (board, grade, subject, pincode, tutor_id)
  do update set supported_challenges = excluded.supported_challenges;

  update public.tutors set status = 'active', public_profile_status = 'published' where id = seed_id;
end $$;

insert into public.tutor_availability_rules (tutor_id, weekday, start_time, end_time, is_active)
select 'db162cc0-0846-4d21-bbf4-1c8efeae4313'::uuid, day,
  case when day <= 5 then time '16:00' else time '11:00' end,
  case when day <= 5 then time '20:00' else time '19:00' end,
  true
from generate_series(1, 7) as days(day)
on conflict (tutor_id, weekday, start_time, end_time) do update set is_active = true;

commit;
```

Run the activation block against the fresh test seed. For an already configured tutor, inspect existing rules before adding or reactivating the launch hours. Use exact catalogue names. PRD 4.2 maps Maths to Mathematics and SST to Social Science where those exact catalogue subjects exist. ICSE disciplines require separate eligibility approval.

To test availability exceptions, use the following SQL after bookings and concurrency checks. It blocks the day after tomorrow and adds a morning window three days from now. On the synthetic preview tutor, replace the seed ID with the fixture ID.

```sql
insert into public.tutor_availability_exceptions
  (tutor_id, local_date, start_time, end_time, kind, reason)
values
  ('db162cc0-0846-4d21-bbf4-1c8efeae4313', (now() at time zone 'Asia/Kolkata')::date + 2,
   null, null, 'unavailable', 'Preview full-day leave'),
  ('db162cc0-0846-4d21-bbf4-1c8efeae4313', (now() at time zone 'Asia/Kolkata')::date + 3,
   time '09:00', time '11:00', 'available', 'Preview extra window');
```

### Synthetic preview fixture

Use this block on the disposable project when the real tutor's approval is pending. The fixture supplies only CBSE Class 6 Mathematics in 560102.

```sql
begin;

insert into public.tutors (id, full_name, status, public_profile_status, languages)
values ('43000000-0000-4000-8000-000000000001', 'Preview Test Tutor', 'active', 'published', array['English'])
on conflict (id) do nothing;

insert into public.tutor_booking_eligibility (tutor_id, board, grade, subject, pincode)
values ('43000000-0000-4000-8000-000000000001', 'CBSE', '6', 'Mathematics', '560102')
on conflict do nothing;

insert into public.tutor_availability_rules (tutor_id, weekday, start_time, end_time)
select '43000000-0000-4000-8000-000000000001'::uuid, day,
  case when day <= 5 then time '16:00' else time '11:00' end,
  case when day <= 5 then time '20:00' else time '19:00' end
from generate_series(1, 7) as days(day)
on conflict do nothing;

commit;
```

## 3. Deploy a Vercel Preview from the PR branch

1. In Vercel, create a separate test project connected to `manasjha/tutorama` with the Next.js preset and repository root `./`. Use its Git branch preview or **Deployments → Create Deployment** with `codex/prd-4-3-scheduling`. Keep preview protection enabled and give testers access through Vercel. A separate Vercel project keeps test environment variables independent from production.
2. In **Settings → Environment Variables**, set the following for **Preview**, scoped to that branch if desired. Copy keys from the disposable Supabase project.

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<test-project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Test project's anon or publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Test project's server-only service-role key for private learning-material uploads |
   | `NEXT_PUBLIC_SITE_URL` | Stable branch Preview URL, including `https://` |

3. Copy the stable branch URL from the preview deployment's **Domains**. In the disposable Supabase project's **Authentication → URL Configuration**, set **Site URL** to that origin and add its exact `/auth/callback` URL to **Redirect URLs**. In **Authentication → Users**, create and confirm two synthetic email/password users. Email/password is sufficient for booking UAT. To test Google sign-in, also enable the Google provider in the disposable project and register its Supabase callback `https://<test-project-ref>.supabase.co/auth/v1/callback` with the test Google OAuth client.
4. Redeploy the branch after setting the environment variables. Verify the deployment points to the PR head commit. Open the stable branch URL's `/login`, sign in with a test user, complete onboarding and follow `/classes/schedule`. Confirm the Auth users, saved draft, and new address appear only in the disposable Supabase dashboard.

## Assistance queue

In Supabase, open `booking_assistance_requests` and order open and in-progress rows by `promised_response_by`. Use the supplied contact method and validated contact value. Preferred timings are stored as instants and should be displayed or interpreted in IST. Mark requests `in_progress` when assigned and `resolved` after following up. Each request promises a response within 24 hours from creation. Operations must monitor the queue to meet that commitment.

## Reservations and PRD 4.4

`booking_schedule` checks draft ownership and locks the draft row. It then takes the exclusive scheduling advisory lock for the duration of the transaction, using PostgreSQL's READ COMMITTED isolation. The lock serializes reservations across tutors and students, scheduling configuration writes, and class placement. Configuration and class writes use the same lock through triggers. Own-draft edits can release a hold while holding the draft row. New scheduling tables use RLS and are exposed to parents only through the ownership-checked RPC. Analytics reuse the existing events table and omit address and contact details.

Tutor conflicts use one 30-minute gap on either side. Same-student conflicts use interval overlap. Occupying class statuses are payment completed, tutor assignment pending, tutor assigned, scheduled, rescheduled, in progress and completed when the class has a time interval. This follows the existing class lifecycle and protects historical intervals when evaluating an overlap. Exact timing comes first, then supported challenge fit, prior completed classes for the same student and subject, count of effective schedule starts for that date, and tutor ID.

PRD 4.4 should load by draft and hold IDs and use the same draft-row-then-scheduling-lock order in its conversion transaction. Recheck the original expiry using DB time, ownership, address snapshot, eligibility, availability and conflicts while excluding only the converting draft's hold. Mark the hold converted in the same transaction immediately before inserting the class, so the class guard can check remaining occupancy. Roll back both writes if any validation or insertion fails. Copy the address snapshot into the resulting class when that schema is introduced. The current handoff returns the active hold and displays a pending review state at the address route.

## 4. Mobile UAT

Use the stable preview URL at 320px and on a phone. Create synthetic data throughout.

1. Sign in, finish onboarding for CBSE Class 6 Mathematics and start **Book Class** from Home. Pick a topic, set the objective and challenge level, check the estimate, and upload a sample PDF. Reload and resume from Home. Verify the topic, estimate and private attachment persist.
2. Continue to **Address & Timing**. Save a labeled address in 560102 and another outside coverage. Edit and reselect the addresses. Confirm the unsupported address offers area assistance and hides timing.
3. On 560102, check the seven-date IST selector, 24-hour lead, last weekday start 19:00 and last weekend start 18:00. Pick a slot, expand the tutor profile and verify the tutor matches the configured subject. Compare the reserved time with a second account and confirm one tutor can hold it for only one student.
4. Reload and sign out and back in before expiry. Check that the original countdown resumes. Try another timing, then edit the selected address or learning requirements. Verify replacement or release as appropriate. Let a hold expire and check that the draft and address remain.
5. Reserve again and continue to review. Verify the pending review message and the absence of a class or payment. Submit no-slot, area and alternative-tutor requests. Check their deadlines in Supabase and verify the alternative request released the hold.
6. Check label announcements, disabled slots, keyboard focus, and horizontal scrolling of dates without page overflow. Verify leave and extra availability in the preview. Use the second account to confirm it sees only its own addresses, draft and learning materials.
