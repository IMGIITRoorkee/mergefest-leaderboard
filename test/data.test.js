import assert from "node:assert/strict";
import test from "node:test";
import { config } from "../js/config.js";
import {
  cacheKey,
  isStale,
  parseCachedStandings,
  pickSource,
  readCachedStandings,
  SNAPSHOT_VERSION,
  writeCachedStandings,
} from "../js/data.js";

test("local runs and the published copy use mock data", () => {
  assert.deepEqual(pickSource("localhost", ""), {
    mock: true,
    url: "mock/snapshot.json",
    phase: "live",
  });
  assert.deepEqual(pickSource("someone.github.io", "?mock=empty&phase=before"), {
    mock: true,
    url: "mock/empty.json",
    phase: "before",
  });
});

test("unknown mock names fall back to the full mock", () => {
  assert.equal(pickSource("localhost", "?mock=../../secret").url, "mock/snapshot.json");
  assert.equal(pickSource("localhost", "?mock=toString").url, "mock/snapshot.json");
});

test("the live site always loads real data, whatever the URL says", () => {
  config.liveHosts.push("mergefest.test");
  try {
    assert.deepEqual(pickSource("mergefest.test", "?mock=full&phase=over"), { mock: false });
  } finally {
    config.liveHosts.pop();
  }
});

test("both mock files have the same shape as the bot's data", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of ["mock/snapshot.json", "mock/empty.json"]) {
    const data = JSON.parse(await readFile(file, "utf8"));
    assert.equal(data.version, 1, file);
    assert.ok(Array.isArray(data.contributors) && data.contributors.length > 0, file);
    for (const c of data.contributors) {
      assert.deepEqual(Object.keys(c).sort(), [
        "handle",
        "lastPointsAt",
        "points",
        "solved",
        "year",
      ]);
    }
  }
});

test("isStale only warns when live and snapshot is more than 30 minutes old", () => {
  const base = Date.parse("2026-12-15T12:00:00.000Z");
  assert.equal(isStale(base, "live", base + 10 * 60_000), false);
  assert.equal(isStale(base, "live", base + 30 * 60_000), false);
  assert.equal(isStale(base, "live", base + 30 * 60_000 + 1), true);
  assert.equal(isStale(base, "before", base + 60 * 60_000), false);
  assert.equal(isStale(base, "over", base + 60 * 60_000), false);
  assert.equal(isStale(null, "live", base), false);
});

test("cacheKey separates live and mock sources", () => {
  assert.equal(cacheKey({ mock: false }), "mergefest.standings.live");
  assert.equal(
    cacheKey({ mock: true, url: "mock/snapshot.json" }),
    "mergefest.standings.mock/snapshot.json",
  );
  assert.equal(
    cacheKey({ mock: true, url: "mock/empty.json" }),
    "mergefest.standings.mock/empty.json",
  );
});

test("parseCachedStandings ignores broken JSON, wrong versions, and invalid shapes", () => {
  const valid = {
    version: SNAPSHOT_VERSION,
    generatedAt: "2026-12-28T13:10:00.000Z",
    contributors: [{ handle: "riya_k", year: 1, points: 30 }],
    events: [],
  };
  assert.deepEqual(parseCachedStandings(JSON.stringify(valid)), valid);

  assert.equal(parseCachedStandings(null), null);
  assert.equal(parseCachedStandings(""), null);
  assert.equal(parseCachedStandings("{not-json"), null);
  assert.equal(parseCachedStandings("[]"), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, version: 0 })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, version: 2 })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, version: "1" })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ contributors: valid.contributors })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, contributors: "bad" })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, contributors: [{}] })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, events: {} })), null);
  assert.equal(parseCachedStandings(JSON.stringify({ ...valid, events: [null] })), null);
});

test("readCachedStandings and writeCachedStandings handle storage round-trips and errors safely", () => {
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const sample = {
    version: SNAPSHOT_VERSION,
    generatedAt: "2026-12-28T13:10:00.000Z",
    contributors: [{ handle: "riya_k", year: 1, points: 30 }],
  };

  assert.equal(readCachedStandings("k", storage), null);
  assert.equal(writeCachedStandings("k", sample, storage), true);
  assert.deepEqual(readCachedStandings("k", storage), sample);

  // Broken value in storage is ignored without throwing
  store.set("k", "{broken");
  assert.equal(readCachedStandings("k", storage), null);

  // Storage throwing errors is handled gracefully
  const failingStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
  };
  assert.equal(readCachedStandings("k", failingStorage), null);
  assert.equal(writeCachedStandings("k", sample, failingStorage), false);
});
