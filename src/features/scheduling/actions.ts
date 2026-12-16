"use server";

import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import type { Json } from "@/types/database";
import type { SchedulingOperation } from "./model";

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function scheduleBooking(draftId: string, operation: SchedulingOperation, payload: Json = {}) {
  const { supabase } = await requireCompletedOnboarding();
  if (typeof draftId !== "string" || !uuid.test(draftId)) return { error: "This booking draft is unavailable." };

  const { data, error } = await supabase.rpc("booking_schedule", { draft_id: draftId, operation, payload });
  if (data && "error" in data) return {
    requiresLearningReview: true,
    error: "Review your learning requirements before continuing. Your draft may have expired or the curriculum or estimate may have changed.",
  };
  if (error || !data) {
    const invalid = error?.code.startsWith("22") || error?.code === "23502" || error?.code === "23514"
      || error?.message === "invalid_assistance";
    if (operation === "save_address" && invalid) return { error: "Enter a label, street address, city, state and six-digit pincode." };
    if (operation === "assist" && invalid) return { error: "Check your contact details and preferred dates. For another tutor, check that your slot is still held." };
    return { error: "We couldn’t update your booking. Please try again." };
  }
  return { state: data };
}
