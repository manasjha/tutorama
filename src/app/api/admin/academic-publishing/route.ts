import { createHmac, timingSafeEqual } from "node:crypto";

import { isAdminUser } from "@/features/admin/admin-service";
import { compareNotes, inspectCandidate } from "@/features/academic-publishing/candidate.mjs";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service-role";

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const uuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const respond = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});

const MAX_FILE_BYTES = 4_000_000;
const MAX_REQUEST_BYTES = 4_500_000;

async function readPayload(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Invalid request.");
  const decoder = new TextDecoder();
  let bytes = 0;
  let source = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new RangeError("Upload exceeds the publishing request limit.");
    }
    source += decoder.decode(value, { stream: true });
  }
  return JSON.parse(source + decoder.decode()) as Record<string, unknown>;
}

function signPreview(key: string, actor: string, topic: string, revision: string | null, hash: string) {
  return createHmac("sha256", key).update(JSON.stringify(["academic-preview/v1", actor, topic, revision, hash])).digest();
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return respond({ error: "Publishing is unavailable." }, 503);
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return respond({ error: "Invalid request." }, 400);
  }

  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user || !await isAdminUser(user.id)) return respond({ error: "Admin access required." }, 403);
  const db = createServiceClient();
  const previewKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!db || !previewKey) return respond({ error: "Publishing is unavailable." }, 503);

  let body;
  try {
    body = await readPayload(request);
  } catch (error) {
    if (error instanceof RangeError) return respond({ error: error.message }, 413);
    return respond({ error: "Invalid request body." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return respond({ error: "Invalid request body." }, 400);

  if (body.operation === "history") {
    let topicId = body.topicId;
    if (!uuid(topicId)) {
      if (typeof body.board !== "string" || typeof body.externalTopicId !== "string") {
        return respond({ error: "Choose a chapter." }, 400);
      }
      const result = await session.from("active_curriculum_topics").select("id")
        .eq("board", body.board).eq("external_topic_id", body.externalTopicId).maybeSingle();
      if (result.error) return respond({ error: "Could not resolve the current curriculum chapter." }, 503);
      if (!result.data) return respond({ error: "Chapter is missing from the current curriculum." }, 404);
      topicId = result.data.id;
    }
    if (!uuid(topicId)) return respond({ error: "Invalid curriculum chapter." }, 400);
    const [releases, events, active] = await Promise.all([
      db.from("academic_releases").select("id,version,published_by,created_at").eq("topic_id", topicId).order("version", { ascending: false }),
      db.from("academic_publication_events").select("action,release_id,actor_id,created_at").eq("topic_id", topicId).order("created_at", { ascending: false }),
      db.from("academic_active_releases").select("release_id,revision").eq("topic_id", topicId).maybeSingle(),
    ]);
    if (releases.error || events.error || active.error) return respond({ error: "Could not load release history." }, 503);
    return respond({ topicId, releases: releases.data, events: events.data, active: active.data });
  }

  if (body.operation === "reactivate") {
    if (!uuid(body.topicId) || !uuid(body.releaseId) || !uuid(body.requestId) ||
      !(body.revision === null || uuid(body.revision))) return respond({ error: "Invalid reactivation request." }, 400);
    const { data, error } = await db.rpc("academic_change_release", {
      p_topic: body.topicId, p_actor: user.id, p_request: body.requestId, p_revision: body.revision,
      p_repository: null, p_hash: null, p_target: body.releaseId,
    });
    if (error) return databaseError(error);
    return respond(data);
  }

  if (body.operation !== "preview" && body.operation !== "publish") return respond({ error: "Unknown operation." }, 400);
  if (typeof body.json !== "string" || typeof body.markdown !== "string") return respond({ error: "Upload both repository files." }, 400);
  if (Buffer.byteLength(body.json) + Buffer.byteLength(body.markdown) > MAX_FILE_BYTES) {
    return respond({ error: "The two files must total 4 MB or less for publication." }, 413);
  }

  const candidate = inspectCandidate(body.json, body.markdown);
  if (!candidate.data || !candidate.hash || !candidate.notes) return respond({ issues: candidate.issues }, 422);
  const { chapter } = candidate.data;
  const { data: topic, error: topicError } = await session.from("active_curriculum_topics")
    .select("id,topic_name,grade,subject,academic_year")
    .eq("board", chapter.board).eq("external_topic_id", chapter.topic_id).maybeSingle();
  if (topicError) return respond({ error: "Could not resolve the current curriculum chapter." }, 503);
  if (!topic) return respond({ issues: ["Topic ID does not match a chapter in the current curriculum."] }, 422);
  const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[–—]/g, "-");
  if ([[topic.topic_name, chapter.title], [topic.grade, chapter.class], [topic.subject, chapter.subject],
    [topic.academic_year, chapter.academic_year]].some(([actual, submitted]) => normalize(actual) !== normalize(submitted))) {
    return respond({ issues: ["Chapter title, grade, subject or academic year differs from the current curriculum."] }, 422);
  }

  if (body.operation === "publish") {
    if (body.hash !== candidate.hash || body.topicId !== topic.id || !uuid(body.requestId) ||
      !(body.revision === null || uuid(body.revision))) return respond({ error: "Files or chapter changed. Refresh the preview." }, 409);
    const receipt = typeof body.receipt === "string" && /^[\da-f]{64}$/.test(body.receipt) ? Buffer.from(body.receipt, "hex") : null;
    const expected = signPreview(previewKey, user.id, topic.id, body.revision, candidate.hash);
    if (!receipt || !timingSafeEqual(receipt, expected)) return respond({ error: "A verified preview is required." }, 409);
    const { data, error } = await db.rpc("academic_change_release", {
      p_topic: topic.id, p_actor: user.id, p_request: body.requestId, p_revision: body.revision,
      p_repository: candidate.data, p_hash: candidate.hash, p_target: null,
    });
    if (error) return databaseError(error);
    return respond(data);
  }

  const { data: active, error: activeError } = await db.from("academic_active_releases")
    .select("release_id,revision").eq("topic_id", topic.id).maybeSingle();
  if (activeError) return respond({ error: "Could not load the active release." }, 503);
  const previous = active
    ? await db.from("academic_release_notes").select("note_id,title,body,concept_id,display_order").eq("release_id", active.release_id)
    : null;
  if (previous?.error) return respond({ error: "Could not load the active notes." }, 503);
  const revision = active?.revision ?? null;
  const oldNotes = (previous?.data ?? []).map(({ note_id, ...note }) => ({ ...note, id: note_id }));
  return respond({
    topicId: topic.id, chapter: topic.topic_name, hash: candidate.hash, revision,
    receipt: signPreview(previewKey, user.id, topic.id, revision, candidate.hash).toString("hex"),
    firstRelease: !active, notes: candidate.notes, changes: compareNotes(oldNotes, candidate.notes),
  });
}

function databaseError(error: { code: string; message: string }) {
  if (error.code === "PT409") return respond({ error: error.message }, 409);
  if (error.code === "PT404") return respond({ error: error.message }, 404);
  if (error.code === "42501") return respond({ error: "Publisher access required." }, 403);
  return respond({ error: "Could not save the release. The active release was unchanged." }, 503);
}
