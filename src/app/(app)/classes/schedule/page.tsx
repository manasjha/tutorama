import { redirect } from "next/navigation";
import { appRoutes } from "@/lib/constants/routes";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { BookingForm } from "@/features/booking/BookingForm";
import { gatewayConfig, uuid } from "@/features/checkout/razorpay";
import { getTuitionForParent } from "@/features/tuitions/tuition-service";
import { loadBooking, loadBookingAttachments } from "@/features/booking/service";

export default async function ScheduleClassPage({ searchParams }: { searchParams: Promise<{ edit?: string; tuition?: string }> }) {
  const { student, input, supabase, user } = await requireCompletedOnboarding();
  if (!student) throw new Error("Could not load the student");
  const [booking, query] = await Promise.all([loadBooking(supabase, student.id, input.board, input.grade), searchParams]);
  if (!query.edit && booking.saved?.draft.current_step === "address_timing"
    && !booking.catalogueChanged && !booking.estimateChanged) redirect(appRoutes.bookingAddress);

  const [attachments, tuition] = await Promise.all([
    booking.saved ? loadBookingAttachments(supabase, booking.saved.draft.id) : [],
    !booking.saved && typeof query.tuition === "string" && uuid.test(query.tuition)
      ? getTuitionForParent(user.id, query.tuition) : null,
  ]);

  return <BookingForm {...booking} attachments={attachments} preferences={input.subjects} checkoutAvailable={!!gatewayConfig()} editStage={query.edit}
    repeatSubject={tuition?.student_id === student.id ? tuition.subject : undefined} />;
}
