# PRD 4.3 release and verification

## Apply and verify

1. Complete the migration and catalogue activation in [the PRD 4.2 runbook](prd-4-2-release.md). Verify the active topics and estimate policy on the same Supabase project.
2. Apply `20261211100000_booking_scheduling.sql` after `20261210132000_booking_estimate_config.sql`. It creates scheduling tables, the authenticated booking RPC and the class conflict guard.
3. Use a migrated disposable Supabase project for Vercel Preview. Set the existing preview variables for that project and keep the optional Storage key server-side. Use the branch or PR preview and verify `/classes/schedule` through an authenticated parent session. Apply eligibility only after operations confirms the launch combinations.

## Supply and coverage

In the Supabase SQL Editor, confirm the existing Manas Jha record before publishing. The migration's pending-review seed has the credentials and teaching approach supplied by the PRD, English and Hindi, and weekday hours of 16:00–20:00 and weekend hours of 11:00–19:00 IST. It has no eligibility rows. If operations already maintains the same tutor under another ID, reconcile the records and use the ID that owns the relevant class history.

List exact PRD 4.2 combinations before inserting eligibility.

```sql
select distinct board, grade, subject
from public.active_curriculum_topics
order by board, grade, subject;
```

For each verified combination, insert its board, grade, exact catalogue subject and pincode into `tutor_booking_eligibility` with the chosen tutor ID. Add `supported_challenges` only for levels operations has verified (`foundation`, `balanced`, `stretch`). Set the tutor's `status` to `active` and `public_profile_status` to `published` once verification is complete. Matching uses the canonical PRD 4.2 combination. Its compatibility mapping uses Maths → Mathematics and SST → Social Science where the exact catalogue subject exists. Science remains Science where present. Verify ICSE disciplines such as Physics, Chemistry and Biology individually.

- Coverage lives in `serviceable_pincodes`. The initial active row is Bengaluru, Karnataka, 560102. Insert a new six-digit pincode and its real city and state to expand coverage, then assign exact tutor eligibility for that pincode. Set `active = false` to close an area.
- Change regular hours in `tutor_availability_rules`. ISO weekdays are Monday 1 through Sunday 7. All rule and exception times use IST. Deactivate or remove superseded rules.
- Add leave in `tutor_availability_exceptions` with `kind = 'unavailable'`, `tutor_id` and `local_date`. Omit both times for a full day. Use `kind = 'available'` for extra hours. An overlap with leave takes precedence.
- Set a tutor's status to `inactive` or publication status to `draft` to stop new matches. The parent sees invalidated availability when the current hold is rechecked. Before changing hours or coverage, review active holds and follow up on affected classes through existing operations processes.

## Assistance queue

In Supabase, open `booking_assistance_requests` and order open and in-progress rows by `promised_response_by`. Use the supplied contact method and validated contact value. Preferred timings are stored as instants and should be displayed or interpreted in IST. Mark requests `in_progress` when assigned and `resolved` after following up. Each request promises a response within 24 hours from creation. Operations must monitor the queue to meet that commitment.

## Reservations and PRD 4.4

`booking_schedule` checks draft ownership and locks the draft row. It then takes the exclusive scheduling advisory lock for the duration of the transaction, using PostgreSQL's READ COMMITTED isolation. The lock serializes reservations across tutors and students, scheduling configuration writes, and class placement. Configuration and class writes use the same lock through triggers. Own-draft edits can release a hold while holding the draft row. New scheduling tables use RLS and are exposed to parents only through the ownership-checked RPC. Analytics reuse the existing events table and omit address and contact details.

Tutor conflicts use one 30-minute gap on either side. Same-student conflicts use interval overlap. Occupying class statuses are payment completed, tutor assignment pending, tutor assigned, scheduled, rescheduled, in progress and completed when the class has a time interval. This follows the existing class lifecycle and protects historical intervals when evaluating an overlap. Exact timing comes first, then supported challenge fit, prior completed classes for the same student and subject, count of effective schedule starts for that date, and tutor ID.

PRD 4.4 should load by draft and hold IDs and use the same draft-row-then-scheduling-lock order in its conversion transaction. Recheck the original expiry using DB time, ownership, address snapshot, eligibility, availability and conflicts while excluding only the converting draft's hold. Mark the hold converted in the same transaction immediately before inserting the class, so the class guard can check remaining occupancy. Roll back both writes if any validation or insertion fails. Copy the address snapshot into the resulting class when that schema is introduced. The current handoff returns the active hold and displays a pending review state at the address route.

## Preview acceptance checks

- Complete learning requirements at `/classes/schedule`, advance to Address & Timing, save two addresses and edit one. Verify an unsupported pincode offers area assistance and has no time picker. Navigate back and resume from Home.
- Verify weekday starts through 19:00 and weekend starts through 18:00. Check tomorrow through date seven, the 24-hour lead, occupied buttons and full-day leave. Verify an extra window appears and overlapping leave hides it.
- Reserve the same time concurrently in two parent sessions. One hold should win for one available tutor. Add a second eligible tutor and verify separate students can reserve the same time. Change the held timing and confirm that an unsuccessful replacement retains the original hold.
- Refresh and sign out and back in. Verify the original expiry, wait for expiry or release the hold explicitly, and check that the draft and address survive. Edit the selected address or learning requirements to invalidate a held slot.
- Expand the tutor profile and verify that the information matches the approved fields. Continue to review and verify the temporary reservation and absence of a class record. Submit each assistance reason and verify queue data, atomic release for an alternative tutor and retries.
- Use a 320px viewport and desktop, complete the flow by keyboard and review the date selector, disabled slots, countdown and form announcements with a screen reader. Check existing onboarding, Home, class lists and admin routes.

The PRD 4.2 foundation has a unique parent constraint on student profiles and its booking and onboarding APIs select one student for that parent. Distinct student records may reserve overlapping classes with different tutors. A parent needs multi-student onboarding and draft selection before siblings can book through one account.
