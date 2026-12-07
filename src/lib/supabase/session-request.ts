import { isChunkLike } from "@supabase/ssr";

export function hasSessionCookie(cookies: { name: string; value: string }[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!cookies.length || !url || !URL.canParse(url)) return false;

  // Match Supabase's default storage key and numeric SSR cookie chunks.
  const key = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  return cookies.some(({ name, value }) => Boolean(value) && isChunkLike(name, key));
}

export function supabaseFetch(deadline?: AbortSignal): typeof fetch {
  return (input, init) => {
    const requestSignal = init?.signal ?? (input instanceof Request ? input.signal : null);
    const timeout = deadline ?? AbortSignal.timeout(5_000);
    return fetch(input, {
      ...init,
      signal: requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout,
    });
  };
}
