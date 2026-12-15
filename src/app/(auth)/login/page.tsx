import { redirect } from "next/navigation";
import { Document, Notice } from "@/components/design-v2/primitives";
import { EditorialFrame } from "@/components/landing/editorial-frame";
import { EditorialHeader } from "@/components/landing/editorial-header";
import { ContactLinks } from "@/components/landing/editorial-sections";
import { getParentProfile, syncGoogleParentProfile } from "@/features/auth/profile-service";
import {
  getAnalyticsOnboardingStatus,
  getPostLoginDestination,
} from "@/features/auth/routing";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import { sessionErrorCode, withAuthTimeout } from "@/lib/supabase/request";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

import { GoogleLoginButton } from "./GoogleLoginButton";

type LoginPageProps = {
  searchParams: Promise<{
    error?: string;
    message?: string;
    next?: string;
    mode?: string;
  }>;
};

const errorCopy: Record<string, string> = {
  auth_unavailable: "We couldn’t complete your sign-in. Please try again.",
  session_expired: "Please sign in again to continue.",
  callback_failed:
    "We couldn’t complete your sign-in. Please try again.",
  email_not_confirmed:
    "Google sign-in could not verify your account. Try again with Google.",
  invalid_credentials: "We couldn’t sign you in. Please continue with Google.",
  login_failed: "We couldn’t sign you in. Please try again with Google.",
  google_callback_failed:
    "We couldn’t complete your sign-in. Please try again.",
  oauth_failed: "We couldn't connect to Google. Please try again.",
  profile_setup_failed:
    "You're signed in, but we couldn't finish setting up your Tutorama account. Please try again.",
  signup_failed:
    "We couldn’t create your account. Please try again with Google.",
  supabase_not_configured:
    "Google sign-in is not available in this environment yet.",
};

const messageCopy: Record<string, string> = {
  check_email:
    "Check your email to confirm your account, then return here to log in with the same email and password.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  await trackEvent({
    eventName: analyticsEvents.loginPageViewed,
    pagePath: "/login",
  });

  const params = await searchParams;
  let errorCode = typeof params.error === "string" ? params.error : undefined;

  if (!errorCode && isSupabaseConfigured()) {
    const supabase = await createClient();
    const { user, error } = await withAuthTimeout(supabase.auth.getUser())
      .then(({ data, error }) => ({ user: data.user, error }))
      .catch((error: unknown) => ({ user: null, error }));

    if (error && sessionErrorCode(error) === "auth_unavailable") {
      errorCode = "auth_unavailable";
    }

    if (user) {
      const profile = await getParentProfile(supabase, user.id)
        .then((profile) => profile ?? syncGoogleParentProfile(supabase, user))
        .catch(() => null);

      if (profile) {
        const destination = getPostLoginDestination(profile.onboarding_status);
        await trackEvent({
          eventName: analyticsEvents.postLoginRouted,
          pagePath: "/login",
          userId: user.id,
          properties: {
            auth_method: "existing_session",
            destination,
            onboarding_status: getAnalyticsOnboardingStatus(profile.onboarding_status),
          },
        });
        redirect(destination);
      }
      console.warn("[auth] profile lookup or repair failed");
      errorCode = "profile_setup_failed";
    }
  }

  const errorType = errorCode && Object.hasOwn(errorCopy, errorCode) ? errorCode : "unknown";

  if (errorCode) {
    await trackEvent({
      eventName: analyticsEvents.authErrorShown,
      pagePath: "/login",
      properties: { error_type: errorType },
    });
  }

  return <EditorialFrame>
    <EditorialHeader />
    <main id="main" tabIndex={-1} className="ed-auth">
      <div className="ed-wrap ed-auth-grid">
        <div className="ed-auth-intro">
          <p className="ed-index">PARENT ACCOUNT</p>
          <h1>Enter Tutorama.</h1>
          <p>Continue with Google to book or manage your child’s home classes. If this is your first visit, we’ll create your parent account.</p>
        </div>
        <div className="ed-auth-stack">
          {errorCode && <Notice tone="danger" title="Sign-in needs attention">{errorCopy[errorType] ?? "Please try again."}</Notice>}
          {params.message && <Notice tone="success" title="Next step">{messageCopy[params.message] ?? "You can continue when ready."}</Notice>}
          {!isSupabaseConfigured() && errorCode !== "supabase_not_configured" && <Notice tone="warning" title="Google sign-in unavailable">
            Google sign-in is not available in this environment yet.
          </Notice>}
          <Document title="Sign in or create an account" label="TUTORAMA / SIGN-IN" className="ed-auth-paper">
            <GoogleLoginButton disabled={!isSupabaseConfigured()} />
            <p className="ed-small ed-google-privacy">We use your basic Google profile to create and secure your Tutorama account.</p>
            <noscript><p className="ed-small">Enable JavaScript to continue with Google.</p></noscript>
          </Document>
          <div className="ed-auth-support"><p>Need help signing in?</p><ContactLinks emailOnly /></div>
        </div>
      </div>
    </main>
  </EditorialFrame>;
}
