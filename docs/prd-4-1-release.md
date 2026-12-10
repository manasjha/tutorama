# PRD 4.1 release

The Vercel preview shares production Supabase. Until the production migration is approved and applied, limit that preview to public pages, the login screen, and unauthenticated route protection. Run authenticated feature tests against disposable Supabase.

## Configuration

Keep the existing public Supabase URL, anon key, site URL, and approved OAuth callback URLs. PRD 4.1 uses the authenticated user's session for database writes. No server service-role key is required.

Set `TUTORAMA_SUPPORT_PHONE` and `TUTORAMA_SUPPORT_WHATSAPP` only when each confirmed business number is available, including its country code. These values control the corresponding direct-contact links in Help.

## Release order

1. Obtain explicit founder approval for the migration and for merging the PR. Verify the production project reference, the current working Vercel deployment, Supabase backup or recovery access, and a release window.
2. Verify the five baseline migrations against the [PRD 4.0 runbook](prd-4-0-foundation.md). Check for duplicate students with this read-only query.

   ```sql
   select count(*) as accounts_with_duplicate_students
   from (
     select parent_id from public.student_profiles
     group by parent_id having count(*) > 1
   ) duplicates;
   ```

   If the count is nonzero, stop and review the records with the founder. The migration also aborts transactionally if duplicates are present.
3. Run `supabase db push --remote=<project-ref> --skip-vault --dry-run` with the verified project ref. Confirm that only `20261210120000_student_onboarding` is pending. Apply using the same command without `--dry-run` after approval. Confirm registration, pricing, RLS, and function grants.
4. Merge only after the migration and its checks succeed. Verify the new deployment and the approved OAuth callback origin. Use dedicated test accounts for fresh Google signup, return login, resume after logout, a full student journey, and ordinary-parent denial. Verify founder access before onboarding and confirm a designated test support request appears on the read-only list.
5. Check Supabase Security Advisor and look for auth, profile-read, and save errors. Confirm the persisted events contain only allowed properties.

## Recovery

A failed migration rolls back as a unit. Diagnose the reported cause and repeat the history and duplicate checks before retrying.

For an application regression after database rollout, restore the previously verified Vercel deployment first. The previous build relies on the preserved auth/profile routes and does not write student details. Retain the new data and tables. Use a reviewed forward fix or a recovery plan that preserves data created after rollout if database changes are required.

## Disposable database checks

Apply the migrations in order on the local stack. Run `supabase/tests/foundation_security.sql` and `supabase/tests/student_onboarding.sql` as the database owner. The tests use temporary test accounts inside rollback transactions. Run `node tests/auth-smoke.mjs` with the disposable Supabase API URL, public key and local application URL. The test rejects non-loopback URLs.
