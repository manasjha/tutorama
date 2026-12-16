"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Action } from "@/components/design-v2/primitives";
import { TaskActions } from "@/components/design-v2/task";
import { NavigationLink, useTaskNavigation } from "@/components/layout/NavigationProgress";
import { appRoutes } from "@/lib/constants/routes";
import { primaryLink } from "@/features/learning/styles";
import { checkCheckout, startCheckout } from "./actions";
import { inr } from "./model";

type Callback = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Checkout = { open: () => void; on: (name: string, handler: () => void) => void };
type Options = { key: string; order_id: string; amount: number; currency: string; name: string; description: string;
  handler: (value: Callback) => void; modal: { ondismiss: () => void } };

const messages: Record<string, string> = {
  creating_order: "We’re checking whether checkout was created. Please don’t pay again.",
  pending: "We’re checking your payment. Please don’t pay again.",
  failed: "Payment didn’t go through. Your booking details are saved.",
  expired: "Your reserved time is no longer held. Choose another available time.",
  captured: "We received your payment and are confirming your class. Please don’t pay again.",
  refund_required: "Your class could not be confirmed. Tutorama will help arrange a refund.",
};

export function CheckoutButton({ draft, hold, offer, expires, serverNow, enabled, editable, initial }: {
  draft: string; hold: string; offer: { version: string; amount: number; revision: number };
  expires: string; serverNow: string; enabled: boolean; editable: boolean; initial?: { id: string; state: string; refunded: boolean };
}) {
  const router = useRouter();
  const navigate = useTaskNavigation();
  const [current, setCurrent] = useState(initial);
  const [deadline, setDeadline] = useState(expires);
  const [seconds, setSeconds] = useState(Math.max(0, Math.ceil((Date.parse(expires) - Date.parse(serverNow)) / 1000)));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const refreshCount = useRef(0);

  useEffect(() => {
    const skew = Date.parse(serverNow) - Date.now();
    const timer = setInterval(() => setSeconds(Math.max(0,
      Math.ceil((Date.parse(deadline) - (Date.now() + skew)) / 1000))), 250);
    return () => clearInterval(timer);
  }, [deadline, serverNow]);

  function consume(next: { id: string; state: string; classId: string | null; expiry: string; refunded: boolean }) {
    setCurrent(next);
    setDeadline(next.expiry);
    if (next.classId) {
      const href = `/classes/${next.classId}/confirmation`;
      if (navigate) navigate(href, true);
      else router.replace(href);
    }
  }

  async function check(id: string, callback?: Callback) {
    setBusy(true);
    try {
      const result = await checkCheckout(id, callback && {
        payment: callback.razorpay_payment_id, order: callback.razorpay_order_id, signature: callback.razorpay_signature,
      });
      setError(result.error ?? "");
      if (result.current) consume(result.current);
    } catch {
      setError("Payment status is temporarily unavailable. Please check again before paying.");
    } finally {
      setBusy(false);
      active.current = false;
    }
  }

  const currentId = current?.id;
  const currentState = current?.state;
  useEffect(() => {
    if (!currentId || !["pending", "captured", "creating_order"].includes(currentState ?? "")) return;
    const timer = setInterval(async () => {
      if (active.current || refreshCount.current >= 6) return;
      refreshCount.current++;
      active.current = true;
      try {
        const result = await checkCheckout(currentId);
        if (result.current) {
          setCurrent(result.current);
          setDeadline(result.current.expiry);
          if (result.current.classId) router.replace(`/classes/${result.current.classId}/confirmation`);
        }
      } catch {
        // The manual status check remains available when polling ends.
      } finally {
        active.current = false;
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [currentId, currentState, router]);

  async function pay() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    let opened = false;
    try {
      const result = await startCheckout(draft, hold, offer);
      if (result.error) setError(result.error);
      const next = result.current;
      if (next) consume(next);
      if (!next?.orderId || !result.key) return;
      const Razorpay = (window as Window & { Razorpay?: new (options: Options) => Checkout }).Razorpay;
      if (!Razorpay) throw new Error("Checkout script unavailable");
      const checkout = new Razorpay({
        key: result.key, order_id: next.orderId, amount: next.amount, currency: next.currency,
        name: "Tutorama", description: "One 50-minute tutoring class",
        handler: (value) => void check(next.id, value),
        modal: { ondismiss: () => void check(next.id) },
      });
      checkout.on("payment.failed", () => {
        setError("Payment didn’t go through. Follow the retry instructions in checkout.");
      });
      checkout.open();
      opened = true;
    } catch {
      setError("Checkout was interrupted. Check the booking status before trying again.");
    } finally {
      if (!opened) {
        active.current = false;
        setBusy(false);
      }
    }
  }

  const canPay = !current || ["checkout_ready", "failed"].includes(current.state);
  return <>
    {enabled && <Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)}
      onError={() => setError("Checkout could not load. Refresh the page to try again.")} />}
    <p role="status" className="text-sm">{error || (current?.refunded ? "Your payment was refunded." :
      (current && messages[current.state]) || (!seconds ? messages.expired : !enabled ? "Checkout is currently unavailable." : !ready ? "Loading secure checkout…" : ""))}</p>
    {seconds > 0 && <p role="timer" aria-live="off" className="text-sm">Slot reserved for {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>}
    {current && <Button variant="secondary" disabled={busy} onClick={() => {
      if (active.current) return;
      active.current = true;
      void check(current.id);
    }}>Check payment status</Button>}
    {current && <p className="break-all text-xs">Booking reference {current.id}</p>}
    <TaskActions backHref={editable && seconds > 0 && !busy ? `${appRoutes.bookingAddress}?step=tutor` : undefined}>
      {enabled && canPay && seconds > 0
        ? <Action icon="arrow" disabled={!ready} isLoading={busy} loadingText="Opening checkout…" onClick={() => void pay()}>Pay {inr(offer.amount)}</Action>
        : !seconds && canPay
          ? <NavigationLink className={primaryLink} href={`${appRoutes.bookingAddress}?step=time`}>Choose another time</NavigationLink>
          : <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get checkout help</NavigationLink>}
    </TaskActions>
  </>;
}
