import { NextResponse, type NextRequest } from "next/server";

import { publicRoutes } from "@/lib/constants/routes";
import { updateSession } from "@/lib/supabase/middleware";
import { hasSessionCookie } from "@/lib/supabase/session-request";

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isLogin = pathname === publicRoutes.login;
  const hasSession = hasSessionCookie(request.cookies.getAll());

  if (isLogin && (!hasSession || searchParams.has("error"))) {
    return NextResponse.next();
  }

  const { response, user, unavailable } = hasSession
    ? await updateSession(request)
    : { response: null, user: null, unavailable: false };

  if (user || (isLogin && !unavailable)) {
    return response ?? NextResponse.next();
  }

  const url = new URL(publicRoutes.login, request.url);
  if (!isLogin) url.searchParams.set("next", pathname);
  if (unavailable) {
    url.searchParams.set("error", "auth_unavailable");
  } else if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    url.searchParams.set("error", "supabase_not_configured");
  }

  const redirect = NextResponse.redirect(url, {
    headers: { "Cache-Control": "private, no-store" },
  });
  response?.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/profile/:path*",
    "/tuitions/:path*",
    "/classes/:path*",
    "/admin/:path*",
  ],
};
