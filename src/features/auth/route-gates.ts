import { redirect } from "next/navigation";
import { cache } from "react";

import { loadLearningProfile } from "@/features/learning/service";
import { appRoutes, publicRoutes } from "@/lib/constants/routes";
import { withAuthTimeout } from "@/lib/supabase/request";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

import { getParentProfile } from "./profile-service";

export const getVerifiedParentSession = cache(async () => {
  if (!isSupabaseConfigured()) redirect(`${publicRoutes.login}?error=supabase_not_configured`);

  const supabase = await createClient();
  const { data: { user }, error } = await withAuthTimeout(supabase.auth.getUser());
  if (!user && error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) {
    throw new Error("Could not verify the session");
  }
  if (!user) redirect(publicRoutes.login);

  return { supabase, user };
});

export const getAuthenticatedParentSession = cache(async () => {
  const session = await getVerifiedParentSession();
  const profile = await getParentProfile(session.supabase, session.user.id);
  return { ...session, profile };
});

export const getLearningSession = cache(async () => {
  const { supabase, user } = await getVerifiedParentSession();
  const [session, learning] = await Promise.all([
    getAuthenticatedParentSession(),
    loadLearningProfile(supabase, user.id),
  ]);
  return { ...session, ...learning, complete: learning.complete && session.profile?.onboarding_status === "completed" };
});

export async function requireCompletedOnboarding() {
  const session = await getLearningSession();
  if (!session.complete) redirect(appRoutes.onboarding);
  return session;
}

export async function redirectCompletedOnboarding() {
  if ((await getLearningSession()).complete) redirect(appRoutes.dashboard);
}
