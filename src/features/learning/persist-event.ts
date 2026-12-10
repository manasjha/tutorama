import { after } from "next/server";

import { persistAuthenticatedEvent } from "@/lib/analytics/track";
import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import type { LearningEvent } from "./analytics";

export async function persistLearningEvent(
  supabase: Awaited<ReturnType<typeof createClient>>, accountId: string,
  event: LearningEvent, path: string, properties: Record<string, Json> = {},
) {
  await persistAuthenticatedEvent(supabase, {
    userId: accountId, eventName: event, pagePath: path, properties,
  });
}

export function recordLearningEventAfterResponse(...args: Parameters<typeof persistLearningEvent>) {
  after(() => persistLearningEvent(...args));
}
