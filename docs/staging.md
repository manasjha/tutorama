# Tutorama staging

The staging app deploys from the `staging` branch of `manasjha/tutorama`. That branch starts at PR #8 commit `83c5565` and includes staging-only hosting changes. The initial database is the existing `tutorama-staging` Free project in Mumbai, reference `cghwisxsgnaxfrfeuaxm`. It has the PR #8 migrations, active curriculum, and a synthetic CBSE Class 6 Mathematics tutor for 560102.

## Render service

Create a **Web Service** from the **Git Provider** repository picker, with branch `staging`, Node runtime, Singapore region, and the **Free** compute plan. Set **Auto-Deploy** to **On Commit**. The public Git URL import option requires manual deploys. Confirm the workspace has a zero-dollar usage limit before enabling builds. Free services can sleep between visits and suspend after exhausting the workspace's free allowance.

| Render setting | Value |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start -- --hostname 0.0.0.0` |
| Health Check Path | `/login` |
| `NODE_VERSION` | `22.22.0` |
| `TUTORAMA_STAGING` | `1` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://cghwisxsgnaxfrfeuaxm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Staging publishable key from Supabase |
| `NEXT_PUBLIC_SITE_URL` | Exact Render HTTPS service URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Staging service-role or secret key, required for private learning-material uploads |

Use the Render environment settings for all values. Rebuild after changing any of these variables. `TUTORAMA_STAGING=1` adds `X-Robots-Tag: noindex, nofollow` to responses. Verify it on the homepage, login, and an authenticated route after deployments.

## Staging Auth

In the staging Supabase project, set **Authentication → URL Configuration → Site URL** to the Render HTTPS origin and add that origin plus `/auth/callback` to **Redirect URLs**. Under **Authentication → Users**, create and confirm synthetic email/password users. Add a staging-only Google OAuth client only if Google sign-in is part of UAT. The Google OAuth client's redirect URI is the staging Supabase endpoint ending in `/auth/v1/callback`.

## Future releases

1. Review the intended PR commit and its database migrations. Apply additive pending migrations to staging from that checkout before pushing app changes. Use the guarded staging helper or the procedure in [the PRD 4.3 runbook](prd-4-3-release.md), with the staging project selected.
2. Integrate the reviewed PR commit into `staging` and push. Retain the staging-only changes. Confirm the Render deployment reports the pushed SHA and a live status.
3. Use the same HTTPS URL on a phone. Test synthetic onboarding, learning requirements, private sample upload, supported and unsupported addresses, timing, the tutor profile, reservation recovery, review handoff and assistance. Confirm the header above and that the test rows appear in the staging project.
