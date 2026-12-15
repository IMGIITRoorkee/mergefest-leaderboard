import assert from "node:assert/strict";
import test from "node:test";
import { filterByHandle, podiumPlaces, rankBoard } from "../js/rank.js";

const person = (handle, year, points, lastPointsAt = null) => ({
  handle,
  year,
  points,
  lastPointsAt,
  solved: { easy: 0, medium: 0, hard: 0 },
});

test("more points ranks higher", () => {
  const rows = rankBoard(
    [person("a", 1, 15, "2026-12-16"), person("b", 2, 60, "2026-12-17")],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [
      [1, "b"],
      [2, "a"],
    ],
  );
});

test("a tie goes to whoever got there first", () => {
  const rows = rankBoard(
    [person("late", 1, 30, "2026-12-20T10:00:00Z"), person("early", 1, 30, "2026-12-18T10:00:00Z")],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => r.handle),
    ["early", "late"],
  );
});

test("people without points are listed last, without a rank", () => {
  const rows = rankBoard(
    [person("zed", 1, 0), person("a", 1, 15, "2026-12-16"), person("bob", 2, 0)],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [
      [1, "a"],
      [null, "bob"],
      [null, "zed"],
    ],
  );
});

test("the 1st-year board ranks 1st years among themselves", () => {
  const rows = rankBoard(
    [person("senior", 2, 90, "2026-12-16"), person("fresher", 1, 30, "2026-12-17")],
    "first",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [[1, "fresher"]],
  );
});

test("bad numbers in the data count as zero", () => {
  const [row] = rankBoard([{ handle: "a", year: "1", points: "45", solved: { easy: "x" } }], "all");
  assert.equal(row.points, 45);
  assert.deepEqual(row.solved, { easy: 0, medium: 0, hard: 0 });
});
test("search matches part of a handle regardless of case and keeps ranks", () => {
  const ranked = rankBoard(
    [
      person("alice", 2, 90, "2026-12-16"),
      person("bob", 1, 60, "2026-12-17"),
      person("Riya_K", 2, 30, "2026-12-18"),
    ],
    "all",
  );
  assert.deepEqual(
    filterByHandle(ranked, "  riya ").map((r) => [r.rank, r.handle]),
    [[3, "Riya_K"]],
  );
  assert.equal(filterByHandle(ranked, "").length, 3);
  assert.deepEqual(filterByHandle(ranked, "nobody"), []);
});

test("search works on the 1st-year board and keeps unranked people unranked", () => {
  const ranked = rankBoard(
    [
      person("senior", 2, 90, "2026-12-16"),
      person("fresher1", 1, 45, "2026-12-17"),
      person("fresher2", 1, 30, "2026-12-18"),
      person("fresher_zero", 1, 0),
    ],
    "first",
  );
  assert.deepEqual(
    filterByHandle(ranked, "fresher2").map((r) => [r.rank, r.handle]),
    [[2, "fresher2"]],
  );
  assert.deepEqual(
    filterByHandle(ranked, "zero").map((r) => [r.rank, r.handle]),
    [[null, "fresher_zero"]],
  );
});

test("the podium follows the selected board's tie-break at third place", () => {
  const people = [
    person("senior", 2, 90),
    person("first", 1, 60),
    person("late", 1, 30, "2026-12-20"),
    person("early", 1, 30, "2026-12-18"),
  ];
  const winners = (board) => podiumPlaces(rankBoard(people, board)).map((c) => c.handle);
  assert.deepEqual(winners("all"), ["senior", "first", "early"]);
  assert.deepEqual(winners("first"), ["first", "early", "late"]);
});

test("the podium only includes ranked contributors", () => {
  const people = [person("a", 1, 0), person("b", 2, 15)];
  const rows = rankBoard(people, "all");
  assert.deepEqual(podiumPlaces(rows), [rows[0]]);
  assert.deepEqual(podiumPlaces(rankBoard(people, "first")), []);
  assert.deepEqual(podiumPlaces([]), []);
});
