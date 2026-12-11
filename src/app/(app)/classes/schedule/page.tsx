import { NavigationLink } from "@/components/layout/NavigationProgress";
import { appRoutes } from "@/lib/constants/routes";
import { PageShell } from "@/components/layout/PageShell";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { BookingForm } from "@/features/booking/BookingForm";
import { loadBooking } from "@/features/booking/service";

export default async function ScheduleClassPage() {
  const { student, input, supabase } = await requireCompletedOnboarding();
  if (!student) throw new Error("Could not load the student");
  const booking = await loadBooking(supabase, student.id, input.board, input.grade);

  return (
    <PageShell title="What would you like to learn?" description={`Class ${input.grade} · ${input.board}`}>
      <NavigationLink className="min-h-11 w-fit content-center text-sm font-semibold text-trust-blue underline"
        href={appRoutes.profile}>Edit student profile</NavigationLink>
      <BookingForm {...booking} preferences={input.subjects} />
    </PageShell>
  );
}
