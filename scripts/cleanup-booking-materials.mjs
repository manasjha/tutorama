import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the intended environment.");

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const storage = client.storage.from("booking-materials");
let removed = 0;
for (let batch = 0; batch < 10; batch++) {
  const { data: paths, error } = await client.rpc("booking_materials_to_clean");
  if (error) throw new Error("Could not select expired booking materials. Retry the cleanup.");
  if (!paths.length) break;
  const { data, error: removeError } = await storage.remove(paths);
  if (removeError || !data.length) throw new Error("Could not remove the selected objects. Retry the cleanup.");
  removed += data.length;
}
console.log(JSON.stringify({ removed }));
