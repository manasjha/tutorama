"use client";

import { NavigationLink } from "@/components/layout/NavigationProgress";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ComponentProps } from "react";

import { Button } from "@/components/ui/Button";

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

export function LearningLink({ event, value, ...props }: ComponentProps<typeof NavigationLink> & {
  event: LearningEvent;
  value?: string;
}) {
  const pathname = usePathname();
  const path = pathname.startsWith("/classes/") && pathname !== "/classes/schedule" ? "/classes"
    : pathname.startsWith("/tuitions/") ? "/tuitions" : pathname;
  return <NavigationLink {...props} onClick={() => {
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
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button variant="ghost" className="justify-self-start" isLoading={pending} loadingText="Checking pricing…"
        type="button" onClick={() => startTransition(() => router.refresh())}>Check pricing again</Button>
      <span className="sr-only" role="status">{pending ? "Checking pricing…" : ""}</span>
    </>
  );
}
