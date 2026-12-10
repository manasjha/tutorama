import { NextResponse, type NextRequest } from "next/server";

import { publicRoutes } from "@/lib/constants/routes";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === publicRoutes.login;
  if (isLogin && (request.method !== "GET" || request.nextUrl.searchParams.has("error"))) {
    return NextResponse.next();
  }

  const { response, user, errorCode } = await updateSession(request);
  if (user || (isLogin && errorCode !== "auth_unavailable")) return response;

  const loginUrl = new URL(publicRoutes.login, request.url);
  loginUrl.searchParams.set("error", errorCode);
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
    "/admin/:path*",
  ],
};
