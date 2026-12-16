import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sprintTotals } from "../js/totals.js";

test("sprint totals include adjusted points without counting adjustments as PRs", async () => {
  const data = JSON.parse(await readFile("mock/snapshot.json", "utf8"));
  assert.deepEqual(sprintTotals(data), {
    merged: 60,
    points: 1735,
    scorers: 27,
    easy: 25,
    medium: 25,
    hard: 10,
  });
});

test("registered contributors without points leave all totals at zero", async () => {
  const data = JSON.parse(await readFile("mock/empty.json", "utf8"));
  assert.deepEqual(sprintTotals(data), {
    merged: 0,
    points: 0,
    scorers: 0,
    easy: 0,
    medium: 0,
    hard: 0,
  });
});

test("a contributor with multiple merges counts once, and a zero score does not count", () => {
  const data = {
    contributors: [{ points: 90 }, { points: 0 }],
    events: [
      { type: "merged", tier: "medium" },
      { type: "merged", tier: "hard" },
      { type: "adjustment", points: -15 },
      { type: "merged", tier: "easy" },
    ],
  };
  assert.deepEqual(sprintTotals(data), {
    merged: 3,
    points: 90,
    scorers: 1,
    easy: 1,
    medium: 1,
    hard: 1,
  });
});
