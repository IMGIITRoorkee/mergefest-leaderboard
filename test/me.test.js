import assert from "node:assert/strict";
import test from "node:test";
import { findMe, ME_KEY, normalizeHandle, pageOf, readMe, saveMe, sameHandle } from "../js/me.js";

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
