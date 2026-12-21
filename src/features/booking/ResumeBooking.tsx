"use client";

import { useEffect } from "react";
import { appRoutes } from "@/lib/constants/routes";
import { finishIntent, readIntent } from "./landing-intent";

export function ResumeBooking({ address = false }) {
  useEffect(() => {
    const intent = readIntent();
    if (!intent) return;
    if (address) finishIntent(intent, "existing_draft");
    else window.location.replace(appRoutes.scheduleClass);
  }, [address]);
  return null;
}
