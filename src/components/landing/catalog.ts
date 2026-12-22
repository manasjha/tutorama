"use server";

import { boards, grades, includesOption } from "@/features/learning/options";
import { createServiceClient } from "@/lib/supabase/service-role";
import { previewChapters } from "./preview-catalog";
import { supportedSubjects, type SupportedSubject } from "@/lib/constants/subjects";

const disciplines: Record<SupportedSubject, string[]> = {
  Maths: ["Mathematics", "Maths"],
  Science: ["Science", "Physics", "Chemistry", "Biology"],
  SST: ["Social Science", "SST", "History & Civics", "Geography"],
};

export async function chapters(subject: string, grade: string, board: string) {
  if (!includesOption(supportedSubjects, subject) || !includesOption(grades, grade) || !includesOption(boards, board)) return [];
  const client = createServiceClient();
  const names = disciplines[subject as SupportedSubject];
  if (!client) return previewChapters(names, grade, board);
  const { data, error } = await client.from("active_curriculum_topics")
    .select("subject,topic_name").eq("board", board).eq("grade", grade)
    .in("subject", names).order("subject").order("sequence_order").order("id");
  return error ? null : data.map(row => ({ title: row.topic_name, subject: row.subject }));
}
