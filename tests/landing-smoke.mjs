import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] });
const url = "http://127.0.0.1:3000";
const output = process.env.LANDING_SCREENSHOTS;
try {
  for (const [width, height] of [
    [390, 844],
    [360, 640],
    [430, 932],
    [768, 1024],
    [1440, 960],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.metrics = { cls: 0 };
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.metrics.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver(list => {
        window.metrics.lcp = Math.round(list.getEntries().at(-1).startTime);
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto(url, { waitUntil: "networkidle" });
    console.log(width, await page.evaluate(() => window.metrics));
    await page.locator('[aria-label="Play slides"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.match(await page.locator(".lp-slide img").getAttribute("src"), /01-pricing/);
    const button = await page.locator("#booking button").boundingBox();
    console.log(width, "CTA bottom", button.y + button.height);
    if (width === 390) assert.ok(button.y + button.height <= height);
    if (output) {
      await page.screenshot({ path: `${output}/fold-${width}.png` });
      await page.evaluate(async () => {
        for (const img of document.images) {
          img.loading = "eager";
          await img.decode();
        }
      });
      await page.screenshot({ fullPage: true, path: `${output}/full-${width}.png` });
    }
    assert.equal(await page.locator(".lp-process li").count(), 4);
    assert.equal(await page.locator(".lp-subjects button").count(), 3);
    await page.locator('[aria-label="Show slide 2"]').click();
    await page.keyboard.press("ArrowRight");
    assert.match(await page.locator(".lp-slide img").getAttribute("src"), /03-chapter/);
    assert.deepEqual(await page.locator("#booking button").boundingBox(), button);
    await page.locator(".lp-subjects button").last().click();
    assert.equal(await page.locator("#hero-subject:focus").inputValue(), "SST");
    await page.locator("#faq summary").first().press("Enter");
    assert.equal(await page.locator("#faq details[open]").count(), 1);
    await page.locator("#pricing .ed-button").click();
    await page.waitForURL("**/#booking");
    await page.locator("#hero-grade").selectOption("6");
    await page.locator("#hero-board").selectOption("CBSE");
    await page.locator("#hero-goal").selectOption("revision");
    await page.locator("#booking button").click();
    await page.waitForURL("**/login");
    const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("tutorama.booking-entry.v1")));
    assert.deepEqual([stored.subject, stored.grade, stored.board, stored.goal], ["SST", "6", "CBSE", "revision"]);
    await page.goto(url, { waitUntil: "networkidle" });
    await page.locator(".ed-header-actions .ed-text-link").click();
    await page.waitForURL("**/login");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("tutorama.booking-entry.v1")), null);
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage();
  await page.route("**/*01-pricing*", (route) => route.abort());
  await page.goto(url, { waitUntil: "networkidle" });
  await page.locator(".lp-slide strong").waitFor({ timeout: 3000 });
  assert.ok(await page.locator("#booking button").isEnabled());
  await page.locator('[aria-label="Show slide 2"]').waitFor({state:"visible"});
  await page.waitForSelector('[aria-label="Show slide 2"][aria-current=true]',{timeout:7000});
  await page.locator(".lp-slide").dispatchEvent("touchstart",{touches:[{identifier:1,clientX:230,clientY:80}]});
  await page.locator(".lp-slide").dispatchEvent("touchend",{changedTouches:[{identifier:1,clientX:60,clientY:80}]});
  await page.waitForSelector('[aria-label="Show slide 3"][aria-current=true]',{timeout:3000});
  console.log("PASS landing");
} finally {
  await browser.close();
}
