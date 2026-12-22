import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configPsql = process.env.BOOKING_TEST_CONFIG_PSQL;
const appWithoutStorage = process.env.BOOKING_TEST_NO_STORAGE_APP_URL;
const app = process.env.AUTH_TEST_APP_URL ?? "http://127.0.0.1:3100";
for (const endpoint of [url, app, appWithoutStorage].filter(Boolean)) assert.equal(new URL(endpoint).hostname, "127.0.0.1", "Use disposable loopback services");
assert.ok(key && serviceKey);
const service = createClient(url, serviceKey, { auth: { persistSession: false } });
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] });
const accounts = [];

async function checked(result) {
  const { data, error } = await result;
  assert.ifError(error);
  return data;
}

async function account() {
  const auth = { email: `${randomUUID()}@example.test`, password: randomUUID() };
  const { user } = await checked(service.auth.admin.createUser({ ...auth, email_confirm: true }));
  accounts.push(user.id);
  const cookies = new Map();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [...cookies.values()],
      setAll: (next) => next.forEach((cookie) => cookies.set(cookie.name, cookie)),
    },
  });
  await checked(client.auth.signInWithPassword(auth));
  return { user, client, auth, cookies };
}

const material = {
  name: "homework.pdf", mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"),
};
const fake = { ...material, buffer: Buffer.from("plain text disguised as PDF") };

