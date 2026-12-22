import { EditorialFrame } from "@/components/landing/editorial-frame";
import { EditorialHeader } from "@/components/landing/editorial-header";
import { EditorialClosing, EditorialPricing, LearningSections } from "@/components/landing/editorial-sections";
import { LandingFaqSection } from "@/components/landing/LandingFaqSection";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { publicPrice } from "@/components/landing/public-content";
import { createServiceClient } from "@/lib/supabase/service-role";
import { apartments } from "@/lib/constants/serviceArea";
import { checkoutDb } from "@/features/checkout/service";
import { getClassPricing } from "@/features/learning/service";
import { LandingHero } from "@/components/landing/LandingHero";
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
  const pricing = pricingClient ? await getClassPricing(pricingClient).catch(() => null) : null;
  const aligned = pricing?.first === publicPrice.introductory && pricing.regular === publicPrice.regular && pricing.duration === publicPrice.minutes;
  const policy = preview ? (!pricing || aligned) : commitment && process.env.LANDING_OFFER_CONFIRMED === "true" && aligned;
  let active = preview ? apartments.map(a => a.id) : [];
  let offer: boolean | null = policy && !user ? true : null;
  if (createServiceClient()) {
    const db = checkoutDb();
    if (!preview) {
      const { data } = await db.from("launch_apartments").select("id").eq("active", true);
      active = data?.map(row => row.id) ?? [];
    }
    if (user && policy) {
      const { data, error } = await db.rpc("parent_intro_available", { owner_key: user.id });
      if (!error && typeof data === "boolean") offer = data;
    }
  }
  const price = {
    introductory: policy ? pricing?.first ?? publicPrice.introductory : "",
    regular: pricing?.regular ?? publicPrice.regular,
    minutes: pricing?.duration ?? publicPrice.minutes,
  };
  return (
    <EditorialFrame>
      <EditorialHeader landing />
      <main id="main" tabIndex={-1}>
        <LandingHero active={active} price={price} reports={reports} offer={offer} commitment={commitment} />
        <LearningSections price={price} reports={reports} operational={operational} />
        <EditorialPricing price={price} commitment={commitment} />
        <LandingFaqSection price={price} />
      </main>
      <EditorialClosing price={price} />
    </EditorialFrame>
  );
}
