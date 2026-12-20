import assert from "node:assert/strict";
import test from "node:test";
import {
  findMe,
  floatLabels,
  ME_KEY,
  normalizeHandle,
  pageOf,
  rankLine,
  readMe,
  sameHandle,
  saveMe,
  shouldJumpToMyPage,
  toggleMe,
} from "../js/me.js";
import { findContributorProfile } from "../js/profile.js";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test("handles are cleaned of spaces, @ and profile links", () => {
  assert.equal(normalizeHandle("  riya_k "), "riya_k");
  assert.equal(normalizeHandle("@riya_k"), "riya_k");
  assert.equal(normalizeHandle("https://github.com/riya_k/"), "riya_k");
  assert.equal(normalizeHandle("github.com/riya_k"), "riya_k");
  assert.equal(normalizeHandle(null), "");
});

test("handles match without caring about case", () => {
  assert.ok(sameHandle("Riya_K", "riya_k"));
  assert.ok(!sameHandle("riya", "riya_k"));
  assert.ok(!sameHandle("", ""));
});

test("findMe finds the exact handle, not a partial one", () => {
  const rows = [{ handle: "riya" }, { handle: "Riya_K" }];
  assert.equal(findMe(rows, "riya_k"), 1);
  assert.equal(findMe(rows, "RIYA"), 0);
  assert.equal(findMe(rows, "nobody"), -1);
  assert.equal(findMe(rows, "  "), -1);
});

test("pageOf gives the page a row lands on", () => {
  assert.equal(pageOf(0, 50), 1);
  assert.equal(pageOf(49, 50), 1);
  assert.equal(pageOf(50, 50), 2);
  assert.equal(pageOf(-1, 50), 1);
});

test("the handle is remembered, and cleared with an empty value", () => {
  const storage = memoryStorage();
  assert.equal(readMe(storage), "");
  assert.equal(saveMe(" @Riya_K ", storage), "Riya_K");
  assert.equal(readMe(storage), "Riya_K");
  saveMe("", storage);
  assert.equal(storage.getItem(ME_KEY), null);
  assert.equal(readMe(storage), "");
});

test("storage errors don't break anything", () => {
  const broken = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("full");
    },
    removeItem() {
      throw new Error("blocked");
    },
  };
  assert.equal(readMe(broken), "");
  assert.equal(saveMe("riya_k", broken), "riya_k");
  assert.equal(readMe(null), "");
});

const snapshot = {
  contributors: [
    { handle: "riya_k", year: 1, points: 30, solved: { easy: 0, medium: 1, hard: 0 } },
    { handle: "Tara_2y", year: 2, points: 0, solved: { easy: 0, medium: 0, hard: 0 } },
  ],
  events: [],
};

test("This is me on a profile saves that handle", () => {
  const storage = memoryStorage();
  const profile = findContributorProfile(snapshot, "TARA_2Y");
  assert.equal(toggleMe(readMe(storage), profile.handle, storage), "Tara_2y");
  assert.equal(readMe(storage), "Tara_2y");
});

test("Not me on your own profile clears it, whatever the case", () => {
  const storage = memoryStorage();
  saveMe("tara_2y", storage);
  assert.equal(toggleMe(readMe(storage), "Tara_2y", storage), "");
  assert.equal(storage.getItem(ME_KEY), null);
});

test("This is me on someone else's profile switches to them", () => {
  const storage = memoryStorage();
  saveMe("tara_2y", storage);
  assert.equal(toggleMe(readMe(storage), "riya_k", storage), "riya_k");
  assert.equal(readMe(storage), "riya_k");
});

test("only a real contributor has a profile, so only a real handle can be saved", () => {
  assert.equal(findContributorProfile(snapshot, "ghost_user"), null);
  assert.equal(findContributorProfile(snapshot, ""), null);
});

test("the floating button says your rank and which way your row is", () => {
  assert.deepEqual(floatLabels(26, "down"), {
    text: "You · #26 ↓",
    label: "Jump to your row, rank 26",
  });
  assert.equal(floatLabels(3, "up").text, "You · #3 ↑");
});

test("the floating button handles someone with no rank yet", () => {
  assert.deepEqual(floatLabels(null, "down"), {
    text: "You · no rank yet",
    label: "Jump to your row, no rank yet",
  });
});

test("the rank line says #86 on this board", () => {
  assert.equal(rankLine(86), "You're #86 on this board.");
  assert.equal(rankLine(null), "You're on the board. Your first merged PR gets you a rank.");
});

test("opening the page keeps the page the link names", () => {
  assert.equal(shouldJumpToMyPage({ tapped: false, urlHasPage: true }), false);
});

test("opening the page with no page in the link goes to your page", () => {
  assert.equal(shouldJumpToMyPage({ tapped: false, urlHasPage: false }), true);
});

test("tapping the floating button always goes to your page", () => {
  assert.equal(shouldJumpToMyPage({ tapped: true, urlHasPage: true }), true);
  assert.equal(shouldJumpToMyPage({ tapped: true, urlHasPage: false }), true);
});
