import { notFound, redirect } from "next/navigation";
import { bookingStages, Task } from "@/components/design-v2/task";
import { Document } from "@/components/design-v2/primitives";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { CheckoutButton } from "@/features/checkout/CheckoutButton";
import { BookingAppointment, BookingDetails } from "@/features/checkout/Details";
import { inr } from "@/features/checkout/model";
import { gatewayConfig, uuid } from "@/features/checkout/razorpay";
import { readReview } from "@/features/checkout/service";
import { appRoutes } from "@/lib/constants/routes";

export default async function BookingReviewPage({ params }: { params: Promise<{ draftId: string; holdId: string }> }) {
  const { user } = await requireCompletedOnboarding();
  const { draftId, holdId } = await params;
  if (!uuid.test(draftId) || !uuid.test(holdId)) notFound();
  const review = await readReview(user.id, draftId, holdId);
  if (review?.intent?.class_id) redirect(`/classes/${review.intent.class_id}/confirmation`);
  const intent = review?.intent;
  const snapshot = intent?.snapshot ?? review?.snapshot;
  const amount = intent?.amount ?? review?.amount;
  const regular = intent?.regular ?? review?.regular;
  const discount = intent?.discount ?? review?.discount;
  const version = intent?.pricing_version ?? review?.version;
  const revision = intent?.revision ?? review?.revision;
  if (!review || !snapshot || amount === undefined || regular === undefined ||
      discount === undefined || !version || revision === undefined) {
    return <Task stage={4} stages={bookingStages} title="Review your class" exit={appRoutes.dashboard}>
      <p>{review?.error === "unresolved" ? "Check your existing payment before starting a new booking." : "This reservation is unavailable."}</p>
      <NavigationLink className="font-semibold text-trust-blue underline" href={review?.error ? appRoutes.classes : appRoutes.bookingAddress}>
        {review?.error ? "Go to Classes" : "Choose an available time"}
      </NavigationLink>
    </Task>;
  }
  const expired = intent && (intent.state === "expired" ||
    (["checkout_ready", "failed"].includes(intent.state) && Date.parse(intent.protected_until) <= Date.parse(review.serverNow)));
  const enabled = !!gatewayConfig();
  return <Task stage={4} stages={bookingStages} title="Review your class" exit={appRoutes.dashboard}>
    <BookingAppointment snapshot={snapshot} editable={!intent} />
    <Document title="Bill summary" className="v2-receipt">
      <dl className="v2-receipt-lines">
        <div><dt>50-minute class</dt><dd>{inr(regular)}</dd></div>
        {discount > 0 && <div><dt>First-class discount</dt><dd>−{inr(discount)}</dd></div>}
        <div className="v2-receipt-total"><dt>Total payable</dt><dd>{inr(amount)}</dd></div>
      </dl>
      <p className="v2-small">Inclusive of applicable taxes</p>
      {!enabled && <p className="mt-2 border-l-2 border-warning pl-3 text-sm">Checkout is currently unavailable.</p>}
    </Document>
    <BookingDetails snapshot={snapshot} editable={!intent} />
    <CheckoutButton draft={draftId} hold={holdId} offer={{ version, amount, revision }} serverNow={review.serverNow}
      expires={intent?.protected_until ?? snapshot.expiresAt} enabled={enabled} editable={!intent}
      initial={intent && { id: intent.id, state: expired ? "expired" : intent.state, refunded: intent.exception === "refund_processed" }} />
  </Task>;
}
