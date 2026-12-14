import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { reconcileBatch } from "@/features/checkout/operations";
import { gatewayConfig } from "@/features/checkout/razorpay";

export async function POST(request: Request) {
  if (!gatewayConfig() || request.headers.get("origin") !== "https://tutorama-staging.onrender.com") {
    return new Response(null, { status: 403 });
  }
  const { profile } = await getAuthenticatedParentSession();
  if (profile?.role !== "admin") return new Response(null, { status: 403 });
  try {
    return Response.json(await reconcileBatch());
  } catch {
    return new Response(null, { status: 503 });
  }
}
