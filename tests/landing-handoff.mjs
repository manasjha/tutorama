import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(new URL(url).hostname, "127.0.0.1", "Disposable local database only");
const app = "http://127.0.0.1:3000";
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const key = "tutorama.booking-entry.v1";
const read = () => page.evaluate((key) => sessionStorage.getItem(key), key);
const submit = () => page.locator("form button[type=submit]:visible").last().click();
const credentials = { email: randomUUID() + "@example.test", password: randomUUID() };
const {
  data: { user },
  error,
} = await service.auth.admin.createUser({ ...credentials, email_confirm: true });
try {
  assert.ifError(error);
  await page.goto(app, { waitUntil: "networkidle" });
  for (const [field, name] of Object.entries({ grade: "Class 6", board: "CBSE", subject: "Mathematics", apartment: "Residency Park" })) {
    await page.locator("#hero-" + field).click();
    await page.locator("dialog").getByRole("button", { name, exact: true }).click();
  }
  await page.locator("#booking .ed-button").click();
  await page.waitForURL("**/login");
  const intent = JSON.parse(await read());

  // Substitute a disposable session for the external Google consent step.
  const cookies = new Map();
  const client = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [...cookies.values()],
      setAll: (items) => items.forEach((item) => cookies.set(item.name, item)),
    },
  });
  assert.ifError((await client.auth.signInWithPassword(credentials)).error);
  await page.context().addCookies([...cookies.values()].map(({ name, value }) => ({ name, value, url: app })));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForURL("**/onboarding");
  assert.ok(await page.getByRole("radio", { name: "CBSE" }).isChecked());
  await page.locator("input[autocomplete=off]").first().fill("Demo Learner");
  await submit();
  assert.ok(await page.getByRole("checkbox", { name: "Mathematics" }).isChecked());
  await submit();
  await page.getByLabel("Current confidence").selectOption("grade_level");
  await page.getByLabel("Desired challenge").selectOption("balanced");
  await submit();
  await page.getByLabel("Strengthen fundamentals").check();
  await submit();
  await page.waitForURL("**/classes/schedule", { waitUntil: "networkidle" });
  assert.ok(await page.getByRole("radio", { name: "Mathematics" }).isChecked());
  assert.equal(await read(), null);
  assert.equal(await page.evaluate(k => JSON.parse(sessionStorage.getItem(k + ".address")).id, key), "residency-park");
  console.log("PASS onboarding and booking prefill");
  for (const raw of ["{", JSON.stringify({ ...intent, time: 1 }), JSON.stringify({ ...intent, goal: "bad" })]) {
    await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [key, raw]);
    await page.goto(app + "/login", { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/dashboard");
    assert.equal(await read(), null);
  }
  console.log("PASS corrupt, expired and invalid selections");
  const returning = async (subject) => {
    await page.evaluate(
      ([k, v]) => sessionStorage.setItem(k, JSON.stringify(v)),
      [key, { ...intent, subject, grade: "10", board: "ICSE", goal: "revision", apartment: undefined }],
    );
    await page.goto(app + "/login");
    await page.waitForURL("**/classes/schedule", { waitUntil: "networkidle" });
    assert.equal(await read(), null);
  };
  await returning("Maths");
  await page.getByText("Keep saved profile").click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("checkbox", { name: /Lines and Angles/ }).check();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  assert.ok(await page.getByRole("radio", { name: /Revise a previously/ }).isChecked());
  await returning("Science");
  await page.getByText("Keep saved draft").click();
  const { data } = await client.from("booking_drafts").select("subject,grade,board").single();
  assert.deepEqual(data, { subject: "Mathematics", grade: "6", board: "CBSE" });
  console.log("PASS returning parent, goal, profile conflict and draft priority");
} finally {
  await browser.close();
  if (user) await service.auth.admin.deleteUser(user.id);
}
