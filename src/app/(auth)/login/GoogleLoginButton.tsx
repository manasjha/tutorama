"use client";

import { useEffect, useState } from "react";

import { Action, Notice } from "@/components/design-v2/primitives";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import {
  createClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

import { withAuthTimeout } from "@/lib/supabase/request";

type GoogleLoginButtonProps = {
  disabled?: boolean;
};

const googleErrorMessage = "We couldn't connect to Google. Please try again.";

function getCallbackUrl() {
  const fallbackSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = window.location.origin || fallbackSiteUrl || "http://localhost:3000";

  return `${origin.replace(/\/$/, "")}/auth/callback`;
}

export function GoogleLoginButton({ disabled = false }: GoogleLoginButtonProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isConnecting) return;
    function reset() {
      setIsConnecting(false);
    }
    window.addEventListener("pageshow", reset);
    const timer = window.setTimeout(reset, 10_000);
    return () => {
      window.removeEventListener("pageshow", reset);
      window.clearTimeout(timer);
    };
  }, [isConnecting]);

  async function handleGoogleLogin() {
    if (disabled || isConnecting) {
      return;
    }

    setErrorMessage(null);
    setIsConnecting(true);

    try {
      await trackEvent({
        eventName: analyticsEvents.googleLoginClicked,
        pagePath: "/login",
        properties: { auth_method: "google" },
      });

      if (!isSupabaseConfigured()) {
        throw new Error("Supabase is not configured.");
      }

      const supabase = createClient();
      const { data, error } = await withAuthTimeout(supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getCallbackUrl(),
          skipBrowserRedirect: true,
        },
      }));

      if (error || !data.url) {
        throw new Error(googleErrorMessage);
      }
      window.location.assign(data.url);
    } catch {
      setIsConnecting(false);
      setErrorMessage(googleErrorMessage);

      await trackEvent({
        eventName: analyticsEvents.authErrorShown,
        pagePath: "/login",
        properties: {
          error_type: "google_oauth_start_failed",
        },
      });
    }
  }

  return (
    <div className="grid gap-3">
      <Action icon="arrow"
        className="w-full"
        disabled={disabled}
        isLoading={isConnecting}
        loadingText="Connecting to Google…"
        onClick={handleGoogleLogin}
        type="button"
      >
        Continue with Google
      </Action>
      <p className="sr-only" role="status">{isConnecting ? "Connecting to Google…" : ""}</p>
      {errorMessage ? (
        <Notice tone="danger" title="Google sign-in couldn’t start">{errorMessage}</Notice>
      ) : null}
    </div>
  );
}
