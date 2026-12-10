import { isChunkLike } from "@supabase/ssr";

export function getSessionCookieKey() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url && URL.canParse(url) ? `sb-${new URL(url).hostname.split(".")[0]}-auth-token` : null;
}

export function hasSessionCookie(cookies: { name: string; value: string }[]) {
  const key = getSessionCookieKey();
  if (!key) return false;
  return cookies.some(({ name, value }) => Boolean(value) && isChunkLike(name, key));
}
