import { TrackedLink } from "@/components/analytics/TrackedLink";
import { Icon } from "@/components/design-v2/primitives";
import { analyticsEvents } from "@/lib/analytics/events";
import { publicRoutes } from "@/lib/constants/routes";

type Placement = "hero" | "navbar" | "pricing" | "parent_expectations";

export function BookingEntry({ placement, compact = false }: { placement: Placement; compact?: boolean }) {
  const section = placement === "pricing" || placement === "parent_expectations";
  return <TrackedLink className={compact ? "ed-button ed-compact" : "ed-button"} href={publicRoutes.login}
    eventName={section ? analyticsEvents.landingSectionCtaClicked : analyticsEvents.landingPrimaryCtaClicked}
    properties={{ cta_location: placement, cta_text: "Sign Up & Book Tuitions", ...(section ? { section_name: placement } : {}) }}>
    Book a class <Icon name="arrow" />
  </TrackedLink>;
}

export function LoginEntry({ placement }: { placement: "hero" | "navbar" | "footer" }) {
  return <TrackedLink href={publicRoutes.login} className="ed-text-link"
    eventName={placement === "footer" ? analyticsEvents.landingFooterCtaClicked : analyticsEvents.landingLoginClicked}
    properties={{ cta_location: placement, cta_text: "Log In" }}>Log in</TrackedLink>;
}
