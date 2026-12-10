import { redirect } from "next/navigation";
import { cache } from "react";

import { loadLearningProfile } from "@/features/learning/service";
import { appRoutes, publicRoutes } from "@/lib/constants/routes";
import { withAuthTimeout } from "@/lib/supabase/request";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

import { getParentProfile } from "./profile-service";

export const getAuthenticatedParentSession = cache(async () => {
  if (!isSupabaseConfigured()) redirect(`${publicRoutes.login}?error=supabase_not_configured`);

  const supabase = await createClient();
  const { data: { user }, error } = await withAuthTimeout(supabase.auth.getUser());
  if (!user && error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) {
    throw new Error("Could not verify the session");
  }
  if (!user) redirect(publicRoutes.login);

  const profile = await getParentProfile(supabase, user.id);
  return { profile, supabase, user };
});

export const getLearningSession = cache(async () => {
  const session = await getAuthenticatedParentSession();
  return {
    ...session,
    ...await loadLearningProfile(session.supabase, session.user.id, session.profile?.onboarding_status),
  };
});

export async function requireCompletedOnboarding() {
  const session = await getLearningSession();
  if (!session.complete) redirect(appRoutes.onboarding);
  return session;
}

export async function redirectCompletedOnboarding() {
  if ((await getLearningSession()).complete) redirect(appRoutes.dashboard);
}
