import { boards, grades, includesOption } from "@/features/learning/options";
import { analyticsEvents as events, type AnalyticsEventName } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import { supportedSubjects } from "@/lib/constants/subjects";
import { objectives } from "./model";

const key = "tutorama.booking-entry.v1";
const options = { grade: grades, board: boards, subject: supportedSubjects, goal: Object.keys(objectives) };
export type Selection = Record<keyof typeof options, string>;

export function report(eventName: AnalyticsEventName, properties: Record<string, string | number | boolean> = {}) {
  void trackEvent({ eventName, pagePath: location.pathname, properties });
}

export function validateIntent(raw: unknown, now = Date.now()): Selection | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  if (typeof data.time !== "number" || !Number.isFinite(data.time) || data.time > now || now - data.time >= 1800000)
    return null;
  for (const [field, values] of Object.entries(options)) {
    if (data[field] !== "" && !includesOption(values, data[field])) return null;
  }
  const { grade, board, subject, goal } = data as Selection;
  return { grade, board, subject, goal };
}

export function saveIntent(selection: Selection) {
  const data = { ...selection, time: Date.now() };
  if (!validateIntent(data)) return false;
  try {
    sessionStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearIntent() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be disabled. */
  }
}

export function readIntent() {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const intent = validateIntent(JSON.parse(raw));
    if (intent) return intent;
  } catch {
    /* Invalid JSON or unavailable storage. */
  }
  clearIntent();
  report(events.landingBookingIntentFailed, { reason: "invalid_or_expired" });
  return null;
}

export function bookingSubject(value: string, available: string[]) {
  const name = value === "Maths" ? "Mathematics" : value === "SST" ? "Social Science" : value;
  return [name, value].find((item) => available.includes(item)) ?? "";
}

export function finishIntent(intent: Selection, reason = "") {
  clearIntent();
  report(reason ? events.landingBookingIntentFailed : events.landingBookingIntentApplied, {
    reason: reason || "prefilled",
    has_subject: !!intent.subject,
    has_goal: !!intent.goal,
    has_grade: !!intent.grade,
    has_board: !!intent.board,
  });
}
