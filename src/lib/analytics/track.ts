import type { createClient } from "@/lib/supabase/server";
import type { AnalyticsEventName } from "@/lib/analytics/events";
import type { Json } from "@/types/database";

type TrackEventInput = {
  eventName: AnalyticsEventName;
  properties?: Record<string, Json>;
  pagePath?: string;
  userId?: string;
  anonymousId?: string;
};

export async function trackEvent(input: TrackEventInput) {
  if (process.env.NODE_ENV === "development") {
    console.info("[analytics]", {
      eventName: input.eventName,
      properties: input.properties ?? {},
      pagePath: input.pagePath,
      hasUserId: Boolean(input.userId),
      hasAnonymousId: Boolean(input.anonymousId),
    });
  }

  // Public events remain local. Authenticated flows can persist events below.
  return { ok: true };
}


export async function persistAuthenticatedEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: TrackEventInput & { userId: string },
) {
  try {
    await supabase.from("events").insert({
      user_id: input.userId,
      event_name: input.eventName,
      properties: input.properties ?? {},
      page_path: input.pagePath,
    });
  } catch {
    // Analytics are best effort.
  }
}
