import assert from "node:assert/strict";
import test from "node:test";
import { filterByHandle } from "../js/rank.js";
import { listRepositories, parseRepoRoute, rankRepoBoard, repoRoute } from "../js/repos.js";

const sampleSnapshot = {
  contributors: [
    { handle: "alice", year: 1, points: 90, solved: { easy: 0, medium: 3, hard: 0 } },
    { handle: "bob", year: 2, points: 90, solved: { easy: 0, medium: 1, hard: 1 } },
    { handle: "charlie", year: 1, points: 15, solved: { easy: 1, medium: 0, hard: 0 } },
    { handle: "zeroHero", year: 1, points: 0, solved: { easy: 0, medium: 0, hard: 0 } },
  ],
  events: [
    {
      type: "merged",
      repo: "mergefest-pdf-toolkit",
      handle: "bob",
      tier: "medium",
      points: 30,
      at: "2026-12-16T10:00:00Z",
    },
    {
      type: "merged",
      repo: "mergefest-pdf-toolkit",
      handle: "alice",
      tier: "medium",
      points: 30,
      at: "2026-12-17T10:00:00Z",
    },
    {
      type: "merged",
      repo: "mergefest-markday",
      handle: "alice",
      tier: "medium",
      points: 30,
      at: "2026-12-18T10:00:00Z",
    },
    {
      type: "merged",
      repo: "mergefest-markday",
      handle: "alice",
      tier: "medium",
      points: 30,
      at: "2026-12-19T10:00:00Z",
    },
    {
      type: "merged",
      repo: "mergefest-markday",
      handle: "bob",
      tier: "hard",
      points: 60,
      at: "2026-12-18T12:00:00Z",
    },
    {
      type: "merged",
      repo: "mergefest-naksha",
      handle: "charlie",
      tier: "easy",
      points: 15,
      at: "2026-12-16T08:00:00Z",
    },
    {
      type: "claimed",
      repo: "mergefest-naksha",
      handle: "zeroHero",
      tier: "easy",
      points: 0,
      at: "2026-12-16T09:00:00Z",
    },
  ],
};
test("repoRoute and parseRepoRoute round-trip repository hashes", () => {
  assert.equal(repoRoute(), "#/repos");
  assert.equal(repoRoute("mergefest-pdf-toolkit"), "#/repos/mergefest-pdf-toolkit");
  assert.equal(parseRepoRoute(""), null);
  assert.equal(parseRepoRoute("#first-year"), null);
  assert.equal(parseRepoRoute("#/u/alice"), null);
  assert.equal(parseRepoRoute("#/repos"), "");
  assert.equal(parseRepoRoute("#/repos/"), "");
  assert.equal(parseRepoRoute("#/repos/mergefest-pdf-toolkit"), "mergefest-pdf-toolkit");
});
test("listRepositories summarizes merged PRs, points, tiers, and unique contributors per repo", () => {
  const repos = listRepositories(sampleSnapshot);
  assert.deepEqual(repos, [
    {
      repo: "mergefest-markday",
      merged: 3,
      points: 120,
      easy: 0,
      medium: 2,
      hard: 1,
      contributors: 2,
    },
    {
      repo: "mergefest-pdf-toolkit",
      merged: 2,
      points: 60,
      easy: 0,
      medium: 2,
      hard: 0,
      contributors: 2,
    },
    {
      repo: "mergefest-naksha",
      merged: 1,
      points: 15,
      easy: 1,
      medium: 0,
      hard: 0,
      contributors: 1,
    },
  ]);
});
test("rankRepoBoard recalculates points, solved counts, tie-breakers, and hides 0-point contributors", () => {
  const markdayAll = rankRepoBoard(sampleSnapshot, "mergefest-markday", "all");
  // bob reached 60 pts at 12-18T12:00Z before alice reached 60 pts at 12-19T10:00Z
  assert.deepEqual(
    markdayAll.map((r) => ({ rank: r.rank, handle: r.handle, points: r.points, solved: r.solved })),
    [
      { rank: 1, handle: "bob", points: 60, solved: { easy: 0, medium: 0, hard: 1 } },
      { rank: 2, handle: "alice", points: 60, solved: { easy: 0, medium: 2, hard: 0 } },
    ],
  );
  // 1st year board filters out 2nd-year bob and promotes alice to #1
  const markdayFirst = rankRepoBoard(sampleSnapshot, "mergefest-markday", "first");
  assert.deepEqual(
    markdayFirst.map((r) => ({ rank: r.rank, handle: r.handle, points: r.points })),
    [{ rank: 1, handle: "alice", points: 60 }],
  );
  // Contributors with 0 points in naksha (alice, bob, zeroHero) are hidden
  const naksha = rankRepoBoard(sampleSnapshot, "mergefest-naksha", "all");
  assert.deepEqual(
    naksha.map((r) => r.handle),
    ["charlie"],
  );
  assert.deepEqual(filterByHandle(naksha, "ali"), []);
});

test("handles case-insensitive handles, multiple PRs, unknown repos, and encoded routes", () => {
  assert.equal(parseRepoRoute("#/repos/.github"), ".github");
  assert.equal(parseRepoRoute("#/repos/%E0%A4%A"), "%E0%A4%A");
  assert.deepEqual(listRepositories(null), []);
  assert.deepEqual(rankRepoBoard(sampleSnapshot, "non-existent-repo", "all"), []);

  const mixedSnapshot = {
    contributors: [
      { handle: "Alice", year: 1, points: 45, solved: { easy: 1, medium: 1, hard: 0 } },
    ],
    events: [
      {
        type: "merged",
        repo: "mergefest-nostr",
        handle: "alice",
        tier: "easy",
        points: 15,
        at: "2026-12-16T08:00:00Z",
      },
      {
        type: "merged",
        repo: "mergefest-nostr",
        handle: "ALICE",
        tier: "medium",
        points: 30,
        at: "2026-12-17T09:00:00Z",
      },
      {
        type: "merged",
        repo: "mergefest-nostr",
        handle: "guestDev",
        tier: "hard",
        points: 45,
        at: "2026-12-17T07:00:00Z",
      },
      {
        type: "merged",
        repo: "mergefest-nostr",
        handle: "zeroPts",
        tier: "easy",
        points: 0,
        at: "2026-12-16T06:00:00Z",
      },
    ],
  };

  const overall = rankRepoBoard(mixedSnapshot, "mergefest-nostr", "all");
  assert.deepEqual(
    overall.map((r) => ({
      rank: r.rank,
      handle: r.handle,
      points: r.points,
      lastPointsAt: r.lastPointsAt,
    })),
    [
      { rank: 1, handle: "guestDev", points: 45, lastPointsAt: "2026-12-17T07:00:00Z" },
      { rank: 2, handle: "Alice", points: 45, lastPointsAt: "2026-12-17T09:00:00Z" },
    ],
  );

  // guestDev has unknown year (0), so 1st-year board keeps only Alice
  const firstYear = rankRepoBoard(mixedSnapshot, "mergefest-nostr", "first");
  assert.deepEqual(
    firstYear.map((r) => r.handle),
    ["Alice"],
  );
});
