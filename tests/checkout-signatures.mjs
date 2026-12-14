import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { gatewayConfig, verifySignature, webhookEvents } from "../src/features/checkout/razorpay.ts";

test("webhook signatures bind the original bytes and use a distinct secret", () => {
  const webhookSecret = "synthetic webhook secret";
  const raw = Buffer.from('{"event": "payment.captured"}');
  const signature = createHmac("sha256", webhookSecret).update(raw).digest("hex");
  assert.equal(verifySignature(raw, signature, webhookSecret), true);
  assert.equal(verifySignature(Buffer.from('{"event":"payment.captured"}'), signature, webhookSecret), false);
  assert.equal(verifySignature(raw, signature, "synthetic API secret"), false);
  assert.equal(verifySignature(raw, signature + "g", webhookSecret), false);
  assert.equal(verifySignature(raw, null, webhookSecret), false);
});

test("checkout signature binds stored order and payment", () => {
  const orderAndPayment = "order_Example|pay_Example";
  const signature = createHmac("sha256", "synthetic API secret").update(orderAndPayment).digest("hex");
  assert.equal(verifySignature(orderAndPayment, signature, "synthetic API secret"), true);
  assert.equal(verifySignature("order_Other|pay_Example", signature, "synthetic API secret"), false);
});

test("test integration requires staging, test keys and a separate webhook secret", () => {
  const values = {
    TUTORAMA_STAGING: "1", TUTORAMA_PAYMENTS: "test", RAZORPAY_KEY_ID: "rzp_test_synthetic",
    RAZORPAY_KEY_SECRET: "synthetic API secret", RAZORPAY_WEBHOOK_SECRET: "synthetic webhook secret",
    NEXT_PUBLIC_SUPABASE_URL: "https://cghwisxsgnaxfrfeuaxm.supabase.co",
  };
  const prior = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, values);
    assert.equal(gatewayConfig()?.key, values.RAZORPAY_KEY_ID);
    for (const [key, value] of Object.entries({
      TUTORAMA_STAGING: "0", TUTORAMA_PAYMENTS: "live", RAZORPAY_KEY_ID: "rzp_live_synthetic",
      RAZORPAY_WEBHOOK_SECRET: values.RAZORPAY_KEY_SECRET, NEXT_PUBLIC_SUPABASE_URL: "https://different.supabase.co",
    })) {
      process.env[key] = value;
      assert.equal(gatewayConfig(), null);
      process.env[key] = values[key];
    }
  } finally {
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  assert.deepEqual([...webhookEvents], [
    "payment.authorized", "payment.captured", "payment.failed", "refund.created", "refund.processed", "refund.failed",
  ]);
});
