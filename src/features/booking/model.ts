export const objectives = {
  learn_from_scratch: "Learn the topic from scratch",
  concept_clarity: "Strengthen conceptual understanding",
  problem_solving: "Practice problem solving",
  exam_preparation: "Prepare for an examination",
  clear_doubts: "Clear specific doubts",
  revision: "Revise a previously studied topic",
};

export const categories = ["Homework", "School test", "Report card", "Textbook pages", "Doubt questions", "Teacher notes", "Other"];
export const bucket = "booking-materials";
export const maxFileBytes = 10 * 1024 * 1024;
export const timeLimitMessage = "These topics are likely to need more focused tutoring time. Choose one topic for this class or select a smaller second topic.";
export const topicCountMessage = "Choose one or two topics to continue.";

export type EstimateConfig = {
  version: string;
  page_rates: Record<"Low" | "Medium" | "High", number>;
  expertise_percent: Record<string, number>;
  challenge_percent: Record<string, number>;
};

export type CurriculumTopic = {
  id: string;
  version_id: string;
  board: string;
  grade: string;
  academic_year: string;
  subject: string;
  topic_name: string;
  sequence_order: number;
  external_topic_id: string;
  source_id: string;
  source_sequence: number;
  topic_group: string | null;
  estimated_pages: number;
  sizing: keyof EstimateConfig["page_rates"];
  page_count_basis: string;
  summary: string | null;
  key_concepts: string[] | null;
  self_practice_minutes: number | null;
};

export function estimateTopic(config: EstimateConfig, topic: Pick<CurriculumTopic, "estimated_pages" | "sizing">,
  expertise: string, challenge: string) {
  const rate = config.page_rates[topic.sizing];
  const level = config.expertise_percent[expertise];
  const stretch = config.challenge_percent[challenge];
  if (!rate || !level || !stretch || !Number.isInteger(topic.estimated_pages) || topic.estimated_pages <= 0) return null;
  const raw = topic.estimated_pages * rate * level * stretch;
  return Math.max(20, Math.floor((raw + 50_000) / 100_000) * 10);
}

export type BookingDraft = {
  id: string;
  account_id: string;
  student_id: string;
  board: string;
  grade: string;
  version_id: string;
  subject: string;
  learning_objective: string | null;
  learning_requirement: string | null;
  current_expertise_snapshot: string;
  challenge_level_snapshot: string;
  total_minutes: number;
  class_count: number;
  config_version: string;
  current_step: "learning_requirement" | "address_timing";
  status: "active" | "expired";
  revision: number;
  last_request_id: string;
  expires_at: string;
  updated_at: string;
  created_at: string;
};

export type TopicSnapshot = {
  draft_id: string;
  topic_id: string;
  selection_order: number;
  topic_name: string;
  external_topic_id: string;
  source_id: string;
  version_id: string;
  estimated_pages: number;
  sizing: string;
  applied_minutes: number;
};

export type Attachment = {
  id: string;
  draft_id: string;
  account_id: string;
  object_path: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  category: string;
  note: string | null;
  replaces: string | null;
  state: "pending" | "ready";
  created_at: string;
  updated_at: string;
};

export type AttachmentSummary = Pick<Attachment, "id" | "filename" | "category" | "note" | "size_bytes">;
export type BookingInput = {
  subject: string;
  topicIds: string[];
  objective: string;
  expertise: string;
  challenge: string;
  context: string;
};
export type SaveBookingResult = {
  id: string;
  revision: number;
  minutes: number;
  classes: number;
  step: BookingDraft["current_step"];
  created: boolean;
  completed: boolean;
  changed: boolean;
  configVersion: string;
};
