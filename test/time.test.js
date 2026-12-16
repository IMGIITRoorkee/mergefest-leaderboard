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
