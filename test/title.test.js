import assert from "node:assert/strict";
import test from "node:test";
import { phaseTitle } from "../js/title.js";
import { config } from "../js/config.js";
import { phaseAt } from "../js/data.js";

test("tab title reflects which phase the sprint is in", () => {
  assert.equal(phaseTitle("before"), "Starts soon · Leaderboard");
  assert.equal(phaseTitle("live"), "Live · Leaderboard");
  assert.equal(phaseTitle("over", { mock: true }, {}), "Final standings · Leaderboard");
});

test("the tab stays provisional after the sprint until the official snapshot arrives", () => {
  const end = new Date(config.end).getTime();
  const source = { mock: false };
  const over = phaseAt(end + 1);
  assert.equal(phaseTitle(phaseAt(end)), "Live · Leaderboard");
  for (const snapshot of [null, {}, { final: false }, { final: "true" }]) {
    assert.equal(phaseTitle(over, source, snapshot), "Provisional standings · Leaderboard");
  }
  assert.equal(phaseTitle(over, source, { final: true }), "Final standings · Leaderboard");
});
