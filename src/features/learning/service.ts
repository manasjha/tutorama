import type { createClient } from "@/lib/supabase/server";
import { validateStep, type LearningInput, type Step } from "./options";

import { adaptPreferences, curriculumSubjects, type SubjectCatalogue } from "./catalogue";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadSubjectCatalogue(supabase: Client) {
  const { data, error } = await supabase.from("active_curriculum_topics")
    .select("board,grade,subject").order("id");
  if (error) throw new Error("Could not load the curriculum catalogue");
  const catalogue: SubjectCatalogue = {};
  for (const { board, grade, subject } of data) {
    const subjects = catalogue[`${board}:${grade}`] ??= [];
    if (!subjects.includes(subject)) subjects.push(subject);
  }
  for (const subjects of Object.values(catalogue)) subjects.sort();
  return catalogue;
}

export async function loadLearningProfile(supabase: Client, accountId: string) {
  const [profile, catalogue] = await Promise.all([
    supabase.from("student_profiles")
    .select(`
      id, student_name, grade, board, learning_goals, learning_context, onboarding_status, first_class_offer_status,
      preferences:student_subject_preferences(subject, current_expertise, desired_challenge)
    `)
    .eq("parent_id", accountId)
    .eq("preferences.is_preferred", true)
    .order("created_at", { referencedTable: "preferences" })
    .order("subject", { referencedTable: "preferences" })
      .maybeSingle(),
    loadSubjectCatalogue(supabase),
  ]);
  const { data: student, error } = profile;
  if (error) throw new Error("Could not load the learning profile");

  const input: LearningInput = {
    student_name: student?.student_name ?? "",
    grade: student?.grade.replace(/^Class /, "") ?? "",
    board: student?.board ?? "",
    learning_goals: student?.learning_goals ?? [],
    learning_context: student?.learning_context ?? "",
    subjects: student?.preferences ?? [],
  };
  const available = curriculumSubjects(catalogue, input.board, input.grade);
  if (!validateStep(input, 1) && available.length === 0) throw new Error("The curriculum catalogue is unavailable");
  if (available.length) input.subjects = adaptPreferences(input.subjects, available);
  const correction = !!student && !!validateStep(input, 1);
  const step: Step = validateStep(input, 1) ? 1 : validateStep(input, 2, available) ? 2 : 3;
  const complete = step === 3 && !validateStep(input, 3) && !!student
    && student.onboarding_status === "completed";
  return { student, input, step, complete, catalogue, correction };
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
