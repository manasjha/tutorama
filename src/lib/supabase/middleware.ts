import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database";

import { fetchWithTimeout, sessionErrorCode, withAuthTimeout } from "./request";

export async function updateSession(request: NextRequest) {
  let acceptingCookies = true;
  let response = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { response, user: null, errorCode: "supabase_not_configured" };
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        if (!acceptingCookies) return;
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({
          request,
        });

        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  try {
    const { data: { user }, error } = await withAuthTimeout(supabase.auth.getUser());
    const errorCode = error ? sessionErrorCode(error) : "session_expired";
    if (errorCode === "auth_unavailable") {
      console.warn("[auth] session verification unavailable", { status: error?.status });
    }
    return { response, user, errorCode };
  } catch {
    console.warn("[auth] session verification did not complete");
    return { response, user: null, errorCode: "auth_unavailable" };
  } finally {
    acceptingCookies = false;
  }
}
