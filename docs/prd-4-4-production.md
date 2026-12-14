# PRD 4.4 production release

Production serves the existing Vercel site from `main` and uses the production Supabase project. The production release includes authentication, learning requirements, private learning materials, address and timing, tutor matching, booking review, INR pricing, and IST class views. Keep `TUTORAMA_PAYMENTS=off` in Vercel Production. The Razorpay code accepts only Test Mode credentials and the dedicated staging Supabase project. Review and pricing work independently of payment initiation. Synthetic tutors, accounts, orders, and webhook secrets belong in staging.

## Database

Apply `20261214071902_booking_checkout.sql` once after confirming that `20261211100000_booking_scheduling.sql` is already applied. Verify the new active 50-minute policy has a regular amount of 49900 paise and a first-class discount of 30000 paise. Check that checkout tables and privileged booking RPCs are inaccessible to anonymous and authenticated roles directly. Preserve the ledger and distinct staging and production databases.

## Tutor availability

Before advertising a bookable slot, verify the real tutor's active and published status, exact board, grade, subject and pincode assignments, weekly availability and exceptions. Confirm service coverage and bookable openings with the approved tutor. An empty eligibility set offers the existing assistance flow.

## Commercial launch requirements

- Confirm the production hosting plan permits the intended commercial use under the provider's terms before using the site for commercial operations. Obtain separate approval for any paid plan or resource. [Vercel Hobby terms](https://vercel.com/docs/plans/hobby)
- A separate approved release is needed to implement and enable Razorpay Live Mode. Confirm merchant activation, approved keys, capture settings, signed production webhook handling, refund and tax procedures, reconciliation ownership, and a controlled production verification plan.
- Select and approve a transactional email sender and production recipient policy. Verify delivery, retries and idempotency before enabling outbound production email. The existing confirmation preview and its email sink are staging-only.
