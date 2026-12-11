import { NextResponse, type NextRequest } from "next/server";

import { publicRoutes } from "@/lib/constants/routes";
import { requestUrlForPath } from "@/lib/utils/request-url";
import { updateSession } from "@/lib/supabase/middleware";
import { hasSessionCookie } from "@/lib/supabase/session-request";

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isLogin = pathname === publicRoutes.login;
  const hasSession = hasSessionCookie(request.cookies.getAll());
  if (isLogin && (!hasSession || request.method !== "GET" || searchParams.has("error"))) {
    return NextResponse.next();
  }

  const { response, user, errorCode } = hasSession
    ? await updateSession(request)
    : {
        response: NextResponse.next(),
        user: null,
        errorCode: process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
          ? "session_expired"
          : "supabase_not_configured",
      };
  if (user || (isLogin && errorCode !== "auth_unavailable")) return response;

  const loginUrl = requestUrlForPath(publicRoutes.login, request.url);
  loginUrl.searchParams.set("error", errorCode);
  if (!isLogin) loginUrl.searchParams.set("next", pathname);
  const redirectResponse = NextResponse.redirect(loginUrl);
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  redirectResponse.headers.set("Cache-Control", "private, no-store");
  return redirectResponse;
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/profile/:path*",
    "/tuitions/:path*",
    "/classes/:path*",
    "/progress/:path*",
    "/help/:path*",
    "/admin/:path*",
  ],
};
