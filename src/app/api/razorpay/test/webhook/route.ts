import { createHash } from "node:crypto";
import { checkoutDb, processEvent } from "@/features/checkout/service";
import { gatewayConfig, paymentId, verifySignature, webhookEvents } from "@/features/checkout/razorpay";

export async function POST(request: Request) {
  const config = gatewayConfig();
  if (!config) return new Response(null, { status: 503 });
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.byteLength > 256_000) return new Response(null, { status: 413 });
  if (!verifySignature(raw, request.headers.get("x-razorpay-signature"), config.webhookSecret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const { event, payload } = JSON.parse(raw.toString("utf8"));
    if (!webhookEvents.has(event)) return new Response(null, { status: 204 });
    const refund = payload?.refund?.entity;
    const payment = payload?.payment?.entity;
    const paymentKey = refund?.payment_id ?? payment?.id;
    if (typeof paymentKey !== "string" || !paymentId.test(paymentKey)) return new Response(null, { status: 400 });
    const id = request.headers.get("x-razorpay-event-id") || createHash("sha256").update(raw).digest("hex");
    const db = checkoutDb();
    const stored = await db.from("booking_gateway_events").upsert({
      id, event_type: event, order_id: payment?.order_id ?? null, payment_id: paymentKey, refund_id: refund?.id ?? null,
    }, { onConflict: "id", ignoreDuplicates: true });
    if (stored.error) throw stored.error;
    const { data, error } = await db.from("booking_gateway_events").select("*").eq("id", id).single();
    if (error) throw error;
    await processEvent(data);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
