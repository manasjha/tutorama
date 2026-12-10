import { isAuthRetryableFetchError, isAuthSessionMissingError } from "@supabase/supabase-js";

const requestTimeoutMs = 5_000;
const authTimeoutMs = 7_000;

export const fetchWithTimeout: typeof fetch = async (input, init) => {
  const timeout = AbortSignal.timeout(requestTimeoutMs);
  const requestSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;
  try {
    return await fetch(input, { ...init, signal });
  } catch {
    // Keep outages retryable to the SDK without logging raw fetch errors.
    return new Response(null, { status: 503 });
  }
};

export async function withAuthTimeout<T>(operation: PromiseLike<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Authentication timed out")), authTimeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function sessionErrorCode(error: unknown) {
  if (isAuthSessionMissingError(error)) return "session_expired";
  if (isAuthRetryableFetchError(error)) return "auth_unavailable";
  if (error && typeof error === "object" && "status" in error) {
    if (error.status === 400 || error.status === 401 || error.status === 403) {
      return "session_expired";
    }
  }
  return "auth_unavailable";
}
