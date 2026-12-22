"use client";

import { clearIntent } from "@/features/booking/landing-intent";
import { TrackedLink } from "@/components/analytics/TrackedLink";
import { Icon } from "@/components/design-v2/primitives";
import { analyticsEvents } from "@/lib/analytics/events";
import { publicRoutes } from "@/lib/constants/routes";

type Placement = "hero" | "navbar" | "pricing" | "closing";

export function BookingEntry({ placement, compact = false }: { placement: Placement; compact?: boolean }) {
  const section = placement === "pricing" || placement === "closing";
  return (
    <TrackedLink
      className={compact ? "ed-button ed-compact" : "ed-button"}
      href="#booking"
      eventName={section ? analyticsEvents.landingSectionCtaClicked : analyticsEvents.landingPrimaryCtaClicked}
      properties={{
        cta_location: placement,
        cta_text: "Book a class",
        ...(section ? { section_name: placement } : {}),
      }}
    >
      Book a class <Icon name="arrow" />
    </TrackedLink>
  );
}

export function LoginEntry({ placement }: { placement: "hero" | "navbar" | "footer" }) {
  return (
    <TrackedLink
      href={publicRoutes.login}
      onClick={clearIntent}
      className="ed-text-link"
      eventName={
        placement === "footer" ? analyticsEvents.landingFooterCtaClicked : analyticsEvents.landingLoginClicked
      }
      properties={{ cta_location: placement, cta_text: "Log in" }}
    >
      Log in
    </TrackedLink>
  );
}
