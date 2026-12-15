# Migration and event map

Founder and designer approval is required before migrating a live screen. Review both font pairings first. The rollback for PRD 5.0 is to revert its dedicated commit. No production change or database rollback is needed.

| PRD | Adoption point | Preserve |
| --- | --- | --- |
| 5.1 Landing and auth | Serif hierarchy, ruled answers, paper layout and visible entry action | Managed home-tutoring proposition, geographical eligibility, real prices and Google entry |
| 5.2 App shell and navigation | Header, active tab treatment, labelled nav and safe-area action container | Current routes, session checks, support and visible account action |
| 5.3 Onboarding | Labelled fields, progressive choice groups and Step X of Y | Account ownership, existing saved steps, curriculum, validators and server actions |
| 5.4 Dashboards | First-class offer document and date-first next action | Server-owned eligibility, existing upcoming history and current entry paths |
| 5.5 Booking requirements | Searchable ruled rows with selected-topic summary | Live curriculum, limits, drafts, estimates and materials handling |
| 5.6 Scheduling, tutor and checkout | Date/slot controls, tutor evidence and receipt | Serviceability, live availability and holds, managed matching, provider status and prices |
| 5.7 Confirmation, history and tuitions | Appointment header, lifecycle status and receipts | Provider-confirmed state, existing class histories and tuition boundaries |
| 5.8 Profile and support | Focused document form, notices and error recovery | Current account fields, Help and support channels |
| 5.9 End-to-end QA | Validate live states and devices | Verify analytics ownership and transactions in the approved staging setup |

## Existing event ownership for the affected compositions

The preview emits no production events. Preserve names and payloads in place when live routes migrate. Move only the presentation around the current event producers. The inventory includes existing registries separately from database-produced events.

| Surface | Existing event names | Existing owner |
| --- | --- | --- |
| Public entry | landing_page_viewed, landing_primary_cta_clicked, landing_login_clicked, landing_section_cta_clicked, landing_pricing_viewed, landing_learning_artifacts_viewed, landing_faq_opened, landing_footer_cta_clicked | src/lib/analytics/events.ts and public page/landing tracked links and views |
| Google entry | login_page_viewed, google_login_clicked, google_login_completed, auth_error_shown, post_login_routed | current login and callback. Legacy named events stay in the registry |
| Learning setup | onboarding_viewed, onboarding_step_viewed, onboarding_step_completed, onboarding_subject_selected, onboarding_validation_failed, onboarding_resumed, onboarding_completed | LearningForm and existing save actions |
| Parent home | dashboard_viewed, dashboard_navigation_clicked, first_class_banner_viewed, first_class_booking_started, booking_unavailable_viewed, classes_empty_state_viewed, progress_empty_state_viewed | Parent route and navigation, and learning views |
| Requirements | booking_draft_created, booking_draft_resumed, booking_subject_selected, booking_all_subjects_expanded, booking_topic_search_used, booking_topic_selected, booking_topic_removed, booking_topic_limit_blocked, booking_topic_time_limit_blocked, booking_learning_objective_selected, booking_expertise_changed, booking_challenge_changed, booking_duration_recommended, booking_attachment_upload_started, booking_attachment_uploaded, booking_attachment_upload_failed, booking_attachment_deleted, booking_step_completed | Booking forms, material usage and database/server draft updates |
| Timing and tutor | address_step_viewed, scheduling_viewed, address_saved, address_selected, serviceability_checked, slot_selected, slot_hold_failed, slot_hold_created, slot_hold_released, slot_hold_expired, tutor_recommended, tutor_profile_expanded, assistance_requested, alternative_tutor_requested, review_handoff | SchedulingForm and the scheduling migration’s database event helper |
| Checkout and classes | booking_review_viewed, payment_attempt_created, payment_captured, refund_required, booking_confirmed, class_detail_viewed, tuition_detail_viewed | Existing checkout migrations and class/tuition route metadata |

For later PRDs, use the full registries in src/lib/analytics/events.ts and src/features/learning/analytics.ts and the scheduling/checkout migrations as the source for names and payloads. Check trigger ownership before adding new instrumentation. Keep offer eligibility and payment readiness as separate release work.
