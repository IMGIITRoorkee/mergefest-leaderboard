import assert from "node:assert/strict";
import test from "node:test";
import { formatEndCountdown } from "../js/time.js";

// Test 1: More than one day remaining
test("shows days and hours when more than a day remains", () => {
  const now = 0;
  const end = (12 * 24 + 4) * 3600000;

  assert.equal(formatEndCountdown(end, now), "Ends in 12 days, 4 hours");
});

// Test 2: Exactly 24 hours remaining
test("shows days and hours at exactly 24 hours", () => {
  const now = 0;
  const end = 24 * 3600000;

  assert.equal(formatEndCountdown(end, now), "Ends in 1 day, 0 hours");
});

// Test 3: Less than 24 hours remaining
test("switches to hours and minutes when less than a day remains", () => {
  const now = 0;
  const end = (23 * 60 + 59) * 60000;

  assert.equal(formatEndCountdown(end, now), "Ends in 23 hours, 59 minutes");
});

// Test 4: Singular labels
test("uses singular labels for one hour and one minute", () => {
  const now = 0;
  const end = 61 * 60000;

  assert.equal(formatEndCountdown(end, now), "Ends in 1 hour, 1 minute");
});

// Test 5: Less than one hour remaining
test("shows zero hours when less than an hour remains", () => {
  const now = 0;
  const end = 15 * 60000;

  assert.equal(formatEndCountdown(end, now), "Ends in 0 hours, 15 minutes");
});

// Test 6: Less than one minute remaining
test("shows less than a minute during the final minute", () => {
  const now = 0;
  const end = 45 * 1000;

  assert.equal(formatEndCountdown(end, now), "Ends in less than a minute");
});

// Test 7: Exact ending time
test("returns an empty string at the exact ending time", () => {
  const now = 0;
  const end = 0;

  assert.equal(formatEndCountdown(end, now), "");
});

// Test 8: Sprint has ended
test("returns an empty string after the sprint ends", () => {
  const now = 0;
  const end = -60000;

  assert.equal(formatEndCountdown(end, now), "");
});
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
