import { formatClassTime } from "@/lib/utils/class-time";
import { inr, type Intent } from "./model";

export function confirmationEmail(intent: Intent, classId: string, recipient?: string) {
  const origin = "https://tutorama-staging.onrender.com";
  return {
    to: recipient?.trim() || undefined,
    subject: "Your Tutorama class is confirmed",
    text: [
      `Booking reference ${intent.id}`,
      `${intent.snapshot.subject} with ${intent.snapshot.tutor.name}`,
      formatClassTime(intent.start_at, intent.end_at) ?? "Class time to be confirmed",
      `Paid ${inr(intent.amount)}`,
      `Class details ${origin}/classes/${classId}`,
      `Support ${origin}/help`,
    ].join("\n"),
  };
}
