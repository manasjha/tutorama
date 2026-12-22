import type { SchedulingState } from "@/features/scheduling/model";
import type { Attachment, BookingDraft, TopicSnapshot, CurriculumTopic, EstimateConfig, SaveBookingResult } from "@/features/booking/model";

type ReadTable<Row, Relationships = []> = { Row: Row; Insert: never; Update: never; Relationships: Relationships };

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      academic_releases: ReadTable<{
        id: string; topic_id: string; version: number; schema_version: string;
        repository: Json; content_hash: string; published_by: string; created_at: string;
      }>;
      academic_release_notes: ReadTable<{
        release_id: string; note_id: string; title: string; body: string;
        concept_id: string | null; display_order: number;
      }>;
      academic_publication_events: ReadTable<{
        id: string; topic_id: string; action: "publish" | "reactivate";
        previous_release_id: string | null; release_id: string; actor_id: string; created_at: string;
      }>;
      academic_active_releases: ReadTable<{ topic_id: string; release_id: string; revision: string }>;
      booking_drafts: ReadTable<BookingDraft>;
      booking_draft_topics: ReadTable<TopicSnapshot, [{
        foreignKeyName: "booking_draft_topics_draft_id_fkey";
        columns: ["draft_id"];
        isOneToOne: false;
        referencedRelation: "booking_drafts";
        referencedColumns: ["id"];
      }]>;
      booking_attachments: ReadTable<Attachment>;
      profiles: {
        Row: {
          id: string;
          email: string | null;
          phone: string | null;
          display_name: string | null;
          avatar_url: string | null;
          onboarding_status: "not_started" | "in_progress" | "completed";
          last_login_at: string | null;
          role: "parent" | "admin";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email?: string | null;
          phone?: string | null;
          display_name?: string | null;
          avatar_url?: string | null;
          onboarding_status?: "not_started" | "in_progress" | "completed";
          last_login_at?: string | null;
          role?: "parent" | "admin";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string | null;
          phone?: string | null;
          display_name?: string | null;
          avatar_url?: string | null;
          onboarding_status?: "not_started" | "in_progress" | "completed";
          last_login_at?: string | null;
          role?: "parent" | "admin";
          updated_at?: string;
        };
        Relationships: [];
      };
      student_profiles: {
        Row: {
          id: string;
          parent_id: string;
          student_name: string;
          grade: string;
          board: string | null;
          city: string;
          service_area: string;
          allowed_subjects: string[];
          learning_goals: string[];
          learning_context: string | null;
          first_class_offer_status: string;
          first_class_offer_used_at: string | null;
          first_class_offer_restored_at: string | null;
          onboarding_status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          parent_id: string;
          student_name: string;
          grade: string;
          board?: string | null;
          city?: string;
          service_area?: string;
          allowed_subjects?: string[];
          onboarding_status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          parent_id?: string;
          student_name?: string;
          grade?: string;
          board?: string | null;
          city?: string;
          service_area?: string;
          allowed_subjects?: string[];
          onboarding_status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tutors: {
        Row: {
          id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          subjects: string[] | null;
          grades: string[] | null;
          service_area: string | null;
          status: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          phone?: string | null;
          email?: string | null;
          subjects?: string[] | null;
          grades?: string[] | null;
          service_area?: string | null;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          phone?: string | null;
          email?: string | null;
          subjects?: string[] | null;
          grades?: string[] | null;
          service_area?: string | null;
          status?: string;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      tuitions: {
        Row: {
          id: string;
          student_id: string;
          parent_id: string;
          subject: string;
          grade_snapshot: string;
          service_area: string;
          tutor_id: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          parent_id: string;
          subject: string;
          grade_snapshot: string;
          service_area?: string;
          tutor_id?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          student_id?: string;
          parent_id?: string;
          subject?: string;
          grade_snapshot?: string;
          service_area?: string;
          tutor_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      topics: {
        Row: {
          id: string;
          grade: string;
          subject: string;
          topic_name: string;
          description: string | null;
          sequence_order: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          grade: string;
          subject: string;
          topic_name: string;
          description?: string | null;
          sequence_order?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          grade?: string;
          subject?: string;
          topic_name?: string;
          description?: string | null;
          sequence_order?: number | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          tuition_id: string;
          student_id: string;
          parent_id: string;
          tutor_id: string | null;
          subject_snapshot: string;
          grade_snapshot: string;
          topic_id: string | null;
          topic_text: string | null;
          scheduled_start_at: string | null;
          scheduled_end_at: string | null;
          status: string;
          payment_status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tuition_id: string;
          student_id: string;
          parent_id: string;
          tutor_id?: string | null;
          subject_snapshot: string;
          grade_snapshot: string;
          topic_id?: string | null;
          topic_text?: string | null;
          scheduled_start_at?: string | null;
          scheduled_end_at?: string | null;
          status?: string;
          payment_status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          tuition_id?: string;
          student_id?: string;
          parent_id?: string;
          tutor_id?: string | null;
          subject_snapshot?: string;
          grade_snapshot?: string;
          topic_id?: string | null;
          topic_text?: string | null;
          scheduled_start_at?: string | null;
          scheduled_end_at?: string | null;
          status?: string;
          payment_status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      class_content: {
        Row: {
          id: string;
          class_id: string;
          pre_class_notes: string | null;
          in_class_activities: string | null;
          homework: string | null;
          post_class_summary: string | null;
          parent_visible: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          pre_class_notes?: string | null;
          in_class_activities?: string | null;
          homework?: string | null;
          post_class_summary?: string | null;
          parent_visible?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          class_id?: string;
          pre_class_notes?: string | null;
          in_class_activities?: string | null;
          homework?: string | null;
          post_class_summary?: string | null;
          parent_visible?: boolean;
          created_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          parent_id: string;
          student_id: string | null;
          tuition_id: string | null;
          class_id: string | null;
          amount_in_paise: number;
          currency: string;
          status: string;
          provider: string | null;
          provider_order_id: string | null;
          provider_payment_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          parent_id: string;
          student_id?: string | null;
          tuition_id?: string | null;
          class_id?: string | null;
          amount_in_paise: number;
          currency?: string;
          status?: string;
          provider?: string | null;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          parent_id?: string;
          student_id?: string | null;
          tuition_id?: string | null;
          class_id?: string | null;
          amount_in_paise?: number;
          currency?: string;
          status?: string;
          provider?: string | null;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      student_subject_preferences: ReadTable<{
        id: string;
        student_id: string;
        subject: string;
        current_expertise: string;
        desired_challenge: string;
        is_preferred: boolean;
        created_at: string;
        updated_at: string;
      }, [{
        foreignKeyName: "student_subject_preferences_student_id_fkey";
        columns: ["student_id"];
        isOneToOne: false;
        referencedRelation: "student_profiles";
        referencedColumns: ["id"];
      }]>;
      pricing_config: ReadTable<{
        id: string;
        regular_price_paise: number;
        first_class_discount_paise: number;
        currency: string;
        duration_minutes: number;
        is_active: boolean;
        effective_at: string;
        created_at: string;
        updated_at: string;
      }>;
      support_requests: ReadTable<{
        id: string;
        account_id: string;
        student_id: string | null;
        class_id: string | null;
        category: string;
        message: string;
        preferred_response_channel: string;
        contact_email: string | null;
        contact_phone: string | null;
        status: string;
        created_at: string;
        updated_at: string;
      }>;
      events: {
        Row: {
          id: string;
          user_id: string | null;
          anonymous_id: string | null;
          event_name: string;
          properties: Json;
          page_path: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          anonymous_id?: string | null;
          event_name: string;
          properties?: Json;
          page_path?: string | null;
          created_at?: string;
        };
        Update: {
          user_id?: string | null;
          anonymous_id?: string | null;
          event_name?: string;
          properties?: Json;
          page_path?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      active_booking_estimate_config: { Row: EstimateConfig; Relationships: [] };
      active_curriculum_topics: { Row: CurriculumTopic; Relationships: [] };
    };
    Functions: {
      academic_change_release: {
        Args: {
          p_topic: string; p_actor: string; p_request: string; p_revision: string | null;
          p_repository: Json; p_hash: string | null; p_target: string | null;
        };
        Returns: { releaseId: string; version: number };
      };
      booking_schedule: { Args: { draft_id: string; operation: string; payload: Json }; Returns: SchedulingState | { error: string } };
      save_booking_draft: { Args: { payload: Json }; Returns: SaveBookingResult };
      mutate_booking_attachment: {
        Args: { account: string; draft_key: string; operation: string; payload: Json };
        Returns: Attachment;
      };
      save_learning_profile: { Args: { save_mode: string; payload: Json }; Returns: boolean };
      submit_support_request: {
        Args: {
          request_id: string;
          request_category: string;
          request_message: string;
          response_channel: string;
          callback_phone: string | null;
        };
        Returns: boolean;
      };
    };
  };
};
