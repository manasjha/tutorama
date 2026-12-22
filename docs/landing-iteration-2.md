# Landing iteration 2

## Preview

Preview and development show the five candidate apartments, the proposed offer if pricing matches or is unavailable, and the proposed preparation and report illustrations. The Vercel preview without a service key reads only active 2026–27 chapter titles from the checked-in Topics Bank. The production reader uses active_curriculum_topics. ICSE families choose the specific discipline in detailed booking. The WhatsApp link opens a draft for the parent to send. Operations must record those messages manually.

## Database rollout

Apply 20261222120000_landing_booking.sql after the checkout migration on a test database first. It adds apartment IDs and exact address approvals because pincode alone cannot verify a home visit. It updates the existing locked RPCs in place. The migration aborts on unexpected function text. Test with the current catalog and supabase/tests/booking_scheduling.sql and booking_checkout.sql. The app requires the new review response before initiating an order. Keep checkout off during rollout and reconcile open test orders before switching versions. No payment mode changes.

Coverage starts disabled. A trusted database operator can enable a confirmed ID in public.launch_apartments. Before approving a visit independently verify the full student_addresses record including the apartment ID, pincode, unit and street. Confirm the address is exactly what was checked within a locked transaction. Record its id and tutorama_private.scheduling_address_snapshot(address_row) in tutorama_private.approved_visits as address_id and verified_snapshot. Recheck after edits. Remove the approval to revoke a visit. Never grant clients write access to either table. The existing unsupported-area assistance flow can request review. Ask the parent to reload the address step after approval.

The checkout transaction checks ownership, approved current address, live pricing and prior parent records under the existing scheduling lock. Unresolved checkout blocks another acceptance. A fulfilled class keeps the benefit consumed after cancellation or refund. Failed attempts retain protection until expiry. Fully refunded attempts without a class can release the claim. Late conflicting captures use the existing refund path. Confirm this lifecycle with operations. The current schema restricts a parent to one student.

For rollback disable checkout, reconcile open orders, revert the app and restore the original CREATE OR REPLACE definitions for booking_schedule from 20261211100000 and review_booking and fulfill_booking from 20261214071902 in one transaction. Keep the additive tables and column for audit. Leave checkout disabled until coverage and pricing protections are in place.

## Public release gates

- Confirm serviceability and the operations review process. Check active curriculum and ₹199 / ₹499 / 50-minute configuration.
- Confirm offer policy and no monthly commitment before setting LANDING_OFFER_CONFIRMED and LANDING_NO_COMMITMENT_CONFIRMED to true.
- Confirm actual lesson plans and reports before setting LANDING_REPORTS_READY. Supply both approved sample screenshots separately. No screening claims until operations confirms checks.
- Check Google consent, redirects, Safari and VoiceOver on a real device. Public analytics use the existing local wrapper. No durable public conversion data is collected. Only known option codes and interaction metadata go to analytics.