try {
  const owner = await account();
  const other = await account();
  const { client } = owner;
  const bank = await checked(client.from("active_curriculum_topics").select("*"));
  assert.equal(bank.length, 433);
  assert.equal(new Set(bank.map((topic) => topic.id)).size, 433);
  assert.equal(new Set(bank.map((topic) => `${topic.board}:${topic.grade}`)).size, 10);
  assert.deepEqual([...new Set(bank.filter((topic) => topic.board === "ICSE").map((topic) => topic.subject))].sort(),
    ["Biology", "Chemistry", "Geography", "History & Civics", "Mathematics", "Physics"]);
  console.log("PASS catalogue counts, provenance and exact board subject taxonomy");

  assert.equal((await client.rpc("save_learning_profile", {
    save_mode: "1", payload: { student_name: "Demo Learner", grade: "6", board: "Other" },
  })).error?.code, "22023");
  for (const [step, payload] of [
    ["1", { student_name: "Demo Learner", grade: "6", board: "CBSE" }],
    ["2", { subjects: [{ subject: "Mathematics", current_expertise: "grade_level", desired_challenge: "balanced" }] }],
    ["3", { learning_goals: ["Strengthen fundamentals"] }],
  ]) await checked(client.rpc("save_learning_profile", { save_mode: step, payload }));

  for (const [pages, sizing, expected] of [[12, "Low", 20], [25, "Low", 30], [42, "High", 130]]) {
    assert.equal(await checked(client.rpc("booking_estimate", {
      pages, sizing, expertise: "grade_level", challenge: "balanced",
    })), expected);
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([...owner.cookies.values()].map(({ name, value }) => ({ name, value, url: app })));
  const page = await context.newPage();
  await page.goto(`${app}/classes/schedule`);
  await page.getByRole("heading", { name: "What would you like help with?" }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByRole("button", { name: "See all subjects" }).click();
  await page.getByRole("radio", { name: "Mathematics" }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("searchbox").fill("Lines and Angles");
  await page.getByRole("checkbox", { name: /Lines and Angles/ }).check();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("radio", { name: "Strengthen conceptual understanding" }).check();
  await page.getByText("Adjust confidence, challenge or add a note", { exact: true }).click();
  await page.getByLabel("Help us serve you better").fill("Focus on worked examples");
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Here’s the learning plan." }).waitFor();
  await page.getByRole("heading", { name: "Recommended: 3 classes of 50 minutes each." }).waitFor();
  await page.getByRole("button", { name: "Edit goal" }).click();
  await page.getByText("Adjust confidence, challenge or add a note", { exact: true }).click();
  assert.equal(await page.getByLabel("Help us serve you better").inputValue(), "Focus on worked examples");
  assert.ok(await page.getByRole("radio", { name: "Strengthen conceptual understanding" }).isChecked());

  const draft = await checked(client.from("booking_drafts").select("*").single());
  assert.deepEqual(await checked(other.client.from("booking_drafts").select("id")), []);
  const request = { configVersion: draft.config_version, id: draft.id, revision: draft.revision, requestId: randomUUID(), subject: "Mathematics",
    objective: "revision", expertise: "grade_level", challenge: "balanced", context: "Focus on worked examples", complete: true };
  const math = bank.filter((topic) => topic.board === "CBSE" && topic.grade === "6" && topic.subject === "Mathematics");
  const science = bank.find((topic) => topic.board === "CBSE" && topic.grade === "6" && topic.subject === "Science");
  const ids = [math[0].id, math[1].id];
  for (const [topicIds, error] of [
    [[], "booking_topic_count"], [[ids[0], ids[0]], "booking_topic_count"],
    [[...ids, math[2].id], "booking_topic_count"], [[science.id], "booking_catalogue"],
    [ids, "booking_topic_time"],
  ]) {
    assert.equal((await client.rpc("save_booking_draft", { payload: { ...request, topicIds } })).error?.message, error);
  }
  assert.equal((await client.rpc("save_booking_draft", { payload: {
    ...request, topicIds: [ids[0]], objective: "",
  } })).error?.message, "booking_objective");
  assert.equal((await client.rpc("save_booking_draft", { payload: {
    ...request, topicIds: [ids[0]], revision: draft.revision - 1,
  } })).error?.message, "booking_conflict");
  console.log("PASS mobile booking, persisted context, minimum/rounding/long topic, invalid selections and stale writes");

  await page.getByText("Learning materials (optional)", { exact: true }).click();
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles(fake);
  await page.getByRole("button", { name: "Upload file" }).click();
  await page.getByText(/uploaded file could not be verified/).waitFor();
  await picker.setInputFiles(material);
  await page.getByRole("button", { name: "Upload file" }).click();
  await page.getByText("homework.pdf", { exact: true }).waitFor();
  const file = await checked(client.from("booking_attachments").select("*").single());
  assert.deepEqual(await checked(other.client.from("booking_attachments").select("id")), []);
  assert.ok((await other.client.storage.from("booking-materials").download(file.object_path)).error);
  assert.ok((await other.client.storage.from("booking-materials").createSignedUrl(file.object_path, 60)).error);
  assert.ok(!(await fetch(`${url}/storage/v1/object/public/booking-materials/${file.object_path}`)).ok);
  await page.getByRole("button", { name: "View", exact: true }).click();
  if (appWithoutStorage) {
    const privateRoute = `/api/booking-materials/${draft.id}/${file.id}`;
    const unavailable = await context.request.get(`${appWithoutStorage}${privateRoute}`);
    assert.equal(unavailable.status(), 503);
    assert.match(await unavailable.text(), /Learning materials are temporarily unavailable/);
    const otherContext = await browser.newContext();
    await otherContext.addCookies([...other.cookies.values()].map(({ name, value }) => ({ name, value, url: appWithoutStorage })));
    assert.equal((await otherContext.request.get(`${appWithoutStorage}${privateRoute}`)).status(), 404);
    await otherContext.close();
  }
  const signed = await page.getByRole("link", { name: /Open file/ }).getAttribute("href");
  const document = await fetch(signed);
  assert.ok(document.ok);
  assert.deepEqual(Buffer.from(await document.arrayBuffer()), material.buffer);
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await picker.setInputFiles({ ...material, name: "replacement.pdf" });
  await page.getByRole("button", { name: "Upload replacement" }).click();
  await page.getByText("replacement.pdf", { exact: true }).waitFor();
  assert.equal(await page.getByText("homework.pdf", { exact: true }).count(), 0);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText("replacement.pdf", { exact: true }).waitFor({ state: "detached" });

  const reserve = () => service.rpc("mutate_booking_attachment", {
    account: owner.user.id, draft_key: draft.id, operation: "reserve",
    payload: { filename: material.name, mime: material.mimeType, size: material.buffer.length, category: "Homework" },
  });
  const attempts = await Promise.all(Array.from({ length: 6 }, reserve));
  assert.equal(attempts.filter(({ error }) => error?.message === "booking_file_limit").length, 1);
  assert.equal((await client.rpc("save_booking_draft", { payload: {
    ...request, topicIds: [ids[0]],
  } })).error?.message, "booking_upload_pending");
  for (const { data } of attempts.filter(({ error }) => !error)) {
    await checked(service.rpc("mutate_booking_attachment", {
      account: owner.user.id, draft_key: draft.id, operation: "cancel", payload: { id: data.id },
    }));
  }
  console.log("PASS invalid contents, private storage, signed read, replacement, deletion and concurrent file limit");

  if (appWithoutStorage) {
    const alternate = await context.newPage();
    await alternate.goto(`${appWithoutStorage}/classes/schedule?edit=goal`);
    await alternate.getByText("Learning materials (optional)", { exact: true }).click();
    await alternate.locator('input[type="file"]').setInputFiles(material);
    await alternate.getByRole("button", { name: "Upload file" }).click();
    await alternate.getByText(/Learning materials are temporarily unavailable/).waitFor();
    assert.equal(await alternate.getByRole("button", { name: "Upload file" }).isEnabled(), true);
    await alternate.getByRole("button", { name: "Continue", exact: true }).click();
    await alternate.getByRole("button", { name: "Continue to location" }).click();
    await alternate.waitForURL("**/classes/schedule/address");
    await alternate.close();
    await page.goto(`${app}/classes/schedule`);
    console.log("PASS missing Storage key: private read fails securely, upload can retry, and booking can finish");
  } else {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Continue to location" }).click();
    await page.waitForURL("**/classes/schedule/address");
  }
  // Exiting the address stage retains the completed learning draft.
  await page.getByRole("heading", { name: "Where should the class take place?" }).waitFor();
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  await page.getByRole("link", { name: "Continue booking" }).waitFor();
  const menu = page.getByText("Account menu", { exact: true }).locator("..");
  await menu.click();
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("link", { name: "My Profile" }).isVisible(), false);
  await menu.click();
  await page.getByRole("heading", { name: "Pick up where you left off." }).click();
  assert.equal(await page.getByRole("link", { name: "My Profile" }).isVisible(), false);

  await page.setViewportSize({ width: 1280, height: 900 });
  await menu.click();
  await page.getByRole("link", { name: "My Profile" }).click();
  assert.equal(await page.getByRole("link", { name: "My Profile" }).isVisible(), false);
  await page.getByRole("heading", { name: "Profile", exact: true }).waitFor();
  await menu.click();
  await page.getByRole("button", { name: "Log Out" }).click();
  await page.waitForURL((destination) => destination.pathname === "/" || destination.pathname === "/login");
  await checked(client.auth.signInWithPassword(owner.auth));
  await context.addCookies([...owner.cookies.values()].map(({ name, value }) => ({ name, value, url: app })));
  await page.goto(`${app}/classes/schedule`);
  await page.getByRole("heading", { name: "Where should the class take place?" }).waitFor();
  await page.setViewportSize({ width: 320, height: 740 });
  // Task focuses its heading after hydration. A keyboard press on the server-rendered button can be lost before then.
  await page.waitForFunction(() => document.activeElement?.id === "task-question");
  await page.getByRole("button", { name: "Add address" }).press("Enter");
  await page.getByLabel("Label", { exact: true }).fill("Grandparents");
  await page.getByLabel("Address line 1", { exact: true }).fill("Example street");
  await page.getByLabel("Pincode").fill("110001");
  await page.getByLabel("City", { exact: true }).fill("New Delhi");
  await page.getByLabel("State", { exact: true }).fill("Delhi");
  await page.getByRole("button", { name: "Save address" }).press("Enter");
  await page.getByText(/outside confirmed coverage/).waitFor();
  assert.equal(await page.getByRole("heading", { name: "When works for you?" }).count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.reload();
  await page.getByRole("radio", { name: /Grandparents/ }).waitFor();
  assert.ok(await page.getByRole("radio", { name: /Grandparents/ }).isChecked());
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("heading", { name: "Here’s the learning plan." }).waitFor();
  console.log("PASS authenticated address resume, unsupported pincode, keyboard activation and 320px layout");

  if (configPsql) {
    const versions = [`test-${randomUUID()}`, `test-${randomUUID()}`];
    const sql = (input) => execFileSync(configPsql, ["-X", "-q", "-v", "ON_ERROR_STOP=1"], { input });
    const active = () => checked(client.from("booking_drafts").select("config_version,revision,total_minutes").eq("id", draft.id).single());
    const tutor = randomUUID();
    const schedule = (client, draftId, operation, payload = {}) => checked(client.rpc("booking_schedule", {
      draft_id: draftId, operation, payload: { requestId: randomUUID(), ...payload },
    }));
    const home = { apartment_id: "residency-park", label: "Home", line1: "Example address", pincode: "560102", city: "Bengaluru", state: "Karnataka" };
    sql(`
      insert into public.tutors (id, full_name, status, public_profile_status)
      values ('${tutor}', 'Scheduling test tutor', 'active', 'published');
      insert into public.tutor_booking_eligibility (tutor_id, board, grade, subject, pincode)
      values ('${tutor}', 'CBSE', '6', 'Mathematics', '560102');
      insert into public.tutor_availability_rules (tutor_id, weekday, start_time, end_time)
      select '${tutor}', weekday, '16:00', '20:00' from generate_series(1,7) weekday;
    `);
    try {
      for (const [step, payload] of [
        ["1", { student_name: "Second learner", grade: "6", board: "CBSE" }],
        ["2", { subjects: [{ subject: "Mathematics", current_expertise: "grade_level", desired_challenge: "balanced" }] }],
        ["3", { learning_goals: ["Strengthen fundamentals"] }],
      ]) await checked(other.client.rpc("save_learning_profile", { save_mode: step, payload }));
      const second = await checked(other.client.rpc("save_booking_draft", { payload: {
        ...request, id: null, revision: null, requestId: randomUUID(), topicIds: [ids[0]], complete: true,
      } }));
      const [firstAddress, secondAddress] = await Promise.all([
        schedule(client, draft.id, "save_address", home),
        schedule(other.client, second.id, "save_address", home),
      ]);
      assert.equal(firstAddress.covered, false);
      assert.equal(secondAddress.covered, false);
      sql(`update public.launch_apartments set active = true where id = 'residency-park';
        insert into tutorama_private.approved_visits
        select selected_address_id,address_snapshot from public.booking_drafts where id in ('${draft.id}','${second.id}');`);
      const slot = (await schedule(client, draft.id, "state")).slots.find(({ available }) => available);
      assert.ok(slot, "Expected configured test tutor slots");
      const attempts = await Promise.all([
        schedule(client, draft.id, "reserve", { start: slot.start, addressId: firstAddress.addressId, revision: firstAddress.revision }),
        schedule(other.client, second.id, "reserve", { start: slot.start, addressId: secondAddress.addressId, revision: secondAddress.revision }),
      ]);
      assert.equal(attempts.filter(({ hold }) => hold).length, 1, "Parallel requests must produce one winner");
      assert.equal(attempts.filter(({ notice }) => notice === "slot_unavailable").length, 1);
      if (attempts[1].hold) await schedule(other.client, second.id, "release", { holdId: attempts[1].hold.id });

      await page.goto(`${app}/classes/schedule`);
      if (!attempts[0].hold) {
        await page.getByRole("heading", { name: "When works for you?" }).waitFor();
        await page.getByRole("group", { name: "Class time" }).locator('input:not([disabled])').first().press("Space");
        await page.getByRole("button", { name: "Select this time" }).press("Enter");
      }
      await page.getByRole("heading", { name: "Meet your recommended tutor" }).waitFor();
      await page.getByText("View tutor profile").press("Enter");
      await page.getByText(/Available for the timing you selected/).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const held = await schedule(client, draft.id, "state");
      await page.reload();
      await page.getByRole("heading", { name: "Meet your recommended tutor" }).waitFor();
      assert.equal((await schedule(client, draft.id, "state")).hold.expiresAt, held.hold.expiresAt);
      await page.getByRole("button", { name: "Review booking" }).click();
      await page.getByRole("heading", { name: "Review your class" }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.getByText("Checkout is currently unavailable.", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: /^Pay / }).count(), 0);
      await page.getByRole("link", { name: "Back", exact: true }).click();
      await page.getByRole("button", { name: "Request another tutor" }).click();
      await page.getByRole("button", { name: "Send request" }).click();
      await page.getByText(/We’ll get back to you within 24 hours/).waitFor();
      assert.equal((await schedule(client, draft.id, "state")).hold, null);
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.getByRole("heading", { name: "Here’s the learning plan." }).waitFor();
      console.log("PASS concurrent reservations, accessible tutor review, unchanged expiry on refresh and alternative assistance");
    } finally {
      sql(`update public.launch_apartments set active = false where id = 'residency-park';
        delete from public.tutor_slot_holds where tutor_id = '${tutor}';
        delete from public.tutors where id = '${tutor}';`);
    }
    const before = await active();
    assert.equal(before.config_version, "2026-27-v1");
    assert.equal(before.total_minutes, 130);
    const activate = (version, high) => sql(`
      begin;
      insert into public.booking_estimate_versions
        select '${version}', jsonb_set(page_rates, '{High}', '${high}'), expertise_percent, challenge_percent
        from public.booking_estimate_versions where version = '2026-27-v1';
      update public.booking_estimate_policy set active_version = '${version}';
      commit;
    `);

    try {
      activate(versions[0], 4);
      await page.reload();
      await page.getByText(/The estimate has been updated/).waitFor();
      await page.getByRole("heading", { name: "Recommended: 4 classes of 50 minutes each." }).waitFor();
      assert.ok(await page.getByRole("listitem").filter({ hasText: /^Lines and Angles · \d+ min estimated$/ }).isVisible());
      assert.deepEqual(await active(), before);
      activate(versions[1], 2);
      await page.getByRole("button", { name: "Continue to location" }).click();
      await page.getByRole("heading", { name: "Recommended: 2 classes of 50 minutes each." }).waitFor();
      assert.deepEqual(await active(), before);
      await page.getByRole("button", { name: "Continue to location" }).click();
      await page.waitForURL("**/classes/schedule/address");
      assert.deepEqual(await active(), { config_version: versions[1], revision: before.revision + 1, total_minutes: 80 });
      console.log("PASS estimate activation updates the recommendation, retains selected topics, and requires fresh confirmation");
    } finally {
      sql("update public.booking_estimate_policy set active_version = '2026-27-v1';");
    }
  }

  await checked(service.from("booking_drafts").update({ expires_at: new Date(0).toISOString() }).eq("id", draft.id));
  await checked(service.rpc("booking_materials_to_clean"));
  assert.equal((await checked(client.from("booking_drafts").select("status").eq("id", draft.id).single())).status, "expired");
  await page.goto(`${app}/dashboard`);
  await page.getByRole("link", { name: "Book the First Class" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Continue booking" }).count(), 0);
  console.log("PASS Step 1 completion, Home, account menu, logout/relogin resume and expiry");
} finally {
  await browser.close();
  for (const id of accounts) await service.auth.admin.deleteUser(id);
}
