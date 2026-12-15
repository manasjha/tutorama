import { redirect } from "next/navigation";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { appRoutes } from "@/lib/constants/routes";
import { PageShell } from "@/components/layout/PageShell";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { BookingForm } from "@/features/booking/BookingForm";
import { gatewayConfig, uuid } from "@/features/checkout/razorpay";
import { getTuitionForParent } from "@/features/tuitions/tuition-service";
import { loadBooking } from "@/features/booking/service";

export default async function ScheduleClassPage({ searchParams }: { searchParams: Promise<{ edit?: string; tuition?: string }> }) {
  const { student, input, supabase, user } = await requireCompletedOnboarding();
  if (!student) throw new Error("Could not load the student");
  const booking = await loadBooking(supabase, student.id, input.board, input.grade);

  const query = await searchParams;
  if (query.edit !== "1" && booking.saved?.draft.current_step === "address_timing"
    && !booking.catalogueChanged && !booking.estimateChanged) redirect(appRoutes.bookingAddress);

  const tuition = !booking.saved && typeof query.tuition === "string" && uuid.test(query.tuition)
    ? await getTuitionForParent(user.id, query.tuition) : null;

  return (
    <PageShell title="What would you like to learn?" description={`Step 1 of 3 · Class ${input.grade} · ${input.board}`}>
      {!gatewayConfig() && <p className="border-l-2 border-warning pl-3 text-sm">
        Online checkout is currently unavailable. <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get booking help</NavigationLink>
      </p>}
      <NavigationLink className="min-h-11 w-fit content-center text-sm font-semibold text-trust-blue underline"
        href={`${appRoutes.profile}?from=booking`}>Edit student profile</NavigationLink>
      <BookingForm {...booking} preferences={input.subjects} repeatSubject={tuition?.student_id === student.id ? tuition.subject : undefined} />
    </PageShell>
  );
}
