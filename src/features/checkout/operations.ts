import "server-only";
import { checkoutDb, processEvent, recoverOrder, refreshIntent } from "./service";
import { gatewayConfig } from "./razorpay";
import { classTime, inr, type Intent } from "./model";

async function sendEmail(row: { class_id: string; intent_id: string; attempts: number }) {
  // The approved staging sink accepts an idempotency key and returns 2xx after durable acceptance.
  const endpoint = process.env.TUTORAMA_EMAIL_TEST_SINK_URL;
  const recipient = process.env.TUTORAMA_EMAIL_TEST_RECIPIENT;
  const token = process.env.TUTORAMA_EMAIL_TEST_SINK_TOKEN;
  if (!endpoint?.startsWith("https://") || !recipient || !token) return;
  const db = checkoutDb();
  const { data: claim, error } = await db.from("booking_email_outbox").update({
    attempts: row.attempts + 1, next_attempt: new Date(Date.now() + Math.min(360, 5 * 2 ** Math.min(row.attempts, 7)) * 60000).toISOString(),
  }).eq("class_id", row.class_id).eq("attempts", row.attempts).is("sent_at", null)
    .lte("next_attempt", new Date().toISOString()).select("class_id").maybeSingle();
  if (error) throw new Error("Could not claim email");
  if (!claim) return;
  const { data: intent } = await db.from("booking_intents").select("*").eq("id", row.intent_id)
    .eq("state", "fulfilled").eq("mode", "test").single<Intent>();
  if (!intent) throw new Error("Email booking unavailable");
  const origin = "https://tutorama-staging.onrender.com";
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`,
      "Idempotency-Key": `tutorama-booking-confirmed-${row.class_id}` },
    body: JSON.stringify({
      to: recipient, subject: "Your Tutorama class is confirmed",
      text: [
        `Booking reference ${intent.id}`,
        `${intent.snapshot.subject} with ${intent.snapshot.tutor.name}`,
        classTime(intent.start_at), `Paid ${inr(intent.amount)}`,
        `Class details ${origin}/classes/${row.class_id}`, `Support ${origin}/help`,
      ].join("\n"),
    }),
  });
  if (!response.ok) throw new Error("Confirmation email delivery failed");
  const sent = await db.from("booking_email_outbox").update({ sent_at: new Date().toISOString() })
    .eq("class_id", row.class_id).is("sent_at", null).select("class_id").maybeSingle();
  if (sent.error) throw new Error("Could not record email delivery");
  if (sent.data) await db.from("events").insert({ user_id: intent.parent_id, event_name: "email_sent",
    page_path: "/classes", properties: { class_id: row.class_id, mode: intent.mode } });
}

export async function reconcileBatch() {
  if (!gatewayConfig()) throw new Error("Test payments disabled");
  const db = checkoutDb();
  const [inbox, intents, outbox] = await Promise.all([
    db.from("booking_gateway_events").select("*").is("processed_at", null)
      .order("attempts").order("received_at").limit(10),
    db.from("booking_intents").select("*").eq("mode", "test")
      .in("state", ["creating_order", "checkout_ready", "pending", "captured", "failed", "refund_required"])
      .order("checked_at", { nullsFirst: true }).limit(10).returns<Intent[]>(),
    db.from("booking_email_outbox").select("class_id,intent_id,attempts").is("sent_at", null)
      .lte("next_attempt", new Date().toISOString()).order("next_attempt").limit(10),
  ]);
  if (inbox.error || intents.error || outbox.error) throw new Error("Could not read reconciliation queues");
  let failed = 0;
  for (const event of inbox.data) {
    try { await processEvent(event); } catch { failed++; }
  }
  for (const intent of intents.data) {
    try { await refreshIntent(await recoverOrder(intent)); } catch {
      failed++;
      await db.from("booking_intents").update({ checked_at: new Date().toISOString() }).eq("id", intent.id);
    }
  }
  for (const row of outbox.data) {
    try { await sendEmail(row); } catch { failed++; }
  }
  return { events: inbox.data.length, intents: intents.data.length, emails: outbox.data.length, failed };
}
