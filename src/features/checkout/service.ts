import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service-role";
import type { Intent, Review } from "./model";
import { gateway, orderId, paymentId, refundId, type GatewayOrder, type GatewayPayment, type GatewayRefund } from "./razorpay";

// The checkout relations are server-only and use their own domain types.
export function checkoutDb(): SupabaseClient {
  const client = createServiceClient();
  if (!client) throw new Error("Checkout storage unavailable");
  return client;
}

export async function readReview(owner: string, draft: string, hold: string,
  quote?: { version: string; amount: number; revision: number }) {
  const { data, error } = await checkoutDb().rpc("review_booking", {
    owner_key: owner, draft_key: draft, hold_key: hold,
    accepted_version: quote?.version ?? null, accepted_amount: quote?.amount ?? null,
    accepted_revision: quote?.revision ?? null,
  });
  if (error) throw new Error("Could not load booking review");
  return data as Review | null;
}

export async function fulfilledClassIntent(owner: string, classId: string) {
  const { data } = await checkoutDb().from("booking_intents").select("*")
    .eq("class_id", classId).eq("parent_id", owner).eq("state", "fulfilled").maybeSingle<Intent>();
  return data;
}

export async function getIntent(id: string, owner?: string) {
  const query = checkoutDb().from("booking_intents").select("*").eq("id", id).eq("mode", "test");
  if (owner) query.eq("parent_id", owner);
  const { data, error } = await query.maybeSingle<Intent>();
  if (error) throw new Error("Could not read checkout status");
  return data;
}

export async function saveOrder(intent: Intent, order: GatewayOrder) {
  if (order.entity !== "order" || !orderId.test(order.id) || order.receipt !== intent.id ||
      order.amount !== intent.amount || order.currency !== intent.currency) throw new Error("Order identity mismatch");
  const { data, error } = await checkoutDb().from("booking_intents")
    .update({ order_id: order.id, state: "checkout_ready", checked_at: new Date().toISOString() })
    .eq("id", intent.id).eq("state", "creating_order").is("order_id", null)
    .select("*").maybeSingle<Intent>();
  if (error) throw new Error("Could not store order");
  const current = data ?? await getIntent(intent.id);
  if (!current || current.order_id !== order.id) throw new Error("Order could not be reconciled");
  return current;
}

async function orderIntent(id: string) {
  const db = checkoutDb();
  const { data, error } = await db.from("booking_intents").select("*").eq("order_id", id)
    .eq("mode", "test").maybeSingle<Intent>();
  if (error) throw new Error("Could not check order");
  if (data) return data;
  const order = await gateway<GatewayOrder>(`orders/${id}`);
  if (!/^[\da-f-]{36}$/i.test(order.receipt)) return null;
  const candidate = await getIntent(order.receipt);
  if (!candidate) return null;
  return saveOrder(candidate, order);
}

async function applyPayment(intent: Intent, payment: GatewayPayment) {
  if (payment.entity !== "payment" || !paymentId.test(payment.id) || payment.order_id !== intent.order_id ||
      payment.amount !== intent.amount || payment.currency !== intent.currency) throw new Error("Payment identity mismatch");
  const state = payment.status;
  if (state === "captured" && !payment.captured) throw new Error("Capture evidence unavailable");
  if (!["authorized", "failed", "captured", "refunded"].includes(state)) return;
  const db = checkoutDb();
  const { error } = await db.rpc("record_booking_payment", {
    intent_key: intent.id, order_key: intent.order_id, payment_key: payment.id,
    amount_paid: payment.amount, currency_code: payment.currency, payment_state: state,
  });
  if (error) throw new Error("Could not persist payment evidence");
  if (state === "captured") {
    const result = await db.rpc("fulfill_booking", { intent_key: intent.id });
    if (result.error) throw new Error("Could not finalize captured payment");
  }
}

