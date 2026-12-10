"use server";

import { getVerifiedParentSession, requireCompletedOnboarding } from "@/features/auth/route-gates";
import { recordLearningEventAfterResponse } from "@/features/learning/persist-event";
import { appRoutes } from "@/lib/constants/routes";
import { createServiceClient } from "@/lib/supabase/service-role";
import { bucket, categories, maxFileBytes, type Attachment } from "./model";

type Upload = { filename: string; mime: string; size: number; category: string; note: string; replaces: string | null };
const unavailable = "Learning materials are temporarily unavailable. You can try again later or continue without adding a file.";
const extensions: Record<string, RegExp> = {
  "application/pdf": /\.pdf$/i,
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
};

function attachmentSummary(file: Attachment) {
  const { id, filename, category, note, size_bytes } = file;
  return { id, filename, category, note, size_bytes };
}

function validContent(bytes: Buffer, type: string) {
  if (type === "application/pdf") {
    return /^%PDF-\d\.\d/.test(bytes.subarray(0, 8).toString("ascii"))
      && /%%EOF\s*$/.test(bytes.subarray(-1024).toString("latin1"));
  }
  if (type === "image/jpeg") {
    return bytes.length >= 8 && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      && bytes.subarray(-2).equals(Buffer.from([255, 217]));
  }
  return type === "image/png" && bytes.length >= 45
    && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && bytes.subarray(12, 16).toString("ascii") === "IHDR"
    && bytes.subarray(-12).equals(Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]));
}

export async function reserveMaterial(draftId: string, input: Upload) {
  const { user, supabase } = await requireCompletedOnboarding();
  if (!input || typeof input.filename !== "string" || input.filename.length > 255 ||
    /[/\\\x00-\x1f\x7f]/.test(input.filename) || !Object.hasOwn(extensions, input.mime) ||
    !extensions[input.mime].test(input.filename) || !Number.isInteger(input.size) ||
    input.size < 1 || input.size > maxFileBytes || !categories.includes(input.category) ||
    typeof input.note !== "string" || input.note.length > 500) {
    return { error: "Choose a PDF, JPG or PNG up to 10 MB and check the category and note." };
  }
  const service = createServiceClient();
  if (!service) return { error: unavailable };
  const keys = { account: user.id, draft_key: draftId };
  const { data, error } = await service.rpc("mutate_booking_attachment", {
    ...keys, operation: "reserve", payload: input,
  });
  if (error) return { error: error.message === "booking_file_limit" ? "You can add up to five files." : "Couldn’t start the upload. Try again." };
  const { data: token, error: signingError } = await service.storage.from(bucket).createSignedUploadUrl(data.object_path, { upsert: false });
  if (signingError) {
    await service.rpc("mutate_booking_attachment", { ...keys, operation: "cancel", payload: { id: data.id } });
    recordLearningEventAfterResponse(supabase, user.id, "booking_attachment_upload_failed", appRoutes.scheduleClass,
      { draft_id: draftId, error_type: "upload_authorisation" });
    return { error: "Couldn’t start the upload. Try again." };
  }
  recordLearningEventAfterResponse(supabase, user.id, "booking_attachment_upload_started", appRoutes.scheduleClass, { draft_id: draftId });
  return { id: data.id, path: data.object_path, token: token.token };
}

export async function finishMaterial(draftId: string, id: string) {
  const { user, supabase } = await requireCompletedOnboarding();
  const service = createServiceClient();
  if (!service) return { error: unavailable };
  const args = { account: user.id, draft_key: draftId, payload: { id } };
  const { data: pending } = await service.rpc("mutate_booking_attachment", { ...args, operation: "pending" });
  if (!pending) {
    const { data: ready } = await supabase.from("booking_attachments").select("id,filename,category,note,size_bytes")
      .eq("id", id).eq("draft_id", draftId).eq("account_id", user.id).maybeSingle();
    return ready ? { file: ready } : { error: "This upload expired. Select Upload to try again." };
  }
  const { data: blob } = await service.storage.from(bucket).download(pending.object_path);
  if (!blob || blob.size !== pending.size_bytes || blob.type !== pending.mime_type ||
    !validContent(Buffer.from(await blob.arrayBuffer()), pending.mime_type)) {
    await cancelMaterial(draftId, id);
    return { error: "The uploaded file could not be verified. Choose a valid PDF, JPG or PNG and try again." };
  }
  const { data, error } = await service.rpc("mutate_booking_attachment", { ...args, operation: "finish" });
  if (error) return { error: "Couldn’t confirm the upload. Try again." };
  recordLearningEventAfterResponse(supabase, user.id, "booking_attachment_uploaded", appRoutes.scheduleClass, { draft_id: draftId });
  return { file: attachmentSummary(data) };
}

export async function cancelMaterial(draftId: string, id: string) {
  const { user, supabase } = await getVerifiedParentSession();
  const service = createServiceClient();
  if (!service) return;
  const { data } = await service.rpc("mutate_booking_attachment", {
    account: user.id, draft_key: draftId, operation: "cancel", payload: { id },
  });
  if (data) {
    await service.storage.from(bucket).remove([data.object_path]);
    recordLearningEventAfterResponse(supabase, user.id, "booking_attachment_upload_failed", appRoutes.scheduleClass,
      { draft_id: draftId, error_type: "upload_failed" });
  }
}

export async function deleteMaterial(draftId: string, id: string) {
  const { user, supabase } = await requireCompletedOnboarding();
  const service = createServiceClient();
  if (!service) return { error: unavailable };
  const { data, error } = await service.rpc("mutate_booking_attachment", {
    account: user.id, draft_key: draftId, operation: "delete", payload: { id },
  });
  if (error) return { error: "Couldn’t remove the file. Try again." };
  await service.storage.from(bucket).remove([data.object_path]);
  recordLearningEventAfterResponse(supabase, user.id, "booking_attachment_deleted", appRoutes.scheduleClass, { draft_id: draftId });
  return { deleted: true };
}

export async function viewMaterial(draftId: string, id: string) {
  const { supabase } = await getVerifiedParentSession();
  // RLS permits the owner and authorised administrators for active, verified files only.
  const { data } = await supabase.from("booking_attachments").select("object_path,filename")
    .eq("draft_id", draftId).eq("id", id).maybeSingle();
  if (!data) return { error: "This file is unavailable." };
  const service = createServiceClient();
  if (!service) return { error: unavailable, unavailable: true };
  const { data: url } = await service.storage.from(bucket)
    .createSignedUrl(data.object_path, 60, { download: data.filename });
  return url ? { url: url.signedUrl } : { error: "Couldn’t open the file. Try again." };
}
