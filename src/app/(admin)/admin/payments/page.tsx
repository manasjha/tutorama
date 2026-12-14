import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { checkoutDb } from "@/features/checkout/service";
import { formatClassTime } from "@/lib/utils/class-time";
import { confirmationEmail } from "@/features/checkout/confirmation-email";
import { inr, type Intent } from "@/features/checkout/model";
import { gatewayConfig } from "@/features/checkout/razorpay";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const { profile } = await getAuthenticatedParentSession();
  if (profile?.role !== "admin") notFound();
  if (process.env.TUTORAMA_STAGING !== "1") return <PageShell title="Payments"><p>No test payment records available.</p></PageShell>;
  const db = checkoutDb();
  const [intents, refunds, cases, emails] = await Promise.all([
    db.from("booking_intents").select("*").order("created_at", { ascending: false }).limit(50).returns<Intent[]>(),
    db.from("booking_refunds").select("id,payment_id,status,amount,checked_at").order("checked_at", { ascending: false }).limit(50),
    db.from("booking_refund_cases").select("*").order("created_at", { ascending: false }).limit(50),
    db.from("booking_email_outbox").select("class_id,intent_id,attempts,sent_at").order("next_attempt").limit(50),
  ]);
  if (intents.error || refunds.error || cases.error || emails.error) throw new Error("Could not load payment operations");
  return <PageShell title="Payments" description="Razorpay Test Mode">
    {gatewayConfig() && <form action="/api/razorpay/test/reconcile" method="post">
      <button className="min-h-11 font-semibold text-trust-blue underline">Run payment and email reconciliation</button>
    </form>}
    <h2 className="font-heading text-xl font-semibold">Refund cases</h2>
    {cases.data.map(row => <Card key={row.payment_id} className="grid gap-1 break-all">
      <p>{row.reason.replaceAll("_", " ")} · {inr(row.amount)}</p>
      <p>{row.payment_id} · Booking {row.intent_id}</p>
      <p>{refunds.data.filter(refund => refund.payment_id === row.payment_id)
        .map(refund => `${refund.status} ${inr(refund.amount)}`).join(", ") || "Awaiting manual refund"}</p>
    </Card>)}
    {!cases.data.length && <p>No refund cases.</p>}
    <h2 className="font-heading text-xl font-semibold">Verified refunds</h2>
    {refunds.data.map(row => <Card key={row.id} className="grid gap-1 break-all">
      <p>{row.status} · {inr(row.amount)} · {row.id}</p><p>{row.payment_id} · {formatClassTime(row.checked_at)}</p>
    </Card>)}
    <h2 className="font-heading text-xl font-semibold">Recent bookings</h2>
    {intents.data.map(intent => {
      const email = emails.data.find(row => row.intent_id === intent.id);
      const preview = email && intent.state === "fulfilled" && intent.mode === "test" && intent.class_id === email.class_id
        ? confirmationEmail(intent, email.class_id, process.env.TUTORAMA_EMAIL_TEST_RECIPIENT)
        : null;
      return <Card key={intent.id} className="grid gap-1 break-words">
        <p><strong>{intent.state.replaceAll("_", " ")}</strong> · {inr(intent.amount)} · {intent.snapshot.tutor.name}</p>
        <p>Class time {formatClassTime(intent.start_at, intent.end_at)}</p>
        <p className="break-all">Booking {intent.id} · Order {intent.order_id ?? "awaiting ID"}</p>
        {intent.captured_payment_id && <p>Payment {intent.captured_payment_id}</p>}
        {intent.exception && <p>{intent.exception.replaceAll("_", " ")}</p>}
        <p>Created {formatClassTime(intent.created_at)}{intent.checked_at && ` · Checked ${formatClassTime(intent.checked_at)}`}</p>
        {email && <p>Email {email.sent_at ? "sent" : `queued · ${email.attempts} attempts`}</p>}
        {preview && <details className="min-w-0 rounded-lg border border-border-soft px-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Preview confirmation email</summary>
          <div className="grid gap-2 pb-3 text-sm">
            <p>To: {preview.to ?? "Staging test recipient is unset"}</p>
            <p>Subject: {preview.subject}</p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{preview.text}</p>
          </div>
        </details>}
      </Card>;
    })}
    {!intents.data.length && <p>No checkout attempts.</p>}
  </PageShell>;
}
