import { viewMaterial } from "@/features/booking/material-actions";

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ draftId: string; fileId: string }> }) {
  const { draftId, fileId } = await params;
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (uuid.test(draftId) && uuid.test(fileId)) {
    const result = await viewMaterial(draftId, fileId);
    if (result.unavailable) return new Response(result.error, { status: 503, headers });
    if (result.url) return new Response(null, { status: 302, headers: { ...headers, Location: result.url } });
  }
  return new Response("File unavailable", { status: 404, headers });
}
