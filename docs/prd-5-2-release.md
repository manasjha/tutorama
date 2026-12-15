# PRD 5.2 parent experience and release

The production application uses one scoped Design System v2 frame for public entry and parent routes. The existing PRD 5.0 candidate fixture remains as supplied. The parent app uses a paper workspace, editorial headings, worksheet choices, ruled class records, and a responsive Home, Classes, Tuitions and Profile navigation. Help stays in the header. Booking and review use a focused layout with no bottom tabs. Account and administration guards remain in place.

## Scope and audit traceability

| Audit finding | Outcome |
| --- | --- |
| T-03, T-04, T-13, T-14, T-15 | Retain high-contrast public pricing, compact responsive layout, touch targets, accurate subjects, the worked example and Google handoff. Explain creation of a parent account on first sign-in. |
| T-05 | Ask for pincode before the street fields and explain coverage up front. The existing scheduling RPC confirms eligibility at save; it has no standalone pincode check. |
| T-06, T-07 | Searchable, progressively disclosed topic rows, always-visible selected topics and estimate, optional notes and materials. Proceed to timing after the server confirms requirements. Explicit edit and resume links remain. |
| T-08, T-09, T-20 | Worksheet steps retain required preferences and goals. Validation focuses the affected control, completion goes to Home, and profile edits are grouped. Address editing stays in the existing booking step because the address contract requires a booking draft. |
| T-10, T-11, T-12 | Date-first records, visible matching status and real support links. Tuitions is a main destination. Repeat booking can preselect an authorised tuition subject in the current catalogue when there is no active draft. All choices remain editable. |
| T-16, T-22 | Parent routes adopt V2 typography, tokens and native focus and semantics. Disabled, selected and busy states use the existing actions with reduced motion. |
| T-17, T-18, T-21 | Focused scheduling and review, seven visible dates, labelled IST times, real recommendation and hold status, quote-first bill and appointment-first confirmation. Unavailable online checkout is disclosed before address collection and again at review. |
| T-19 | Google-specific recovery copy and a branded not-found route. |
| T-01, T-02 | Separate commercial launch gates. Existing payment gating and offer rules are retained. No provider configuration or pricing eligibility changes. |

The scheduling service owns eligibility, matching, the hold lifecycle and assistance. Class rescheduling and cancellation assistance use the existing Help path. No parent self-service status transitions have been added. Progress keeps its class history route and does not promise that reports or notes are available.

## Analytics contracts

Public entry and Google events remain as mapped in [PRD 5.1](prd-5-1-landing-auth.md). Onboarding retains view, resume, subject, validation, step and completion events. Home keeps its view, eligible-offer view and first-booking events. Existing device-independent navigation events keep the destination from the app route allowlist. Progress moves from the main navigation to Classes; Help moves to the header. Existing profile, support, class, and tuition events stay in place.

Requirements, curriculum limits, draft updates, estimates and attachment events remain on their existing handlers. Address, slot, tutor and hold events remain in the existing scheduling RPC. The checkout handlers and ledger retain the existing payment outcome contracts and request identifiers. No new analytics properties are collected. The generic repeat link and verified confirmation do not have dedicated UI events. If needed later, propose `repeat_booking_started` with an allowlisted entry surface and `booking_confirmation_viewed` without any booking, payment or child identifiers.

## Rollback target

Before PRD 5.2, the production alias `tutorama.vercel.app` resolved to the READY production deployment `dpl_F91bhuuyqc4eX2J1DtZwqC2rrswn`, at commit `2723e74bb0f675a5867438dcf4d6958ae71350b2`. The immutable deployment hostname is `tutorama-7rxsxur8z-manas-projects-b2c38bdf.vercel.app`.

If a critical production regression is confirmed, use the existing Tutorama Vercel project’s Instant Rollback to that deployment. Verify the production alias after rollback and account for Vercel pausing automatic production-domain assignment after a rollback. No migration accompanies this release.
