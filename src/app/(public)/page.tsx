import { EditorialFrame } from "@/components/landing/editorial-frame";
import { EditorialHeader } from "@/components/landing/editorial-header";
import { EditorialClosing, EditorialPricing, LearningSections } from "@/components/landing/editorial-sections";
import { LandingFaqSection } from "@/components/landing/LandingFaqSection";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { publicPrice } from "@/components/landing/public-content";
import { createServiceClient } from "@/lib/supabase/service-role";
import { getClassPricing } from "@/features/learning/service";
import { BookingProvider, LandingHero } from "@/components/landing/LandingHero";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";

export default async function Home() {
  await trackEvent({
    eventName: analyticsEvents.landingPageViewed,
    pagePath: "/",
  });

  const preview = process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development";
  const operational = process.env.LANDING_REPORTS_READY === "true";
  const reports = preview || operational;
  const commitment = preview || process.env.LANDING_NO_COMMITMENT_CONFIRMED === "true";
  const client = isSupabaseConfigured() ? await createClient() : null;
  const user = client ? (await client.auth.getUser()).data.user : null;
  // Anonymous clients cannot read pricing_config. Only display fields leave the server.
  const pricingClient = user ? client : createServiceClient();
  const [pricing, profile] = await Promise.all([
    pricingClient ? getClassPricing(pricingClient).catch(() => null) : null,
    user && client
      ? client.from("student_profiles").select("first_class_offer_status").eq("parent_id", user.id).maybeSingle()
      : null,
  ]);
  const offer = !profile?.error && profile?.data?.first_class_offer_status !== "used";
  const price = pricing
    ? { introductory: pricing.first, regular: pricing.regular, minutes: pricing.duration }
    : publicPrice;
  return (
    <EditorialFrame>
      <EditorialHeader landing />
      <main id="main" tabIndex={-1}>
        <BookingProvider>
          <LandingHero price={price} reports={reports} offer={offer} commitment={commitment} />
          <LearningSections price={price} reports={reports} operational={operational} />
        </BookingProvider>
        <EditorialPricing price={price} commitment={commitment} />
        <LandingFaqSection price={price} />
      </main>
      <EditorialClosing price={price} />
    </EditorialFrame>
  );
}
