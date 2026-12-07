import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database";

import { supabaseFetch } from "./session-request";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { response, user: null, unavailable: false };
  }

  const deadline = AbortSignal.timeout(5_000);
  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    global: { fetch: supabaseFetch(deadline) },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({
          request,
        });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // Auth can retry refreshes after an individual fetch fails. Bound the whole
  // request and let the aborted signal stop any further network traffic.
  const stop = new AbortController();
  const timedOut = new Promise<never>((_, reject) => {
    deadline.addEventListener("abort", () => reject(deadline.reason), {
      once: true,
      signal: stop.signal,
    });
  });

  try {
    const { data: { user }, error } = await Promise.race([
      supabase.auth.getUser(),
      timedOut,
    ]);
    return { response, user, unavailable: isAuthRetryableFetchError(error) };
  } catch (error) {
    console.error("Supabase session check failed", error instanceof Error ? error.name : "unknown");
    return { response, user: null, unavailable: true };
  } finally {
    stop.abort();
  }
}
