import assert from "node:assert/strict";
import test from "node:test";
import { phaseTitle } from "../js/title.js";
import { config } from "../js/config.js";
import { phaseAt } from "../js/data.js";

test("tab title reflects which phase the sprint is in", () => {
  assert.equal(phaseTitle("before"), "Starts soon · Leaderboard");
  assert.equal(phaseTitle("live"), "Live · Leaderboard");
  assert.equal(phaseTitle("over"), "Final standings · Leaderboard");
});

test("the title changes once the sprint ends", () => {
  const end = new Date(config.end).getTime();
  assert.equal(phaseTitle(phaseAt(end)), "Live · Leaderboard");
  assert.equal(phaseTitle(phaseAt(end + 1)), "Final standings · Leaderboard");
});
