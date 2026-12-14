import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { checkoutDb } from "@/features/checkout/service";
import { uuid } from "@/features/checkout/razorpay";
import { BookingDetails } from "@/features/checkout/Details";
import { formatClassTime } from "@/lib/utils/class-time";
import { inr, type Intent } from "@/features/checkout/model";
import { primaryLink } from "@/features/learning/styles";

export default async function ConfirmationPage({ params }: { params: Promise<{ classId: string }> }) {
  const { user, supabase } = await requireCompletedOnboarding();
  const { classId } = await params;
  if (!uuid.test(classId)) notFound();
  const { data: lesson } = await supabase.from("classes").select("id,status,payment_status")
    .eq("id", classId).eq("parent_id", user.id).maybeSingle();
  if (lesson?.status !== "class_scheduled") notFound();
  const { data: intent } = await checkoutDb().from("booking_intents").select("*")
    .eq("class_id", classId).eq("parent_id", user.id).eq("state", "fulfilled").maybeSingle<Intent>();
  if (!intent?.captured_payment_id) notFound();
  const { data: payment } = await supabase.from("payments").select("created_at")
    .eq("class_id", classId).eq("provider_payment_id", intent.captured_payment_id).maybeSingle();
  return <PageShell title="Booking confirmed">
    <Card className="grid gap-2 break-words">
      <h2 className="font-heading text-xl font-semibold">Payment details</h2>
      <p>Amount paid {inr(intent.amount)} · {lesson.payment_status === "refunded" ? "Refunded" : "Captured"}</p>
      {payment && <p>Payment recorded {formatClassTime(payment.created_at)}</p>}
      <p>Booking reference {intent.id}</p>
      <p>Payment reference {intent.captured_payment_id}</p>
    </Card>
    <BookingDetails snapshot={intent.snapshot} editable={false} />
    <div className="flex flex-wrap gap-4">
      <NavigationLink className={primaryLink} href={`/classes/${classId}`}>View Class Details</NavigationLink>
      <NavigationLink className="min-h-11 content-center font-semibold text-trust-blue underline" href="/dashboard">Go to Home</NavigationLink>
    </div>
  </PageShell>;
}
