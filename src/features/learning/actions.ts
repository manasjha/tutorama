"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getVerifiedParentSession } from "@/features/auth/route-gates";
import { appRoutes } from "@/lib/constants/routes";
import type { Json } from "@/types/database";
import { curriculumSubjects } from "./catalogue";
import { loadSubjectCatalogue } from "./service";
import { validateStep, type LearningInput, type Step } from "./options";
import { recordLearningEventAfterResponse } from "./persist-event";

type SaveResult = { status: "saved" | "completed" } | { status: "error"; message: string };

export async function saveLearningInput(mode: Step | "edit", input: LearningInput): Promise<SaveResult> {
  const fallback = mode === "edit" ? "We could not save the profile. Please try again."
    : "We could not save your progress. Please try again.";
  if (![1, 2, 3, "edit"].includes(mode) || !input || typeof input !== "object") return { status: "error", message: fallback };
  const path = mode === "edit" ? appRoutes.profile : appRoutes.onboarding;

  try {
    const { supabase, user } = await getVerifiedParentSession();
    const steps: Step[] = mode === "edit" ? [1, 2, 3] : [mode];
    const available = steps.includes(2)
      ? curriculumSubjects(await loadSubjectCatalogue(supabase), input.board, input.grade)
      : [];
    for (const step of steps) {
      const invalid = validateStep(input, step, available);
      if (invalid) {
        recordLearningEventAfterResponse(supabase, user.id,
          mode === "edit" ? "student_profile_update_failed" : "onboarding_validation_failed",
          path, { step, error_code: "invalid_input" });
        return { status: "error", message: invalid };
      }
    }

    const payload: Record<string, Json> = {};
    if (steps.includes(1)) {
      payload.student_name = input.student_name.trim();
      payload.grade = input.grade;
      payload.board = input.board;
    }
    if (steps.includes(2)) {
      payload.subjects = input.subjects.map(({ subject, current_expertise, desired_challenge }) =>
        ({ subject, current_expertise, desired_challenge }));
    }
    if (steps.includes(3)) {
      payload.learning_goals = [...new Set(input.learning_goals)];
      payload.learning_context = input.learning_context.trim();
    }

    const { data: saved, error } = await supabase.rpc("save_learning_profile", { save_mode: String(mode), payload });
    if (error) {
      if (mode === "edit" || ["22023", "23514", "23502"].includes(error.code)) {
        recordLearningEventAfterResponse(supabase, user.id,
          mode === "edit" ? "student_profile_update_failed" : "onboarding_validation_failed",
          path, { error_code: "save_rejected" });
      }
      return {
        status: "error",
        message: mode === 3 && !error.code
          ? "We couldn’t confirm your setup. Your answers are still here. Select Continue to try again."
          : fallback,
      };
    }

    if (saved) {
      if (mode === "edit") {
        recordLearningEventAfterResponse(supabase, user.id, "student_profile_updated", path);
      } else {
        recordLearningEventAfterResponse(supabase, user.id, "onboarding_step_completed", path, { step: mode });
        if (mode === 3) recordLearningEventAfterResponse(supabase, user.id, "onboarding_completed", path);
      }
    }

    if (mode === "edit") {
      revalidatePath(appRoutes.profile);
      return { status: "saved" };
    }

    return { status: mode === 3 || !saved ? "completed" : "saved" };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error", message: fallback };
  }
}
