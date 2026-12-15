import { EditorialFrame } from "@/components/landing/editorial-frame";
import { EditorialHeader } from "@/components/landing/editorial-header";
import { EditorialClosing, EditorialPricing, LearningSections, TrustStrip } from "@/components/landing/editorial-sections";
import { LandingFaqSection } from "@/components/landing/LandingFaqSection";
import { LandingHero } from "@/components/landing/LandingHero";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";

export default async function Home() {
  await trackEvent({
    eventName: analyticsEvents.landingPageViewed,
    pagePath: "/",
  });

  return <EditorialFrame>
    <EditorialHeader landing />
    <main id="main" tabIndex={-1}>
      <LandingHero />
      <TrustStrip />
      <LearningSections />
      <EditorialPricing />
      <LandingFaqSection />
    </main>
    <EditorialClosing />
  </EditorialFrame>;
}
