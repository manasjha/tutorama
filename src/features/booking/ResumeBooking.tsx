"use client";

import { useEffect } from "react";
import { appRoutes } from "@/lib/constants/routes";
import { readIntent } from "./landing-intent";

export function ResumeBooking({ address = false }) {
  useEffect(() => {
    const intent = readIntent();
    if (!intent) return;
    // Resolve saved learning requirements before continuing to the address.
    window.location.replace(appRoutes.scheduleClass + (address ? "?edit=review" : ""));
  }, [address]);
  return null;
}