export async function refreshIntent(intent: Intent, suppliedPayment?: string) {
  if (!intent.order_id) return intent;
  if (suppliedPayment) {
    if (!paymentId.test(suppliedPayment)) throw new Error("Invalid payment identifier");
    const payment = await gateway<GatewayPayment>(`payments/${suppliedPayment}`);
    if (payment.id !== suppliedPayment) throw new Error("Payment identity mismatch");
    await applyPayment(intent, payment);
  } else {
    const { items } = await gateway<{ items: GatewayPayment[] }>(`orders/${intent.order_id}/payments`);
    // Capture precedes failures from older gateway attempts.
    for (const item of items.filter(item => item.status === "captured" || item.status === "refunded")) {
      await applyPayment(intent, item);
    }
    for (const item of items.filter(item => item.status === "authorized" || item.status === "failed")) {
      await applyPayment(intent, item);
    }
  }
  const { error } = await checkoutDb().from("booking_intents").update({ checked_at: new Date().toISOString() })
    .eq("id", intent.id);
  if (error) throw new Error("Could not record reconciliation");
  return await getIntent(intent.id) ?? intent;
}

type GatewayEvent = { id: string; event_type: string; order_id: string | null; payment_id: string | null;
  refund_id: string | null; processed_at: string | null; attempts: number };

export async function processEvent(event: GatewayEvent) {
  if (event.processed_at) return;
  const db = checkoutDb();
  const attempt = await db.from("booking_gateway_events").update({ attempts: event.attempts + 1 }).eq("id", event.id);
  if (attempt.error) throw new Error("Could not update event");
  if (event.payment_id && paymentId.test(event.payment_id)) {
    const payment = await gateway<GatewayPayment>(`payments/${event.payment_id}`);
    if (payment.id !== event.payment_id || !orderId.test(payment.order_id) ||
      (event.order_id && event.order_id !== payment.order_id)) throw new Error("Event identity mismatch");
    const intent = await orderIntent(payment.order_id);
    if (intent) {
      await applyPayment(intent, payment);
      if (event.refund_id && refundId.test(event.refund_id)) {
        const refund = await gateway<GatewayRefund>(`payments/${payment.id}/refunds/${event.refund_id}`);
        if (refund.entity !== "refund" || refund.id !== event.refund_id || refund.payment_id !== payment.id) {
          throw new Error("Refund identity mismatch");
        }
        const { error } = await db.rpc("record_booking_refund", { refund_key: refund.id, payment_key: payment.id,
          amount_refunded: refund.amount, refund_state: refund.status });
        if (error) throw new Error("Could not record refund");
      }
    }
  }
  const { error } = await db.from("booking_gateway_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id);
  if (error) throw new Error("Could not mark event processed");
}

export async function parentIntents(parent: string) {
  if (process.env.TUTORAMA_STAGING !== "1") return [];
  const { data, error } = await checkoutDb().from("booking_intents").select("*").eq("parent_id", parent)
    .eq("mode", "test").neq("state", "fulfilled").order("created_at", { ascending: false }).limit(10)
    .returns<Intent[]>();
  if (error) throw new Error("Could not load booking recovery");
  return data;
}

export async function recoverOrder(intent: Intent) {
  if (intent.order_id || intent.state !== "creating_order") return intent;
  const { items } = await gateway<{items: GatewayOrder[]}>(`orders?receipt=${intent.id}&count=100`);
  const matches = items.filter(order => order.receipt === intent.id);
  if (matches.length === 1) return saveOrder(intent, matches[0]);
  const { error } = await checkoutDb().from("booking_intents").update({ checked_at: new Date().toISOString(),
    exception: matches.length > 1 ? "multiple_gateway_orders" : "order_creation_uncertain" })
    .eq("id", intent.id).eq("state", "creating_order");
  if (error) throw new Error("Could not record order reconciliation");
  return intent;
}

export function requestTime() { return Date.now(); }
