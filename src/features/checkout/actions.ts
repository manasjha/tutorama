"use server";

import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { gateway, gatewayConfig, paymentId, uuid, verifySignature, type GatewayOrder } from "./razorpay";
import { checkoutDb, getIntent, readReview, recoverOrder, refreshIntent, saveOrder } from "./service";
import type { Intent } from "./model";

function status(intent: Intent) {
  const expired = Date.parse(intent.protected_until) <= Date.now();
  return {
    id: intent.id, classId: intent.class_id, expiry: intent.protected_until,
    state: expired && ["checkout_ready", "failed"].includes(intent.state) ? "expired" : intent.state,
    orderId: intent.order_id, amount: intent.amount, currency: intent.currency,
    refunded: intent.exception === "refund_processed",
  };
}

export async function startCheckout(draft: string, hold: string, quote: { version: string; amount: number; revision: number }) {
  const { user } = await requireCompletedOnboarding();
  const config = gatewayConfig();
  if (!config) return { error: "Test checkout is currently unavailable." };
  if (!uuid.test(draft) || !uuid.test(hold) || typeof quote?.version !== "string" ||
      !Number.isSafeInteger(quote.amount) || !Number.isSafeInteger(quote.revision)) {
    return { error: "This reservation is unavailable." };
  }
  try {
    const readiness = await checkoutDb().rpc("parent_intro_available", { owner_key: user.id });
    if (readiness.error) return { error: "Coverage and pricing checks are currently unavailable." };
    const review = await readReview(user.id, draft, hold, quote);
    if (!review?.intent) return { error: "Refresh the review to check your current reservation and price." };
    if (!review.visitApproved) return { error: "Confirm your apartment and address with Tutorama before checkout." };
    let intent = review.intent;
    if (intent.pricing_version !== quote.version || intent.amount !== quote.amount || intent.revision !== quote.revision) {
      return { error: "Refresh your review before continuing with the agreed price." };
    }
    if (review.createOrder) {
      // Only the transaction that inserted the intent can create its order.
      intent = await saveOrder(intent, await gateway<GatewayOrder>("orders", {
        amount: intent.amount, currency: intent.currency, receipt: intent.id, partial_payment: false,
      }));
    } else {
      intent = await refreshIntent(intent);
    }
    const current = status(intent);
    if (!["checkout_ready", "failed"].includes(current.state) || !current.orderId) return { current };
    return { current, key: config.key };
  } catch {
    return { error: "We couldn’t verify checkout yet. Refresh this review before trying again." };
  }
}

export async function checkCheckout(id: string, callback?: { payment: string; order: string; signature: string }) {
  const { user } = await requireCompletedOnboarding();
  const config = gatewayConfig();
  if (!config || !uuid.test(id)) return { error: "Payment verification is currently unavailable." };
  try {
    const intent = await getIntent(id, user.id);
    if (!intent) return { error: "This booking is unavailable." };
    if (callback && (!intent.order_id || callback.order !== intent.order_id || !paymentId.test(callback.payment) ||
      !verifySignature(`${intent.order_id}|${callback.payment}`, callback.signature, config.secret))) {
      return { error: "The payment response could not be verified. Check payment status before paying again." };
    }
    if (intent.class_id) return { current: status(intent) };
    return { current: status(await refreshIntent(await recoverOrder(intent), callback?.payment)) };
  } catch {
    return { error: "We couldn’t verify the payment yet. Please check again before paying." };
  }
}
