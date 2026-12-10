import type { LearningEvent } from "./analytics";

export function recordLearningEvent(event: LearningEvent, path: string, value?: string | number) {
  return fetch("/api/learning-events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, path, value }),
    keepalive: true,
  }).catch(() => undefined);
}
