import type { LearningEvent } from "@/features/learning/analytics";
import { includesOption, subjects } from "@/features/learning/options";
import { persistLearningEvent } from "@/features/learning/persist-event";
import { appRoutes } from "@/lib/constants/routes";
import { withAuthTimeout } from "@/lib/supabase/request";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const interactiveEvents = [
  "onboarding_viewed", "onboarding_step_viewed", "onboarding_subject_selected", "onboarding_resumed",
  "dashboard_viewed", "dashboard_navigation_clicked", "first_class_banner_viewed",
  "first_class_booking_started", "booking_unavailable_viewed", "classes_empty_state_viewed",
  "progress_empty_state_viewed", "student_profile_viewed", "student_profile_edit_started",
  "help_viewed", "help_faq_expanded",
] as const satisfies readonly LearningEvent[];

function eventProperties(event: LearningEvent, value: unknown): Record<string, Json> | null {
  switch (event) {
    case "onboarding_step_viewed":
    case "onboarding_resumed":
      return value === 1 || value === 2 || value === 3 ? { step: value } : null;
    case "onboarding_subject_selected":
      return includesOption(subjects, value) && typeof value === "string" ? { subject: value } : null;
    case "dashboard_navigation_clicked":
      return includesOption(Object.values(appRoutes), value) && typeof value === "string" ? { destination: value } : null;
    case "help_faq_expanded":
      return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6 ? { faq: value } : null;
    default:
      return {};
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/json") return new Response(null, { status: 415 });
  try {
    const body = await request.text();
    if (body.length > 512) return new Response(null, { status: 400 });
    const { event, path, value } = JSON.parse(body) ?? {};
    if (!includesOption(interactiveEvents, event) || !includesOption(Object.values(appRoutes), path)) {
      return new Response(null, { status: 400 });
    }
    const properties = eventProperties(event, value);
    if (!properties) return new Response(null, { status: 400 });

    const supabase = await createClient();
    const { data: { user } } = await withAuthTimeout(supabase.auth.getUser());
    if (user) await persistLearningEvent(supabase, user.id, event, path, properties);
  } catch {
    // Analytics are best effort and have no effect on navigation.
  }
  return new Response(null, { status: 204 });
}
