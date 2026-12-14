import { notFound, redirect } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { CheckoutButton } from "@/features/checkout/CheckoutButton";
import { BookingDetails } from "@/features/checkout/Details";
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
    return <PageShell title="Review your class"><Card>
      <p>{review?.error === "unresolved" ? "Check your existing payment before starting a new booking." : "This reservation is unavailable."}</p>
      <NavigationLink className="font-semibold text-trust-blue underline" href={review?.error ? appRoutes.classes : appRoutes.bookingAddress}>
        {review?.error ? "Go to Classes" : "Choose an available time"}
      </NavigationLink>
    </Card></PageShell>;
  }
  const expired = intent && (intent.state === "expired" ||
    (["checkout_ready", "failed"].includes(intent.state) && Date.parse(intent.protected_until) <= Date.parse(review.serverNow)));
  return <PageShell title="Review your class">
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-4">
        <BookingDetails snapshot={snapshot} editable={!intent} />
        <Card><p>For cancellations, rescheduling or refund assistance, contact Tutorama.</p>
          <NavigationLink className="inline-block min-h-11 content-center font-semibold text-trust-blue underline" href={appRoutes.help}>
            Cancellation, refund and booking support
          </NavigationLink>
        </Card>
      </div>
      <Card className="sticky bottom-0 z-10 grid h-fit gap-2 border-border-soft shadow-md lg:top-6">
        <h2 className="font-heading text-lg font-semibold">Bill summary</h2>
        <p className="flex justify-between gap-2 text-sm"><span>50-minute class</span><span>{inr(regular)}</span></p>
        {discount > 0 && <p className="flex justify-between gap-2 text-sm"><span>First-class discount</span><span>−{inr(discount)}</span></p>}
        <p className="text-xs text-text-muted">Inclusive of applicable taxes</p>
        <CheckoutButton draft={draftId} hold={holdId} offer={{ version, amount, revision }} serverNow={review.serverNow}
          expires={intent?.protected_until ?? snapshot.expiresAt} enabled={!!gatewayConfig()}
          initial={intent && { id: intent.id, state: expired ? "expired" : intent.state, refunded: intent.exception === "refund_processed" }} />
        {expired && <NavigationLink className="min-h-11 content-center text-sm font-semibold text-trust-blue underline"
          href={appRoutes.bookingAddress}>Choose another time</NavigationLink>}
      </Card>
    </div>
  </PageShell>;
}
