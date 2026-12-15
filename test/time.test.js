import assert from "node:assert/strict";
import test from "node:test";
import { formatUpdated } from "../js/time.js";

const base = Date.parse("2026-12-15T12:00:00.000Z");

test("under a minute reads as just now", () => {
  assert.equal(formatUpdated(base, base), "Updated just now");
  assert.equal(formatUpdated(base, base + 59_000), "Updated just now");
  // Clock skew in the future also clamps to just now
  assert.equal(formatUpdated(base + 10_000, base), "Updated just now");
});

test("minutes use singular for 1 and plural otherwise", () => {
  assert.equal(formatUpdated(base, base + 60_000), "Updated 1 minute ago");
  assert.equal(formatUpdated(base, base + 4 * 60_000), "Updated 4 minutes ago");
  assert.equal(formatUpdated(base, base + 59 * 60_000), "Updated 59 minutes ago");
});

test("hours use singular for 1 and plural up to 23 hours", () => {
  assert.equal(formatUpdated(base, base + 60 * 60_000), "Updated 1 hour ago");
  assert.equal(formatUpdated(base, base + 119 * 60_000), "Updated 1 hour ago");
  assert.equal(formatUpdated(base, base + 2 * 60 * 60_000), "Updated 2 hours ago");
  assert.equal(formatUpdated(base, base + 23 * 60 * 60_000), "Updated 23 hours ago");
});

test("past a day falls back to the date", () => {
  const expected = `Updated ${new Date(base).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  })}`;
  assert.equal(formatUpdated(base, base + 24 * 60 * 60_000), expected);
  assert.equal(formatUpdated(base, base + 5 * 24 * 60 * 60_000), expected);
});
