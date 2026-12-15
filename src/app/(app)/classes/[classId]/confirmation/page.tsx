import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { fulfilledClassIntent } from "@/features/checkout/service";
import { uuid } from "@/features/checkout/razorpay";
import { BookingAppointment, BookingDetails } from "@/features/checkout/Details";
import { formatClassTime } from "@/lib/utils/class-time";
import { inr } from "@/features/checkout/model";
import { primaryLink } from "@/features/learning/styles";

export default async function ConfirmationPage({ params }: { params: Promise<{ classId: string }> }) {
  const { user, supabase } = await requireCompletedOnboarding();
  const { classId } = await params;
  if (!uuid.test(classId)) notFound();
  const { data: lesson } = await supabase.from("classes").select("id,status,payment_status")
    .eq("id", classId).eq("parent_id", user.id).maybeSingle();
  if (lesson?.status !== "class_scheduled") notFound();
  const intent = await fulfilledClassIntent(user.id, classId);
  if (!intent?.captured_payment_id) notFound();
  const { data: payment } = await supabase.from("payments").select("created_at")
    .eq("class_id", classId).eq("provider_payment_id", intent.captured_payment_id).maybeSingle();
  return <PageShell title="Booking confirmed">
    <BookingAppointment snapshot={intent.snapshot} editable={false} />
    <div className="flex flex-wrap gap-4">
      <NavigationLink className={primaryLink} href={`/classes/${classId}`}>View Class Details</NavigationLink>
      <NavigationLink className="parent-link" href="/dashboard">Go to Home</NavigationLink>
    </div>
    <BookingDetails snapshot={intent.snapshot} editable={false} />
    <Card className="parent-receipt grid gap-2 break-words">
      <h2 className="font-heading text-xl font-semibold">Payment details</h2>
      <p>{lesson.payment_status === "refunded" ? "Refunded payment" : "Amount paid"} · {inr(intent.amount)}</p>
      {payment && <p>Payment recorded {formatClassTime(payment.created_at)}</p>}
      <p>Booking reference {intent.id}</p>
      <p>Payment reference {intent.captured_payment_id}</p>
    </Card>
  </PageShell>;
}
