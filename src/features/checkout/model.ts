import type { Hold } from "@/features/scheduling/model";

export type Snapshot = Hold & {
  studentName: string; board: string; grade: string; subject: string;
  objective: string; challenge: string; minutes: number; classes: number;
  avatar: string | null;
  topics: { topic_id: string; topic_name: string; applied_minutes: number; keyConcepts: string[] | null }[];
  materials: { id: string; filename: string }[];
};

export type Intent = {
  id: string; draft_id: string; hold_id: string; parent_id: string; amount: number;
  regular: number; discount: number; pricing_version: string; currency: string; revision: number;
  mode: "test"; snapshot: Snapshot; original_expiry: string; protected_until: string;
  order_id: string | null; captured_payment_id: string | null; class_id: string | null; exception: string | null;
  state: "creating_order" | "checkout_ready" | "pending" | "failed" | "expired" | "captured" | "fulfilled" | "refund_required";
  start_at: string; checked_at: string | null; created_at: string;
};

export type Review = {
  snapshot?: Snapshot; intent?: Intent; version?: string; amount?: number; regular?: number; discount?: number;
  revision?: number; serverNow: string; createOrder?: boolean; error?: "unresolved" | "requote";
};

export const inr = (paise: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
}).format(paise / 100);

export const classTime = (value: string) => new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short",
}).format(new Date(value)) + " IST";

export const reviewUrl = (draft: string, hold: string) => `/classes/review/${draft}/${hold}`;
