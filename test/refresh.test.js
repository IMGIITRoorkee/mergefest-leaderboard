import assert from "node:assert/strict";
import test from "node:test";
import { createRefreshLoop } from "../js/refresh.js";

function createHarness({ hidden = false, shouldRefresh = () => true } = {}) {
  const listeners = new Map();
  const doc = {
    hidden,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emitVisibility(nextHidden) {
      doc.hidden = nextHidden;
      for (const fn of [...(listeners.get("visibilitychange") ?? [])]) {
        fn();
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };

  let nextId = 1;
  const intervals = new Map();
  let refreshes = 0;

  const loop = createRefreshLoop({
    doc,
    intervalMs: 60_000,
    shouldRefresh,
    onRefresh() {
      refreshes++;
    },
    setIntervalFn(fn, ms) {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearIntervalFn(id) {
      intervals.delete(id);
    },
  });

  return {
    doc,
    loop,
    intervals,
    get refreshes() {
      return refreshes;
    },
    tickAll() {
      for (const { fn } of [...intervals.values()]) fn();
    },
  };
}

test("visible tab refreshes on the regular interval", () => {
  const h = createHarness({ hidden: false });
  assert.equal(h.intervals.size, 1);
  assert.equal([...h.intervals.values()][0].ms, 60_000);
  assert.equal(h.refreshes, 0);

  h.tickAll();
  h.tickAll();
  assert.equal(h.refreshes, 2);
});

test("hiding the tab stops the timer and avoids fetches while hidden", () => {
  const h = createHarness({ hidden: false });
  h.tickAll();
  assert.equal(h.refreshes, 1);

  h.doc.emitVisibility(true);
  assert.equal(h.intervals.size, 0);

  h.tickAll();
  assert.equal(h.refreshes, 1);
});

test("returning to the tab fetches once immediately and restarts the timer", () => {
  const h = createHarness({ hidden: false });
  const initialTimerId = [...h.intervals.keys()][0];

  h.doc.emitVisibility(true);
  assert.equal(h.intervals.size, 0);
  assert.equal(h.refreshes, 0);

  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 1);
  assert.equal(h.intervals.size, 1);
  assert.notEqual([...h.intervals.keys()][0], initialTimerId);

  h.tickAll();
  assert.equal(h.refreshes, 2);
});

test("a stale timer firing right as the tab returns does not fetch twice", () => {
  const h = createHarness({ hidden: false });
  const staleCallback = [...h.intervals.values()][0].fn;

  h.doc.emitVisibility(true);
  h.doc.hidden = false;
  // Simulate a queued timer callback running before visibilitychange is handled.
  staleCallback();
  assert.equal(h.refreshes, 0);

  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 1);
});

test("repeated visible events do not trigger extra fetches", () => {
  const h = createHarness({ hidden: false });
  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 0);

  h.doc.emitVisibility(true);
  h.doc.emitVisibility(false);
  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 1);
});

test("starting in a background tab waits until visible before scheduling or fetching", () => {
  const h = createHarness({ hidden: true });
  assert.equal(h.intervals.size, 0);
  assert.equal(h.refreshes, 0);

  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 1);
  assert.equal(h.intervals.size, 1);
});

test("shouldRefresh gates both interval ticks and return-to-view fetches", () => {
  let active = false;
  const h = createHarness({ hidden: false, shouldRefresh: () => active });

  h.tickAll();
  h.doc.emitVisibility(true);
  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 0);

  active = true;
  h.tickAll();
  assert.equal(h.refreshes, 1);

  h.doc.emitVisibility(true);
  h.doc.emitVisibility(false);
  assert.equal(h.refreshes, 2);
});

test("stop clears the interval and removes the visibilitychange listener", () => {
  const h = createHarness({ hidden: false });
  assert.equal(h.doc.listenerCount("visibilitychange"), 1);
  assert.equal(h.intervals.size, 1);

  h.loop.stop();
  assert.equal(h.doc.listenerCount("visibilitychange"), 0);
  assert.equal(h.intervals.size, 0);
});
