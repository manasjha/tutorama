import assert from "node:assert/strict";
import { test } from "node:test";
import { formatClassTime } from "../src/lib/utils/class-time.ts";

test("formats the UAT UTC timestamps as 6:00–6:50 pm IST", () => {
  const time = formatClassTime("2026-12-15T12:30:00Z", "2026-12-15T13:20:00Z");
  assert.match(time, /15 December 2026/);
  assert.match(time, /6:00.*6:50.*pm IST/i);
  assert.equal(formatClassTime("2026-12-15 12:30:00+00", "2026-12-15T18:50:00+05:30"), time);
});

test("formats the IST calendar day on both sides of midnight", () => {
  const time = formatClassTime("2026-12-31T18:25:00Z", "2026-12-31T18:45:00Z");
  assert.match(time, /31 December 2026.*11:55/);
  assert.match(time, /1 January 2027.*12:15.*IST/);
  assert.equal(formatClassTime(null), null);
  assert.equal(formatClassTime("not a timestamp"), null);
});

test("class format is identical under UTC, Los Angeles and Kolkata process timezones", () => {
  const original = process.env.TZ;
  try {
    const outputs = ["UTC", "America/Los_Angeles", "Asia/Kolkata"].map(zone => {
      process.env.TZ = zone;
      return {
        offset: new Date("2026-12-15T12:30:00Z").getTimezoneOffset(),
        time: formatClassTime("2026-12-15 12:30:00", "2026-12-15T13:20:00+00:00"),
      };
    });
    assert.equal(new Set(outputs.map(result => result.offset)).size, 3);
    assert.equal(new Set(outputs.map(result => result.time)).size, 1);
    assert.match(outputs[0].time, /6:00.*6:50.*pm IST/i);
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
