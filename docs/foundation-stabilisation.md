# Tutorama foundation stabilisation

## Observed production state

On 7 December 2026 the connected Tutorama Supabase project had nine RLS-enabled public tables, empty migration history, no profile self-insert policy, the PRD 3 profile columns and onboarding-status check, and zero admin profiles. The signup and profile role triggers were enabled. The table ACLs granted broad privileges to client roles, the trigger functions had client execution grants, and `set_updated_at` had a mutable search path.

Vercel logged AuthRetryableFetchError 526 in production middleware on both `/` and `/login`. The previous middleware made public requests wait for Supabase session verification. The available logs establish that dependency and the returned status. The underlying origin/TLS failure and the reported 25-second timeout remain unconfirmed. The proxy now refreshes only on protected routes and on login requests with an existing session cookie. Protected layouts, profile-based admin authorization, Postgres RLS and the existing Google PKCE flow remain in use.

## Branch and preview

Develop on `feature/prd-4-0-foundation-stabilisation` and open a PR against `main`. If the existing Git integration builds a Vercel preview, check the deployment target and commit before testing. Use an existing isolated Supabase project or local Supabase with synthetic users and records. Confirm the preview's public Supabase URL/key and callback allowlist point to the intended test environment before creating any accounts. The app uses the actual preview origin for the Google callback. The Google OAuth client must allow the **test Supabase** `/auth/v1/callback` URL, and test Supabase must allow the **preview app** `/auth/callback` URL. Scope those URLs to the environment. Use local validation if an isolated hosted preview is unavailable. Obtain founder approval before changing configuration or provisioning services.

## Migration order

1. **Fresh, disposable database.** Apply `0001_initial_schema.sql`, `0002_profiles_self_insert_policy.sql`, `0003_profiles_google_onboarding.sql`, then `0004_foundation_stabilisation.sql` in order. Use a local Supabase CLI project or an existing isolated test project. For CLI use, run `supabase init` if that local workspace has no config, then `supabase start` and `supabase migration up --local`. Use a separate workspace for any local reset.
2. **Existing database with empty or incomplete history.** Confirm the exact project ref and obtain a recovery point and a schema-only snapshot of the public schema before changing anything. Run [the catalog preflight](../supabase/foundation-preflight.sql) and `supabase migration list --linked`. Compare the live columns, defaults, constraints, indexes, grants, triggers and policies against each migration. Investigate differences and any nonzero ownership mismatch counts before rollout. The migration does not rewrite stored rows or determine the provenance of existing payment states.
3. **Baseline only verified versions.** After founder approval, use `supabase migration repair 0001 0003 --status applied --linked` only if their intended changes are present and those versions are absent from the ledger. In the observed state, run the exact contents of `0002_profiles_self_insert_policy.sql` once through the trusted SQL editor after verifying the policy is still absent, then record it with `supabase migration repair 0002 --status applied --linked`. If the policy now exists, compare its definition first and repair the ledger only after confirming equivalence. Repair changes migration history. It does not execute SQL.
4. **Apply the incremental hardening.** Run `supabase db push --dry-run --linked` and confirm that only `0004` is pending. Then, in the founder-approved release window, run `supabase db push --linked`. Recheck history and run the catalog preflight again. `0004` restores the intended self-insert policy, limits profile privileges to the application’s actual write columns, pins function search paths, removes unused grants, and preserves the caller-scoped admin helper used by RLS. Parents retain reads of their own classes, tuitions and payments. Class, tuition and payment writes require admin or trusted backend authority. Student deletion requires admin because it can cascade into managed records. Inspect any inherited or column-specific grants that differ from the baseline.

## Founder admin

After applying `0004`, have the founder sign in with Google normally. In the Supabase Dashboard for the verified project, find the account in **Authentication → Users**. Verify the Google identity and copy its immutable Auth user UUID. Use the trusted SQL editor as `postgres` and inspect the matching profile before committing any change. Replace the placeholder UUID in both queries.

```sql
begin;

select id, email, role from public.profiles
where id = '<verified-auth-user-uuid>'::uuid for update;

update public.profiles set role = 'admin'
where id = '<verified-auth-user-uuid>'::uuid and role = 'parent'
returning id, role;

-- Commit only after confirming exactly one intended row and the returned role.
-- Otherwise roll back.
```

Keep the transaction in one SQL session. In the Dashboard editor, where executing separate submissions may use different sessions, inspect the identity first, then execute the reviewed UUID-scoped update in one transaction with `commit;` appended. Verify the same account can open `/admin` and a parent still sees the denial screen. Record the operator, UUID and change in the founder's release record. To revoke, use the same verified UUID and update `admin` to `parent` through the trusted editor. Application clients, including app admins, have no grant to modify the role column.

## Verification and release

- Run `npm ci`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
- Against disposable Postgres, run `psql -X -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/foundation-security.sql`. The fixtures are transactional and roll back. The assertions exercise account isolation, fallback profile creation, role changes, managed class fields, payment amounts and states, and admin access.
- Run the app with the disposable Supabase URL and public key. Set those same variables for `node tests/auth-smoke.mjs`. It uses loopback URLs and generates a synthetic user, so use a disposable Supabase with email confirmation disabled and discard its test data afterwards. Set `AUTH_TEST_APP_URL` if the local port differs.
- On an isolated Google-enabled preview, check first login reaches the onboarding placeholder, refresh and close/reopen preserve the session, logout returns to login and protects direct navigation, and returning Google login succeeds without a duplicate profile. Check a rejected/cancelled OAuth attempt gives a usable login page. Check the parent and admin responses on `/admin`, and test a completed-onboarding fixture reaches `/dashboard`. The HTTP smoke test uses local password Auth to obtain test cookies. Real Google OAuth and browser tab lifecycle require the preview pass.
- Before release, record the current Vercel deployment ID and the database snapshot/recovery reference. Confirm the isolated migration and preview pass, and obtain founder approval. After the migration and founder-approved merge, smoke-test the landing page, login, Google callback, onboarding and admin guard. Watch Vercel logs for 526s, timeouts, callback failures and repeated auth redirects.
- If the app release regresses, redeploy the previous known-good Vercel deployment. That does not roll back the database. If database policy causes a regression, compare against the captured schema and test a targeted corrective migration on disposable data. Restore a recovery point only with founder approval and review of intervening writes. Avoid restoring broad client grants as an app rollback step.
