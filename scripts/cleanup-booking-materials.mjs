import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url?.trim() || !key?.trim()) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the intended environment.");

const endpoint = URL.parse(url);
const local = endpoint?.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname);
if (!endpoint || (endpoint.protocol !== "https:" && !local) || endpoint.username || endpoint.password) {
  throw new Error("Use an HTTPS Supabase endpoint, or a loopback endpoint for disposable testing.");
}
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (input, init) => {
      const timeout = AbortSignal.timeout(15_000);
      return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    },
  },
});
const storage = client.storage.from("booking-materials");
let removed = 0;
const batchLimit = 10;
let batch = 0;
for (; batch < batchLimit; batch++) {
  const { data: paths, error } = await client.rpc("booking_materials_to_clean");
  if (error) throw new Error("Could not select expired booking materials. Retry the cleanup.");
  if (!paths.length) break;
  const result = await storage.remove(paths).catch(() => null);
  if (!result?.data?.length || result.error) throw new Error("Could not remove the selected objects. Retry the cleanup.");
  removed += result.data.length;
}
console.log(JSON.stringify({ removed, batchLimitReached: batch === batchLimit }));
