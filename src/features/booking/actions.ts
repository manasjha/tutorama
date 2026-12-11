"use server";

import { revalidatePath } from "next/cache";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { recordLearningEventAfterResponse } from "@/features/learning/persist-event";
import { challenge, expertise } from "@/features/learning/options";
import { appRoutes } from "@/lib/constants/routes";
import { objectives, timeLimitMessage, topicCountMessage, type BookingInput } from "./model";

import { loadEstimateConfig } from "./service";

const messages: Record<string, string> = {
  booking_conflict: "This booking changed in another tab or expired. Reload the page to see the latest saved draft.",
  booking_catalogue: "The curriculum has changed. Reload the page and choose current topics.",
  booking_topic_count: topicCountMessage,
  booking_topic_time: timeLimitMessage,
  booking_objective: "Choose a learning objective to continue.",
  booking_upload_pending: "Wait for your upload to finish before continuing.",
};
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function saveBooking(input: BookingInput, id: string | null, revision: number | null,
  requestId: string, complete: boolean, configVersion: string) {
  const { supabase, user, student } = await requireCompletedOnboarding();
  if (!input || typeof input.subject !== "string" || input.subject.length > 80 ||
    typeof input.context !== "string" || Array.from(input.context).length > 1000 ||
    typeof input.objective !== "string" || (input.objective && !Object.hasOwn(objectives, input.objective)) ||
    !Object.hasOwn(expertise, input.expertise) || !Object.hasOwn(challenge, input.challenge) ||
    !Array.isArray(input.topicIds) || input.topicIds.length > 2 ||
    input.topicIds.some((topic) => typeof topic !== "string" || !uuid.test(topic)) ||
    !uuid.test(requestId) || (id !== null && !uuid.test(id)) ||
    (revision !== null && (!Number.isInteger(revision) || revision <= 0)) || typeof complete !== "boolean" ||
    typeof configVersion !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(configVersion)) {
    return { error: "Check your learning requirements and try again." };
  }

  const { data, error } = await supabase.rpc("save_booking_draft", {
    payload: { ...input, id, revision, requestId, complete, configVersion },
  });
  if (error) {
    if (error.message === "booking_estimate_changed") {
      return { config: await loadEstimateConfig(supabase) };
    }
    return {
      error: messages[error.message] ?? "We couldn’t confirm the save. Your answers are still here. Try again.",
      retrySameRequest: !messages[error.message],
    };
  }
  const properties = {
    draft_id: data.id, student_id: student?.id ?? null, board: student?.board ?? null, grade: student?.grade ?? null,
    subject: input.subject, topic_ids: input.topicIds, topic_count: input.topicIds.length,
    learning_objective: input.objective, expertise: input.expertise, challenge: input.challenge,
    total_minutes: data.minutes, class_count: data.classes, estimate_version: data.configVersion,
    step_name: data.step,
  };
  if (data.created) {
    recordLearningEventAfterResponse(supabase, user.id, "booking_draft_created", appRoutes.scheduleClass, properties);
  }
  if (data.changed && data.minutes > 0) {
    recordLearningEventAfterResponse(supabase, user.id, "booking_duration_recommended", appRoutes.scheduleClass, properties);
  }
  if (data.completed) {
    recordLearningEventAfterResponse(supabase, user.id, "booking_step_completed", appRoutes.scheduleClass, properties);
  }
  revalidatePath(appRoutes.dashboard);
  return { data };
}
