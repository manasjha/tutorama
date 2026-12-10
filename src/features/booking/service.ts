import type { createClient } from "@/lib/supabase/server";
import { estimateTopic } from "./model";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadActiveBooking(supabase: Client, studentId: string) {
  const { data: draft, error } = await supabase.from("booking_drafts").select(`
      id,account_id,student_id,board,grade,version_id,subject,learning_objective,learning_requirement,
      current_expertise_snapshot,challenge_level_snapshot,total_minutes,class_count,config_version,
      current_step,status,revision,last_request_id,expires_at,updated_at,created_at
    `)
    .eq("student_id", studentId).eq("status", "active").gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Could not load the booking draft");
  if (!draft) return null;
  const { data: snapshots, error: topicError } = await supabase.from("booking_draft_topics")
    .select("*").eq("draft_id", draft.id).order("selection_order");
  if (topicError) throw new Error("Could not load the saved topics");
  return { draft, snapshots };
}

export async function loadBookingTopics(supabase: Client, board: string, grade: string) {
  const { data, error } = await supabase.from("active_curriculum_topics").select("*")
    .eq("board", board).eq("grade", grade).order("sequence_order").order("id");
  if (error || data.length === 0) throw new Error("Could not load booking topics");
  return data;
}

export async function loadBooking(supabase: Client, studentId: string, board: string, grade: string) {
  const [topics, saved] = await Promise.all([
    loadBookingTopics(supabase, board, grade), loadActiveBooking(supabase, studentId),
  ]);
  if (!saved) return { topics, saved, attachments: [], needsReview: false };
  const { draft, snapshots } = saved;
  const selected = snapshots.map((snapshot) => topics.find((topic) =>
    topic.id === snapshot.topic_id && topic.subject === draft.subject));
  const needsReview = draft.config_version !== "2026-27-v1" || !topics.some((topic) => topic.version_id === draft.version_id && topic.subject === draft.subject)
    || selected.some((topic, index) => !topic || topic.topic_name !== snapshots[index].topic_name
      || topic.source_id !== snapshots[index].source_id || topic.estimated_pages !== snapshots[index].estimated_pages
      || topic.sizing !== snapshots[index].sizing || estimateTopic(topic, draft.current_expertise_snapshot,
        draft.challenge_level_snapshot) !== snapshots[index].applied_minutes);
  const { data: attachments, error } = await supabase.from("booking_attachments")
    .select("id,filename,category,note,size_bytes").eq("draft_id", draft.id).order("created_at");
  if (error) throw new Error("Could not load learning materials");
  return { topics, saved, attachments, needsReview };
}
