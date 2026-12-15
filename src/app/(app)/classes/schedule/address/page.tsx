import { redirect } from "next/navigation";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { PageShell } from "@/components/layout/PageShell";
import { ErrorState } from "@/components/ui/ErrorState";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { loadActiveBooking } from "@/features/booking/service";
import { gatewayConfig } from "@/features/checkout/razorpay";
import { scheduleBooking } from "@/features/scheduling/actions";
import { SchedulingForm } from "@/features/scheduling/SchedulingForm";
import { appRoutes } from "@/lib/constants/routes";

export default async function BookingAddressPage() {
  const { supabase, student, profile } = await requireCompletedOnboarding();
  if (!student) redirect(appRoutes.scheduleClass);
  const saved = await loadActiveBooking(supabase, student.id);
  if (!saved || saved.draft.current_step !== "address_timing") redirect(appRoutes.scheduleClass);
  const result = await scheduleBooking(saved.draft.id, "state");

  return (
    <PageShell title="Where should the class take place?" description="Step 2 of 3 · Address and timing">
      <NavigationLink href={`${appRoutes.scheduleClass}?edit=1`}
        className="min-h-11 w-fit content-center text-sm font-semibold text-trust-blue underline">
        Back to learning requirements
      </NavigationLink>
      {result.state ? <SchedulingForm draftId={saved.draft.id} initial={result.state}
        checkoutAvailable={!!gatewayConfig()} defaultEmail={profile?.email ?? ""} defaultPhone={profile?.phone ?? ""} />
        : <ErrorState title="Address and timing unavailable" message={result.error ?? "Try again in a moment."} />}
    </PageShell>
  );
}
