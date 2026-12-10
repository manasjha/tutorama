# PRD 4.2 release and validation

The implementation builds on main at `952b2fe` and ends after saving Step 1 at `/classes/schedule`. The draft records Address & Timing as the next step. The first-class offer and class records are untouched by the booking flow.

## Release sequence

Do the full sequence on disposable Supabase before the release operator repeats it in production.

1. Back up the target database and keep the PRD 4.2 app out of production traffic. Coordinate a short onboarding maintenance window for the database cutover because the old app still submits legacy subject labels.
2. Apply `20261210130000_curriculum.sql`, `20261210131000_booking_requirements.sql` and `20261210132000_booking_estimate_config.sql` in order. They extend the existing topics table, add draft tables and private Storage, and seed the approved estimation policy. The pricing configuration is independent.
3. Validate and explicitly activate the CSV using the commands below. Verify 433 distinct active topics over all ten board/class combinations, both current catalogue versions, and one current estimate policy using the queries below. Keep the new app out of production traffic if these checks fail.
4. Configure the app's Supabase credentials and the optional cleanup job for that same target. Review the authenticated journey on a migrated disposable preview before releasing the new application. If a rollback is needed after the schema cutover, coordinate app and database compatibility before reopening onboarding.
5. Release the app only after catalogue activation is verified. Close the maintenance window after checking onboarding, Home and booking on the deployed app.

`Maths` maps to `Mathematics` and `SST` maps to `Social Science` where the exact catalogue subject is available. Existing exact matches retain their settings. Old broad Science/SST preferences do not automatically select the ICSE disciplines. Explicit edits mark deselected preferences inactive and leave historical rows in place. Unsupported boards remain as saved until the parent corrects them. Changing board or class expires the active draft while retaining the draft and its snapshots.

From the repository root, validate the checked-in copy of the supplied CSV:

```sh
python3 scripts/import-curriculum.py
```

Point libpq's standard `PG*` variables at a disposable Supabase database with all three migrations applied. Use a privileged importer connection and a password file or injected secret. Import and explicitly activate the validated baseline:

```sh
python3 scripts/import-curriculum.py --apply --activate
```

Run the same command again to verify 433 unchanged rows. `--apply` stages data for a version that has yet to be activated. Re-importing an already active version updates that version in place. The import preserves stable UUIDs within each version. Academic applicability and the teaching estimates still need curriculum and tutor review.

Verify activation with a privileged connection:

```sql
select count(*) as topics, count(distinct external_topic_id) as unique_ids,
       count(distinct (board, grade)) as board_grade_combinations
from public.active_curriculum_topics;
select board, version_label from public.curriculum_versions where is_current order by board;
select version from public.active_booking_estimate_config;
```

## Estimation policy

The database migration seeds `2026-27-v1`. It stores Low/Medium/High page rates of 1/2/3, expertise percentages of 125/110/100/90, and challenge percentages of 90/100/120. The form reads this configuration available to signed-in users, and the save RPC recomputes the estimate from the same version inside the booking transaction. Drafts record the applied version, selected topics and minutes.

To change rates, a release operator inserts a new version with all factor keys, tests it in a disposable environment, and updates the singleton pointer in a single transaction. For example:

```sql
begin;
insert into public.booking_estimate_versions
  (version, page_rates, expertise_percent, challenge_percent)
select '2026-27-v2', '{"Low":1,"Medium":2,"High":4}', expertise_percent, challenge_percent
from public.booking_estimate_versions where version = '2026-27-v1';
update public.booking_estimate_policy set active_version = '2026-27-v2' where singleton;
commit;
```

Earlier versions are immutable. To restore their rules, repoint the policy to an existing version. On resume, a draft with an older version keeps its compatible topics and asks the parent to review the recalculated recommendation. An open tab with stale rules must review the updated estimate and select Continue again. The server applies the current two-topic limit and archives the previous estimate and topic snapshots when a recalculated draft is saved.

## Private Storage

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the server-only `SUPABASE_SERVICE_ROLE_KEY` for the same Supabase project. Use a disposable Supabase backend for an interactive Vercel preview. If the server-only key is missing, attachment actions display a retryable error and the parent can save or complete Step 1. An authorised direct download returns HTTP 503 until Storage is configured.

The app reserves a file slot and issues a path-scoped upload token. The browser uploads directly to private Storage, then the app verifies the stored bytes before publishing attachment metadata. A replacement leaves the earlier file available until validation and metadata commit succeed. File reads use 60-second download URLs. An authenticated parent or administrator can use `/api/booking-materials/<draft-id>/<file-id>` to request an authorised download from an active draft. Assigned-tutor authorisation belongs to a later workflow.

## Scheduled material cleanup

The repository workflow `.github/workflows/booking-material-cleanup.yml` runs hourly at minute 23 UTC on GitHub's standard Linux runner. It is disabled unless the repository variable `BOOKING_CLEANUP_ENABLED` is exactly `true`. The workflow runs from the default branch, serializes runs, and limits each run to five minutes. Standard GitHub-hosted Linux runners are free for this public repository. Use manual execution on an existing trusted runner if that hosting configuration changes.

1. After the workflow lands on the default branch, create the GitHub Actions environment `booking-material-cleanup` and restrict its deployment branches to the default branch.
2. Add environment secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the same intended Supabase project. Store the service-role key in that environment's secret store. The job injects it only for cleanup.
3. Enable the repository variable after migrations are verified, then use **Actions → Booking material cleanup → Run workflow** on the default branch. Check that the run reports the expected removal count. Revoke the variable to disable future schedules and workflow dispatches.

The command expires drafts, clears abandoned reservations after 15 minutes, and removes unreferenced objects older than two hours through the Storage API. The grace period covers signed upload-token validity. On failure, inspect the Actions run, verify the target, credentials and bucket, then re-run the failed job or dispatch the workflow again. A later run retries remaining objects. Logs report counts and failure stages without exposing paths or secrets. Keep the next scheduled run enabled when a run reaches its batch limit.

For a local or trusted-runner manual run, inject the same variables via the environment's secret manager or a protected local process environment, then run:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node scripts/cleanup-booking-materials.mjs
```

## Reproducing tests

Use a disposable local Supabase stack with Storage and email confirmation disabled for the auth smoke test. Apply and activate the curriculum before running the SQL suites in `supabase/tests/`. Run `npm run lint`, `npx tsc --noEmit` and `npm run build`. Run `tests/auth-smoke.mjs` and `tests/booking-smoke.mjs` with the app, local Supabase URL, anon key and service-role key configured. The booking smoke requires Playwright and Chromium. It accepts `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH` and `AUTH_TEST_APP_URL` to select an installed runner and the disposable app. Set `BOOKING_TEST_NO_STORAGE_APP_URL` to a second local instance with the service-role key omitted to exercise attachment recovery. To also exercise live estimate activation in the browser, set `BOOKING_TEST_CONFIG_PSQL` to the executable for the disposable database only.

For a browser review, check a fresh parent, an unsupported legacy board, a long single topic, two topics at the estimate limit, a rejected file followed by a valid upload, Home resume, and keyboard/outside dismissal of the account menu. Validate real OAuth with the preview's actual callback configuration separately.
