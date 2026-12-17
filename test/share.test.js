import assert from "node:assert/strict";
import test from "node:test";
import { rankBoard } from "../js/rank.js";
import { findContributorProfile } from "../js/profile.js";
import {
  boardsFor,
  cardFileName,
  findPerson,
  fitText,
  formatCardDate,
  shareCardText,
} from "../js/share.js";

const person = (handle, year, points, solved = { easy: 0, medium: 0, hard: 0 }) => ({
  handle,
  year,
  points,
  lastPointsAt: points ? "2026-12-20T10:00:00.000Z" : null,
  solved,
});

test("the card shows rank, points and issues from the board", () => {
  const [first] = rankBoard([person("riya_k", 1, 90, { easy: 2, medium: 2, hard: 0 })], "all");
  const text = shareCardText(first, { board: "all", generatedAt: "2026-12-28T13:10:00.000Z" });
  assert.equal(text.handle, "riya_k");
  assert.equal(text.rank, "#1");
  assert.equal(text.points, "90 points");
  assert.equal(text.issues, "4 issues solved");
  assert.deepEqual(text.tiers, [
    ["Easy", 2],
    ["Medium", 2],
    ["Hard", 0],
  ]);
  assert.equal(text.board, "Overall board");
  assert.equal(text.stamp, "Live standings · 28 Dec 2026");
});

test("the card uses the rank on the board being shown", () => {
  const people = [person("second_year", 2, 120), person("first_year", 1, 60)];
  const overall = findPerson(rankBoard(people, "all"), "first_year");
  const first = findPerson(rankBoard(people, "first"), "first_year");
  assert.equal(shareCardText(overall, { board: "all" }).rank, "#2");
  assert.equal(shareCardText(first, { board: "first" }).rank, "#1");
  assert.equal(shareCardText(first, { board: "first" }).board, "1st-year board");
});

test("final standings are labelled as final", () => {
  const [p] = rankBoard([person("a_b", 1, 15)], "all");
  assert.equal(
    shareCardText(p, { final: true, generatedAt: "2027-01-15T19:30:00Z" }).stamp,
    "Final standings",
  );
});

test("people on 0 points aren't given a rank", () => {
  const [p] = rankBoard([person("new_kid", 1, 0)], "all");
  const text = shareCardText(p, {});
  assert.equal(text.rank, null);
  assert.equal(text.place, "Not ranked yet");
  assert.equal(text.points, "0 points");
  assert.equal(text.issues, "0 issues solved");
});

test("singulars and ordinals read correctly", () => {
  const text = shareCardText({ handle: "x", rank: 1, points: 1, solved: { easy: 1 } }, {});
  assert.equal(text.points, "1 point");
  assert.equal(text.issues, "1 issue solved");
  const place = (rank) => shareCardText({ handle: "x", rank, points: 15, solved: {} }, {}).place;
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(place), [
    "1st place",
    "2nd place",
    "3rd place",
    "4th place",
    "11th place",
    "12th place",
    "13th place",
    "21st place",
    "22nd place",
    "101st place",
    "111th place",
  ]);
});

test("the top three get the podium colours", () => {
  const medal = (rank) => shareCardText({ handle: "x", rank, points: 15, solved: {} }, {}).medal;
  assert.deepEqual([1, 2, 3].map(medal), ["#f7d070", "#ced9e9", "#efad83"]);
  assert.equal(medal(4), medal(1));
});

test("dates are shown in IST", () => {
  // 20:00 UTC on 31 Dec is already 1 Jan in India
  assert.equal(formatCardDate("2026-12-31T20:00:00.000Z"), "1 Jan 2027");
  assert.equal(formatCardDate("not a date"), "");
});

test("a handle is found whatever its case, with or without @", () => {
  const people = rankBoard([person("Riya_K", 1, 30), person("riya", 1, 15)], "all");
  assert.equal(findPerson(people, "riya_k").handle, "Riya_K");
  assert.equal(findPerson(people, "  @RIYA ").handle, "riya");
  assert.equal(findPerson(people, "riy"), null);
  assert.equal(findPerson(people, ""), null);
});

// A fake font where every character is `size` / 2 wide
const measure = (text, size) => (text.length * size) / 2;

test("text that fits keeps the largest size", () => {
  assert.deepEqual(fitText(measure, "@short", 1000, 56, 30), { text: "@short", size: 56 });
});

test("long text shrinks before it's cut", () => {
  const fit = fitText(measure, "@" + "a".repeat(39), 904, 56, 30);
  assert.equal(fit.text, "@" + "a".repeat(39));
  assert.ok(fit.size < 56 && fit.size >= 30);
  assert.ok(measure(fit.text, fit.size) <= 904);
});

test("text too long even at the smallest size gets an ellipsis", () => {
  const fit = fitText(measure, "x".repeat(200), 300, 56, 30);
  assert.equal(fit.size, 30);
  assert.ok(fit.text.endsWith("…"));
  assert.ok(measure(fit.text, fit.size) <= 300);
});

test("the file name only uses safe characters", () => {
  assert.equal(cardFileName("riya-k"), "mergefest-2026-riya-k.png");
  assert.equal(cardFileName('a/../"b'), "mergefest-2026-ab.png");
});

test("only 1st years can pick a board", () => {
  assert.deepEqual(boardsFor(1), ["all", "first"]);
  assert.deepEqual(boardsFor(2), ["all"]);
});

test("the card shows the same ranks as the profile page", () => {
  const snapshot = {
    contributors: [
      person("second_year", 2, 120),
      person("first_year", 1, 60),
      person("another_first", 1, 30),
    ],
    events: [],
  };
  const profile = findContributorProfile(snapshot, "First_Year");
  const card = (board) =>
    shareCardText(findPerson(rankBoard(snapshot.contributors, board), "First_Year"), { board });
  assert.equal(card("all").rank, `#${profile.overallRank}`);
  assert.equal(card("first").rank, `#${profile.firstYearRank}`);
});
