import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { combineChunks, createChunks, createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
const appUrl = process.env.AUTH_TEST_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

for (const url of [supabaseUrl, appUrl]) {
  assert.ok(
    url && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname),
    "Use loopback URLs for both the app and disposable Supabase.",
  );
}
assert.ok(key, "Set the disposable Supabase publishable or anon key.");

const cookies = new Map();
const client = createServerClient(supabaseUrl, key, {
  cookies: {
    getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
    setAll: (next) => {
      for (const { name, value, options } of next) {
        if (options.maxAge === 0) cookies.delete(name);
        else cookies.set(name, value);
      }
    },
  },
});

function request(path, sessionCookies = new Map()) {
  return fetch(new URL(path, appUrl), {
    headers: { cookie: Array.from(sessionCookies, ([name, value]) => `${name}=${value}`).join("; ") },
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
}

function destination(response, path) {
  assert.equal(response.status, 307);
  const url = new URL(response.headers.get("location"), appUrl);
  assert.equal(url.origin, new URL(appUrl).origin);
  assert.equal(url.pathname, path);
  return url.searchParams;
}

assert.equal((await request("/")).status, 200);
const login = await request("/login");
assert.equal(login.status, 200);
assert.match(await login.text(), /Continue with Google/);
for (const path of ["/dashboard", "/onboarding", "/profile", "/tuitions", "/classes/schedule", "/classes/schedule/address", "/help", "/progress", "/admin/support", "/admin"]) {
  const params = destination(await request(path), "/login");
  assert.equal(params.get("next"), path);
  assert.equal(params.get("error"), "session_expired");
}
const cancelledCallback = await request("/auth/callback?error=access_denied");
assert.equal(destination(cancelledCallback, "/login").get("error"), "google_callback_failed");
assert.match(cancelledCallback.headers.get("cache-control"), /private.*no-store/);
const cookieName = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const staleCookies = new Map([[cookieName, "invalid"]]);
assert.equal((await request("/", staleCookies)).status, 200);
assert.equal((await request("/login?error=google_callback_failed", staleCookies)).status, 200);
destination(await request("/dashboard", staleCookies), "/login");

const credentials = { email: `prd4-${randomUUID()}@example.com`, password: randomUUID() };
const signup = await client.auth.signUp(credentials);
assert.ifError(signup.error);
assert.ok(signup.data.session, "Use a disposable Supabase with email confirmation disabled for the test.");

try {
  const profile = await client.from("profiles").select("role,onboarding_status").single();
  assert.ifError(profile.error);
  assert.deepEqual(profile.data, { role: "parent", onboarding_status: "not_started" });

  destination(await request("/dashboard", cookies), "/onboarding");
  destination(await request("/login", cookies), "/onboarding");
  for (let i = 0; i < 2; i++) {
    const onboarding = await request("/onboarding", cookies);
    assert.equal(onboarding.status, 200);
    assert.match(await onboarding.text(), /set up your Tutorama experience/);
  }

  // Age the stored session so the app refreshes it against local Auth.
  const storedCookie = await combineChunks(cookieName, (name) => Promise.resolve(cookies.get(name)));
  assert.ok(storedCookie?.startsWith("base64-"));
  const session = JSON.parse(Buffer.from(storedCookie.slice(7), "base64url").toString());
  session.expires_at = 1;
  const agedValue = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const agedCookies = new Map(createChunks(cookieName, agedValue, 512).map(({ name, value }) => [name, value]));
  const renewed = await request("/onboarding", agedCookies);
  assert.equal(renewed.status, 200);
  assert.match(renewed.headers.get("cache-control"), /no-store/);
  const renewedCookies = new Map();
  for (const header of renewed.headers.getSetCookie()) {
    const [pair] = header.split(";");
    const separator = pair.indexOf("=");
    if (!header.includes("Max-Age=0")) {
      renewedCookies.set(pair.slice(0, separator), decodeURIComponent(pair.slice(separator + 1)));
    }
  }
  assert.ok(renewedCookies.size, "Refresh must emit new cookies.");
  assert.equal((await request("/onboarding", renewedCookies)).status, 200);
  cookies.clear();
  for (const [name, value] of renewedCookies) cookies.set(name, value);

  const admin = await request("/admin", cookies);
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Admin access required/);

  assert.ifError((await client.auth.signOut()).error);
  assert.equal(cookies.size, 0);
  destination(await request("/dashboard", cookies), "/login");

  const returning = await client.auth.signInWithPassword(credentials);
  assert.ifError(returning.error);
  destination(await request("/dashboard", cookies), "/onboarding");
} finally {
  if (cookies.size) await client.auth.signOut();
}

console.log("Auth smoke passed for public routes, callback failure, stale cookies, protected routes, parent onboarding, cookie refresh, admin denial, and local returning sessions.");
