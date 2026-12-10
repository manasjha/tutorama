import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
  process.env;
const appUrl = new URL(NEXT_PUBLIC_SITE_URL);
const supabaseUrl = new URL(NEXT_PUBLIC_SUPABASE_URL);

for (const url of [appUrl, supabaseUrl]) {
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "Use only a disposable local stack");
}
assert.ok(NEXT_PUBLIC_SUPABASE_ANON_KEY);

const cookies = new Map();
const supabase = createServerClient(supabaseUrl.href, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  cookies: {
    getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
    setAll: (changes) => {
      for (const { name, value } of changes) {
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
    },
  },
});

function request(path, cookie) {
  return fetch(new URL(path, appUrl), {
    headers: cookie ? { cookie } : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
  });
}

async function assertRedirect(path, destination, cookie) {
  const response = await request(path, cookie);
  assert.equal(response.status, 307, path);
  assert.equal(new URL(response.headers.get("location"), appUrl).pathname +
    new URL(response.headers.get("location"), appUrl).search, destination, path);
}

const landing = await request("/");
assert.equal(landing.status, 200);
assert.match(await landing.text(), /href="\/login"/);
assert.match(await (await request("/login")).text(), /Continue with Google/);
await assertRedirect("/dashboard", "/login?error=session_expired");
await assertRedirect("/admin", "/login?error=session_expired");
await assertRedirect("/auth/callback?error=access_denied", "/login?error=google_callback_failed");
const badCookie = `sb-${supabaseUrl.hostname.split(".")[0]}-auth-token=malformed`;
await assertRedirect("/profile", "/login?error=session_expired", badCookie);
assert.equal((await request("/login?error=session_expired", badCookie)).status, 200);

// Create a synthetic user through local Auth to exercise the same verified SSR
// session and database trigger used after Google. Local password auth is test-only.
const credentials = { email: `foundation-${randomUUID()}@example.test`, password: randomUUID() };
const signup = await supabase.auth.signUp(credentials);
assert.ok(signup.data.session, "Confirm local test signup is enabled");
assert.equal((await supabase.auth.signOut()).error, null);
const login = await supabase.auth.signInWithPassword(credentials);
assert.ok(login.data.session, "Local sign-in failed");
assert.equal(login.data.user.id, signup.data.user.id);

const cookie = Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ");
await assertRedirect("/login", "/onboarding", cookie);
await assertRedirect("/dashboard", "/onboarding", cookie);
for (let requestNumber = 0; requestNumber < 2; requestNumber++) {
  const onboarding = await request("/onboarding", cookie);
  assert.equal(onboarding.status, 200);
  assert.match(await onboarding.text(), /Welcome to Tutorama/);
}
const admin = await request("/admin", cookie);
assert.match(await admin.text(), /Admin access required/);
console.log("Landing, login, callback cancellation, invalid session, protected routes, returning session, onboarding, and parent admin denial passed.");
