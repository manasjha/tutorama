"use server";

import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { recordLearningEventAfterResponse } from "@/features/learning/persist-event";
import { appRoutes } from "@/lib/constants/routes";

import { categories, channels, normalisePhone, validPhone } from "./options";

export async function submitSupport(id: string, form: FormData) {
  const fallback = "We could not submit your request. Your message has been retained. Please try again.";
  try {
    const { supabase, user, profile } = await getAuthenticatedParentSession();
    const category = form.get("category");
    const channel = form.get("channel");
    const messageInput = form.get("message");
    const phoneInput = form.get("phone");
    const message = typeof messageInput === "string" ? messageInput.trim() : "";
    const phone = typeof phoneInput === "string" ? normalisePhone(phoneInput) : "";
    const verifiedEmail = user.email && user.email_confirmed_at;
    let validation = "";

    if (typeof category !== "string" || !Object.hasOwn(categories, category)) validation = "Select a contact category.";
    else if ([...message].length < 10 || [...message].length > 2000) validation = "Enter a message between 10 and 2,000 characters.";
    else if (typeof channel !== "string" || !Object.hasOwn(channels, channel)) validation = "Select a preferred response channel.";
    else if (channel === "email" && !verifiedEmail) validation = "Use Call or WhatsApp until your account email is verified.";
    else if (channel !== "email" && !validPhone(phone || normalisePhone(profile?.phone ?? ""))) {
      validation = "Enter a callback number with 10 to 15 digits, including the country code when needed.";
    }
    if (validation || typeof category !== "string" || typeof channel !== "string") {
      recordLearningEventAfterResponse(supabase, user.id, "support_request_failed", appRoutes.help, { error_code: "invalid_input" });
      return validation || fallback;
    }
    if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return fallback;
    const { data: created, error } = await supabase.rpc("submit_support_request", {
      request_id: id, request_category: category, request_message: message,
      response_channel: channel, callback_phone: channel === "email" ? null : phone || null,
    });
    if (error) {
      recordLearningEventAfterResponse(supabase, user.id, "support_request_failed", appRoutes.help, { error_code: "save_failed" });
      return fallback;
    }
    if (created) recordLearningEventAfterResponse(supabase, user.id, "support_request_submitted", appRoutes.help);
    return null;
  } catch {
    return fallback;
  }
}
