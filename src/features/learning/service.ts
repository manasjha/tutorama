import type { createClient } from "@/lib/supabase/server";
import { validateStep, type LearningInput, type Step } from "./options";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadLearningProfile(supabase: Client, accountId: string, accountStatus?: string) {
  const { data: student, error } = await supabase.from("student_profiles")
    .select("id, student_name, grade, board, learning_goals, learning_context, onboarding_status, first_class_offer_status")
    .eq("parent_id", accountId).maybeSingle();
  if (error) throw new Error("Could not load the learning profile");

  const input: LearningInput = {
    student_name: student?.student_name ?? "",
    grade: student?.grade.replace(/^Class /, "") ?? "",
    board: student?.board ?? "",
    learning_goals: student?.learning_goals ?? [],
    learning_context: student?.learning_context ?? "",
    subjects: [],
  };
  if (student) {
    const preferences = await supabase.from("student_subject_preferences")
      .select("subject, current_expertise, desired_challenge")
      .eq("student_id", student.id).eq("is_preferred", true).order("created_at").order("subject");
    if (preferences.error) throw new Error("Could not load learning preferences");
    input.subjects = preferences.data;
  }
  const step: Step = validateStep(input, 1) ? 1 : validateStep(input, 2) ? 2 : 3;
  const complete = step === 3 && !validateStep(input, 3) && !!student
    && student.onboarding_status === "completed" && accountStatus === "completed";
  return { student, input, step, complete };
}

export async function getClassPricing(supabase: Client) {
  const { data, error } = await supabase.from("pricing_config")
    .select("regular_price_paise, first_class_discount_paise, duration_minutes")
    .eq("is_active", true).lte("effective_at", new Date().toISOString())
    .order("effective_at", { ascending: false }).order("created_at", { ascending: false }).order("id")
    .limit(1).maybeSingle();
  if (error || !data) return null;
  const currency = new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
  });
  return {
    duration: data.duration_minutes,
    regular: currency.format(data.regular_price_paise / 100),
    first: currency.format((data.regular_price_paise - data.first_class_discount_paise) / 100),
  };
}
