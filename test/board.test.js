import assert from "node:assert/strict";
import test from "node:test";
import { boardFromHash, hashForBoard } from "../js/board.js";

test("#first-year opens the 1st-year board", () => {
  assert.equal(boardFromHash("#first-year"), "first");
});

test("no hash opens Overall", () => {
  assert.equal(boardFromHash(""), "all");
  assert.equal(boardFromHash("#"), "all");
  assert.equal(boardFromHash(undefined), "all");
});

test("anything else after # falls back to Overall", () => {
  for (const hash of [
    "#overall",
    "#First-Year",
    "#first-year/",
    "#firstyear",
    "#/u/someone",
    "#rules",
  ]) {
    assert.equal(boardFromHash(hash), "all", hash);
  }
});

test("each board maps to its hash and back", () => {
  assert.equal(hashForBoard("first"), "#first-year");
  assert.equal(hashForBoard("all"), "");
  for (const board of ["all", "first"]) {
    assert.equal(boardFromHash(hashForBoard(board) || ""), board);
  }
});
