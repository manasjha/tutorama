import { createHmac, timingSafeEqual } from "node:crypto";

export const webhookEvents = new Set([
  "payment.authorized", "payment.captured", "payment.failed",
  "refund.created", "refund.processed", "refund.failed",
]);

export function verifySignature(message: string | Buffer, signature: string | null, secret: string) {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(signature, "hex"));
}

export function gatewayConfig() {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (process.env.TUTORAMA_STAGING !== "1" || process.env.TUTORAMA_PAYMENTS !== "test" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://cghwisxsgnaxfrfeuaxm.supabase.co" ||
      !key?.startsWith("rzp_test_") || !secret || !webhookSecret || webhookSecret === secret) return null;
  return { key, secret, webhookSecret };
}

export type GatewayOrder = { id: string; entity: string; receipt: string; amount: number; currency: string };
export type GatewayPayment = { id: string; entity: string; order_id: string; amount: number; currency: string;
  status: string; captured: boolean; amount_refunded: number };
export type GatewayRefund = { id: string; entity: string; payment_id: string; amount: number; status: string };

export async function gateway<T>(path: string, body?: object): Promise<T> {
  const config = gatewayConfig();
  if (!config) throw new Error("Test checkout disabled");
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.key}:${config.secret}`).toString("base64")}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Gateway request failed");
  return response.json();
}

export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const orderId = /^order_[a-z\d]+$/i;
export const paymentId = /^pay_[a-z\d]+$/i;
export const refundId = /^rfnd_[a-z\d]+$/i;
