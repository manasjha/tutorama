# PRD 4.2 release and validation

The implementation builds on main at `952b2fe` and ends after saving Step 1 at `/classes/schedule`. The draft records Address & Timing as the next step. The first-class offer and class records are untouched by the booking flow.

## Curriculum and migration

Apply `20261210130000_curriculum.sql` and `20261210131000_booking_requirements.sql` in order. The first extends the existing topics table and keeps existing UUIDs and class references. The second creates drafts, topic snapshots and a private Storage bucket.

`Maths` maps to `Mathematics` and `SST` maps to `Social Science` where the exact catalogue subject is available. Existing exact matches retain their settings. Old broad Science/SST preferences do not automatically select the ICSE disciplines. Explicit edits mark deselected preferences inactive and leave historical rows in place. Unsupported boards remain as saved until the parent corrects them. Changing board or class expires the active draft while retaining the draft and its snapshots.

From the repository root, validate the checked-in copy of the supplied CSV:

```sh
python3 scripts/import-curriculum.py
```

Point libpq's standard `PG*` variables at a disposable Supabase database with both migrations applied. Use a privileged importer connection and a password file or injected secret. Import and explicitly activate the validated baseline:

```sh
python3 scripts/import-curriculum.py --apply --activate
```

Run the same command again to verify 433 unchanged rows. `--apply` stages data for a version that has yet to be activated. Re-importing an already active version updates that version in place. The import preserves stable UUIDs within each version. Academic applicability and the teaching estimates still need curriculum and tutor review.

## Private Storage

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the server-only `SUPABASE_SERVICE_ROLE_KEY` for the same Supabase project. Use a disposable Supabase backend for an interactive Vercel preview.

The app reserves a file slot and issues a path-scoped upload token. The browser uploads directly to private Storage, then the app verifies the stored bytes before publishing attachment metadata. A replacement leaves the earlier file available until validation and metadata commit succeed. File reads use 60-second download URLs. An authenticated parent or administrator can use `/api/booking-materials/<draft-id>/<file-id>` to request an authorised download from an active draft. Assigned-tutor authorisation belongs to a later workflow.

Run the cleanup command periodically on an existing trusted runner, for example hourly, with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` injected for the intended project:

```sh
node scripts/cleanup-booking-materials.mjs
```

This expires drafts, clears abandoned reservations after 15 minutes, and removes unreferenced objects older than two hours through the Storage API. The two-hour window covers upload-token validity. Subsequent runs retry failed removals. Configure the trigger before release. Review longer-term retention for materials transferred to confirmed classes when that handoff is implemented.

## Reproducing tests

Use a disposable local Supabase stack with Storage and email confirmation disabled for the auth smoke test. Apply and activate the curriculum before running the SQL suites in `supabase/tests/`. Run `npm run lint`, `npx tsc --noEmit` and `npm run build`. Run `tests/auth-smoke.mjs` and `tests/booking-smoke.mjs` with the app, local Supabase URL, anon key and service-role key configured. The booking smoke requires Playwright and Chromium. It accepts `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH` and `AUTH_TEST_APP_URL` to select an installed runner and the disposable app.

For a browser review, check a fresh parent, an unsupported legacy board, a long single topic, two topics at the estimate limit, a rejected file followed by a valid upload, Home resume, and keyboard/outside dismissal of the account menu. Validate real OAuth with the preview's actual callback configuration separately.
