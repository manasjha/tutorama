import type { LearningEvent } from "@/features/learning/analytics";
import { includesOption, debate, challenge, expertise } from "@/features/learning/options";
import { objectives } from "@/features/booking/model";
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
  "booking_draft_resumed",
  "booking_subject_selected",
  "booking_all_subjects_expanded",
  "booking_topic_search_used",
  "booking_topic_selected",
  "booking_topic_removed",
  "booking_topic_limit_blocked",
  "booking_topic_time_limit_blocked",
  "booking_learning_objective_selected",
  "booking_expertise_changed",
  "booking_challenge_changed",
] as const satisfies readonly LearningEvent[];

function eventProperties(event: LearningEvent, value: unknown): Record<string, Json> | null {
  switch (event) {
    case "onboarding_step_viewed":
    case "onboarding_resumed":
      return value === 1 || value === 2 || value === 3 ? { step: value } : null;
    case "onboarding_subject_selected":
      return typeof value === "string" && value.length <= 80 ? { subject: value } : null;
    case "dashboard_navigation_clicked":
      return includesOption(Object.values(appRoutes), value) && typeof value === "string" ? { destination: value } : null;
    case "booking_learning_objective_selected":
      return includesOption(Object.keys(objectives), value) ? { learning_objective: value as string } : {};
    case "booking_expertise_changed":
      return includesOption(Object.keys(expertise), value) ? { expertise: value as string } : null;
    case "booking_challenge_changed":
      return includesOption(Object.keys(challenge), value) ? { challenge: value as string } : null;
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
    if (event.startsWith("booking_") && path !== appRoutes.scheduleClass) return new Response(null, { status: 400 });
    const properties = eventProperties(event, value);
    if (!properties) return new Response(null, { status: 400 });

    const supabase = await createClient();
    const { data: { user } } = await withAuthTimeout(supabase.auth.getUser());
    if (user && (event === "booking_subject_selected" || event === "onboarding_subject_selected" && value !== debate)) {
      const { data } = await supabase.from("active_curriculum_topics").select("id").eq("subject", value).limit(1);
      if (!data?.length) return new Response(null, { status: 400 });
      properties.subject = value;
    }
    if (user && event.startsWith("booking_")) {
      const { data: student } = await supabase.from("student_profiles").select("id,board,grade")
        .eq("parent_id", user.id).maybeSingle();
      if (!student) return new Response(null, { status: 204 });
      properties.student_id = student.id;
      properties.board = student.board;
      properties.grade = student.grade;
      const { data: draft } = await supabase.from("booking_drafts").select("id")
        .eq("student_id", student.id).eq("status", "active").gt("expires_at", new Date().toISOString()).maybeSingle();
      if (draft) properties.draft_id = draft.id;
      if (event === "booking_topic_selected" || event === "booking_topic_removed") {
        if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(value)) return new Response(null, { status: 400 });
        const { data: topic } = await supabase.from("active_curriculum_topics").select("id,subject")
          .eq("id", value).eq("board", student.board ?? "").eq("grade", student.grade.replace(/^Class /, "")).maybeSingle();
        if (!topic) return new Response(null, { status: 400 });
        properties.topic_ids = [topic.id];
        properties.subject = topic.subject;
      }
    }
    if (user) await persistLearningEvent(supabase, user.id, event, path, properties);
  } catch {
    // Analytics are best effort and have no effect on navigation.
  }
  return new Response(null, { status: 204 });
}
