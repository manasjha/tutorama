import { NavigationLink } from "@/components/layout/NavigationProgress";
import { Card } from "@/components/ui/Card";
import { inr, reviewUrl, type Intent } from "./model";

export function PaymentRecovery({ intents }: { intents: Intent[] }) {
  const visible = intents.filter(intent => intent.state !== "expired" || intent.exception === "refund_processed");
  if (!visible.length) return null;
  return <section className="grid gap-3">
    <h2 className="font-heading text-xl font-semibold">Action needed</h2>
    {visible.map(intent => <Card key={intent.id} className="grid gap-2">
      <p>{intent.snapshot.subject} · {inr(intent.amount)}</p>
      <NavigationLink className="min-h-11 w-fit content-center font-semibold text-trust-blue underline"
        href={reviewUrl(intent.draft_id, intent.hold_id)}>Review booking and payment status</NavigationLink>
    </Card>)}
  </section>;
}
