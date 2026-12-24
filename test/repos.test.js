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

function createFakeDom() {
  const listeners = new Map();
  let focused = null;

  function makeElement(tag, attrs = {}) {
    const attributes = new Map(Object.entries(attrs));
    const el = {
      tagName: tag.toUpperCase(),
      dataset: {},
      value: attributes.get("value") ?? "",
      href: attributes.get("href") ?? "",
      textContent: "",
      innerHTML: "",
      getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
      setAttribute: (name, val) => attributes.set(name, String(val)),
      removeAttribute: (name) => attributes.delete(name),
      hasAttribute: (name) => attributes.has(name),
      focus() {
        focused = el;
      },
      closest(selector) {
        if (selector === "#repoSearchInput" && attributes.get("id") === "repoSearchInput")
          return el;
        if (selector === "[data-repo-board]" && "repoBoard" in el.dataset) return el;
        return null;
      },
    };
    for (const [k, v] of attributes) {
      if (k.startsWith("data-")) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        el.dataset[camel] = v;
      }
    }
    return el;
  }

  let pills = [];
  let tabs = [];
  let searchInput = null;
  let externalLink = null;
  let tableDiv = null;
  let lastHtml = "";

  const container = {
    innerHTML: "",
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    dispatch(type, target) {
      listeners.get(type)?.({ target });
    },
    querySelector(selector) {
      if (selector === "#reposTable") return tableDiv;
      if (selector === "#repoExternalLink") return externalLink;
      if (selector === "#repoSearchInput") return searchInput;
      if (selector === "#repoPills") {
        if (!tableDiv) return null;
        return {
          set innerHTML(html) {
            pills = [...html.matchAll(/<a\b([^>]*)>/g)].map((m) => {
              const attrs = {};
              for (const am of m[1].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) {
                attrs[am[1]] = am[2];
              }
              return makeElement("a", attrs);
            });
          },
          querySelectorAll: () => pills,
        };
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "[data-repo-board]") return tabs;
      return [];
    },
  };

  Object.defineProperty(container, "innerHTML", {
    get: () => lastHtml,
    set(html) {
      lastHtml = html;
      if (html.includes('id="reposTable"')) {
        externalLink = makeElement("a", { id: "repoExternalLink" });
        searchInput = makeElement("input", { id: "repoSearchInput", type: "search" });
        tabs = [
          makeElement("button", { type: "button", role: "tab", "data-repo-board": "all" }),
          makeElement("button", { type: "button", role: "tab", "data-repo-board": "first" }),
        ];
        tableDiv = makeElement("div", { id: "reposTable" });
      } else {
        externalLink = null;
        searchInput = null;
        tabs = [];
        tableDiv = null;
        pills = [];
      }
    },
  });

  return {
    container,
    getFocused: () => focused,
    getPills: () => pills,
    getTabs: () => tabs,
    getSearchInput: () => searchInput,
    getTableDiv: () => tableDiv,
    getShellHtml: () => lastHtml,
  };
}

test("keeps search input, pills, and tabs mounted across live refreshes and preserves focus", async () => {
  const { createReposController } = await import("../js/repos.js");
  const dom = createFakeDom();
  const routes = [];
  const ctrl = createReposController({
    container: dom.container,
    escape: (s) => String(s),
    row: (c) => `<tr><td>${c.handle}</td></tr>`,
    filterByHandle,
    isMobile: () => false,
    onRouteChange: (r) => routes.push(r),
  });

  // Unknown/empty hash defaults to top repository
  ctrl.render(sampleSnapshot, "UNKNOWN-REPO");
  assert.equal(routes.at(-1), "#/repos/mergefest-markday");

  const initialInput = dom.getSearchInput();
  const initialTabs = dom.getTabs();
  const initialPills = dom.getPills();
  assert.ok(initialInput);
  assert.equal(initialPills.length, 3);

  // Pill links have no role="tab", role="tablist", or aria-selected, and only selected has aria-current="page"
  assert.equal(dom.getShellHtml().includes('id="repoPills" aria-label="Repositories"'), true);
  assert.equal(dom.getShellHtml().includes('id="repoPills" role="tablist"'), false);
  for (const pill of initialPills) {
    assert.equal(pill.getAttribute("role"), null);
    assert.equal(pill.getAttribute("aria-selected"), null);
  }
  assert.equal(initialPills[0].getAttribute("aria-current"), "page");
  assert.equal(initialPills[1].getAttribute("aria-current"), null);

  // User types "kaaa" into search input and a live refresh runs mid-typing
  initialInput.focus();
  initialInput.value = "kaaa";
  dom.container.dispatch("input", initialInput);
  ctrl.render(sampleSnapshot, "mergefest-markday");

  assert.equal(dom.getSearchInput(), initialInput);
  assert.equal(dom.getFocused(), initialInput);
  assert.equal(dom.getSearchInput().value, "kaaa");
  assert.equal(
    dom.getTableDiv().innerHTML,
    '<p class="message">No contributors matching "kaaa" in mergefest-markday.</p>',
  );

  // Clearing search and clicking "1st year" tab keeps focus on the clicked tab and updates aria-selected in place
  ctrl.clearSearch();
  const firstYearTab = initialTabs[1];
  firstYearTab.focus();
  dom.container.dispatch("click", firstYearTab);
  assert.equal(dom.getFocused(), firstYearTab);
  assert.equal(dom.getTabs()[0].getAttribute("aria-selected"), "false");
  assert.equal(dom.getTabs()[1].getAttribute("aria-selected"), "true");
  assert.equal(dom.getTableDiv().innerHTML.includes("alice"), true);
  assert.equal(dom.getTableDiv().innerHTML.includes("bob"), false);

  // Switching to another repository pill updates aria-current="page" without recreating pill nodes
  const secondPill = initialPills[1];
  secondPill.focus();
  ctrl.render(sampleSnapshot, "mergefest-pdf-toolkit");
  assert.equal(dom.getFocused(), secondPill);
  assert.equal(dom.getPills()[0], initialPills[0]);
  assert.equal(dom.getPills()[0].getAttribute("aria-current"), null);
  assert.equal(dom.getPills()[1].getAttribute("aria-current"), "page");
});

test("renders empty state cleanly when snapshot has no merged pull requests", async () => {
  const { createReposController } = await import("../js/repos.js");
  const dom = createFakeDom();
  const ctrl = createReposController({
    container: dom.container,
    escape: (s) => String(s),
    row: (c) => `<tr><td>${c.handle}</td></tr>`,
    filterByHandle,
    isMobile: () => true,
  });

  ctrl.render({ contributors: [], events: [] }, "");
  assert.equal(
    dom.container.innerHTML,
    '<p class="message">No merged pull requests across repositories yet.</p>',
  );
});
