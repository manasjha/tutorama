import { ResumeBooking } from "@/features/booking/ResumeBooking";
import { redirect } from "next/navigation";
import { bookingStages, Task } from "@/components/design-v2/task";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { ErrorState } from "@/components/ui/ErrorState";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { loadActiveBooking } from "@/features/booking/service";
import { gatewayConfig } from "@/features/checkout/razorpay";
import { scheduleBooking } from "@/features/scheduling/actions";
import { SchedulingForm } from "@/features/scheduling/SchedulingForm";
import { appRoutes } from "@/lib/constants/routes";

export default async function BookingAddressPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { supabase, student, profile } = await requireCompletedOnboarding();
  if (!student) redirect(appRoutes.scheduleClass);
  const saved = await loadActiveBooking(supabase, student.id);
  if (!saved || saved.draft.current_step !== "address_timing") redirect(appRoutes.scheduleClass);
  const [result, query] = await Promise.all([scheduleBooking(saved.draft.id, "state"), searchParams]);

  return <><ResumeBooking address />{result.state ? <SchedulingForm draftId={saved.draft.id} initial={result.state} requested={query.step}
    checkoutAvailable={!!gatewayConfig()} defaultEmail={profile?.email ?? ""} defaultPhone={profile?.phone ?? ""} />
    : <Task stage={1} stages={bookingStages} title="Your address and time" exit={appRoutes.dashboard}>
      <ErrorState title="Address and timing unavailable" message={result.error ?? "Try again in a moment."} />
      <NavigationLink href={`${appRoutes.scheduleClass}?edit=review`} className="parent-link w-fit">Review learning requirements</NavigationLink>
    </Task>}</>;
}
