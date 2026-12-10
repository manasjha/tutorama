"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ComponentProps } from "react";

import { recordLearningEvent } from "./record-event";
import type { LearningEvent } from "./analytics";

export function LearningView({ event, value }: { event: LearningEvent; value?: string | number }) {
  const path = usePathname();
  const sent = useRef("");
  useEffect(() => {
    const key = `${path}:${event}:${value ?? ""}`;
    if (sent.current !== key) {
      sent.current = key;
      void recordLearningEvent(event, path, value);
    }
  }, [event, path, value]);
  return null;
}

export function LearningLink({ event, value, ...props }: ComponentProps<typeof Link> & {
  event: LearningEvent;
  value?: string;
}) {
  const pathname = usePathname();
  const path = pathname.startsWith("/classes/") && pathname !== "/classes/schedule" ? "/classes"
    : pathname.startsWith("/tuitions/") ? "/tuitions" : pathname;
  return <Link {...props} onClick={() => {
    void recordLearningEvent(event, path, value);
    if (event === "dashboard_navigation_clicked" && value === "/classes/schedule") {
      void recordLearningEvent("first_class_booking_started", path);
    }
  }} />;
}

export function FocusOffer() {
  useEffect(() => {
    if (window.location.hash === "#first-class-offer") {
      document.getElementById("first-class-offer")?.focus();
    }
  }, []);
  return null;
}

export function RetryPricing() {
  const router = useRouter();
  return <button className="min-h-11 justify-self-start text-sm font-semibold text-trust-blue underline"
    type="button" onClick={() => router.refresh()}>Check pricing again</button>;
}
