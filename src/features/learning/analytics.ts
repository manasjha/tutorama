export const learningEvents = [
  "onboarding_viewed", "onboarding_step_viewed", "onboarding_step_completed",
  "onboarding_subject_selected", "onboarding_validation_failed", "onboarding_resumed",
  "onboarding_completed", "dashboard_viewed", "dashboard_navigation_clicked",
  "first_class_banner_viewed", "first_class_booking_started", "booking_unavailable_viewed",
  "classes_empty_state_viewed", "progress_empty_state_viewed", "student_profile_viewed",
  "student_profile_edit_started", "student_profile_updated", "student_profile_update_failed",
  "help_viewed", "help_faq_expanded", "support_request_submitted", "support_request_failed",
] as const;

export type LearningEvent = (typeof learningEvents)[number];
