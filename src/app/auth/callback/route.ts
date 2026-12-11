import { NextResponse, type NextRequest } from "next/server";

import { syncGoogleParentProfile } from "@/features/auth/profile-service";
import {
  getAnalyticsOnboardingStatus,
  getPostLoginDestination,
} from "@/features/auth/routing";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import { publicRoutes } from "@/lib/constants/routes";
import { requestUrlForPath } from "@/lib/utils/request-url";
import { withAuthTimeout } from "@/lib/supabase/request";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

function redirectFromCallback(path: string, request: NextRequest) {
  return NextResponse.redirect(requestUrlForPath(path, request.url), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  if (!isSupabaseConfigured()) {
    return redirectFromCallback(`${publicRoutes.login}?error=supabase_not_configured`, request);
  }

  if (!code) {
    await trackEvent({
      eventName: analyticsEvents.authErrorShown,
      pagePath: "/auth/callback",
      properties: { error_type: "missing_google_code" },
    });

    return redirectFromCallback(`${publicRoutes.login}?error=google_callback_failed`, request);
  }

  const supabase = await createClient();
  const user = await withAuthTimeout(supabase.auth.exchangeCodeForSession(code))
    .then(({ data, error }) => error ? null : data.user)
    .catch(() => null);

  if (!user) {
    console.warn("[auth] Google code exchange failed");
    await trackEvent({
      eventName: analyticsEvents.authErrorShown,
      pagePath: "/auth/callback",
      properties: { error_type: "google_code_exchange_failed" },
    });
    return redirectFromCallback(`${publicRoutes.login}?error=google_callback_failed`, request);
  }

  try {
    const profile = await syncGoogleParentProfile(supabase, user);
    const destination = getPostLoginDestination(profile.onboarding_status);
    const onboardingStatus = getAnalyticsOnboardingStatus(
      profile.onboarding_status,
    );

    await trackEvent({
      eventName: analyticsEvents.googleLoginCompleted,
      pagePath: "/auth/callback",
      properties: { auth_method: "google" },
      userId: user.id,
    });

    await trackEvent({
      eventName: analyticsEvents.postLoginRouted,
      pagePath: "/auth/callback",
      properties: {
        auth_method: "google",
        destination,
        onboarding_status: onboardingStatus,
      },
      userId: user.id,
    });

    return redirectFromCallback(destination, request);
  } catch {
    console.warn("[auth] profile synchronization failed");

    await trackEvent({
      eventName: analyticsEvents.authErrorShown,
      pagePath: "/auth/callback",
      properties: { error_type: "profile_setup_failed" },
      userId: user.id,
    });

    return redirectFromCallback(`${publicRoutes.login}?error=profile_setup_failed`, request);
  }
}
