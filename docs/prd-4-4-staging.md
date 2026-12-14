# Checkout on Render staging

The existing Render staging service uses the `staging` branch and Supabase project `cghwisxsgnaxfrfeuaxm`. Checkout requires `TUTORAMA_STAGING=1`, `TUTORAMA_PAYMENTS=test`, a Razorpay Test Mode key pair and a separate webhook signing secret. The gateway rejects other Supabase projects and live keys. Keep the test keys and webhook signing secret in Render Environment settings.

## Razorpay dashboard

1. Switch to **Test Mode**. Open **Account & Settings → Webhooks** and add `https://tutorama-staging.onrender.com/api/razorpay/test/webhook`.
2. Generate a strong random signing secret in a password manager. Set it as the Razorpay webhook **Secret** and set the identical value as `RAZORPAY_WEBHOOK_SECRET` on the existing Render staging service. Keep it separate from `RAZORPAY_KEY_SECRET`. Redeploy staging to load the setting.
3. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, `refund.created`, `refund.processed` and `refund.failed`. Confirm automatic capture and UPI, cards and net banking availability in the Test Mode account.
4. Confirm an unsigned POST returns 401 once the signing secret is configured. Complete checkout with Razorpay test instruments, and check the dashboard for a successful delivery. Repeat with a failed attempt and dismissal. Confirm the class appears in Home only after capture, the payment reference matches Razorpay, and a fresh draft shows ₹499.

Standard Checkout returns to the signed-in review page through the web Checkout handler. The review URL remains valid across refresh and re-login. Payment evidence is fetched from Razorpay and can be reconciled without a browser return.

## Operations

The founder or designated staging operator can run **Run payment and email reconciliation** in **Admin → Payments**. Check recent pending cases about every five minutes during active sandbox verification and review the unresolved queue daily while it has outstanding cases. A batch handles at most ten eligible records per queue. Repeat batches for a backlog. The Free Render service does not run a background scheduler. A failed batch leaves unresolved records available for retry.

For an ambiguous order creation, reconciliation looks up the exact receipt equal to the booking intent UUID. It attaches a uniquely matching order and never sends a second create-order request for that intent. If no order can be verified, use the same receipt to investigate in Test Mode before resolving the case. Resume the original order while its reservation is valid. Captured exceptions keep their original slot and amount on record. Reconcile signed events and check the provider before advising a retry. For a refund case, make any authorized refund manually in the Razorpay **Test Mode** dashboard. The application records verified provider refunds, including partial amounts and failures.

Email uses an approved staging sink. Set `TUTORAMA_EMAIL_TEST_SINK_URL`, `TUTORAMA_EMAIL_TEST_RECIPIENT` and `TUTORAMA_EMAIL_TEST_SINK_TOKEN` in Render only after confirming the sink is approved and available. The HTTPS sink accepts the JSON fields `to`, `subject`, and `text`. It must deduplicate the `Idempotency-Key` and return 2xx after durable acceptance. With no sink the email stays queued. Review queued and failed deliveries from the admin payments page after running reconciliation.

Production enablement requires a separate approved implementation and release covering live keys, merchant activation, capture, supported methods, tutor serviceability, transactional sender, support ownership, refund and cancellation terms, tax treatment, reconciliation and controlled payment verification.

### Preview confirmation messages

For a confirmed test booking, open **Admin → Payments → Recent bookings → Preview confirmation email**. It shows the same subject and body used by the staging sink, with the class schedule in IST. If a staging test recipient is configured, it appears in the preview. Opening a preview leaves the outbox and delivery state unchanged.
