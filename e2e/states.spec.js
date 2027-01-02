import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { rankBoard } from "../js/rank.js";

const { contributors } = JSON.parse(
  readFileSync(new URL("../mock/snapshot.json", import.meta.url), "utf8"),
);
const overall = rankBoard(contributors, "all");
const firstYears = rankBoard(contributors, "first");

let pageErrors;

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  // Only the page itself is under test, so the web fonts are left out.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
});

// A script error can leave a page that still looks right, so every test checks for one.
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

async function open(page, path, now = "2026-12-28T13:15:00Z") {
  await page.clock.install({ time: new Date(now) });
  await page.goto(path);
}

async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, help, nodes }) => ({
      id,
      help,
      elements: nodes.map(({ target }) => target.join()),
    }));
  expect(serious).toEqual([]);
}

const rows = (page) => page.locator("#rows tr");
const status = (page) => page.locator("#status");

test("counts down before the sprint", async ({ page }) => {
  await open(page, "/?phase=before", "2026-12-12T22:29:30+05:30");

  await expect(page.getByText("Leaderboard goes live in")).toBeVisible();
  await expect(page.locator("#clock > div")).toHaveText([
    "02days",
    "01hours",
    "30minutes",
    /^(30|29|28)seconds$/,
  ]);
  await expect(page.locator("#countdownText")).toHaveText("Starts in 2 days, 1 hour, 30 minutes");
  await page.clock.runFor(60_000);
  await expect(page.locator("#clock > div").nth(2)).toHaveText("29minutes");

  await expect(page.getByRole("tablist")).toBeHidden();
  await expect(page.getByRole("table")).toBeHidden();
  await expectAccessible(page);
});

test("shows the live standings on both tabs", async ({ page }) => {
  await open(page, "/");

  await expect(status(page)).toContainText("Updated 5 minutes ago");
  await expect(page.locator("#endCountdown")).toHaveText("Ends in 18 days, 5 hours");
  await expect(rows(page).first()).toContainText(overall[0].handle);
  await expect(rows(page).first()).toContainText(String(overall[0].points));
  await expect(page.getByRole("tab", { name: "Overall" })).toHaveAttribute("aria-selected", "true");
  await expectAccessible(page);

  await page.getByRole("tab", { name: "1st year" }).click();
  await expect(page.getByRole("tab", { name: "1st year" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page).toHaveURL(/#first-year$/);
  await expect(rows(page).locator("a")).toHaveText(
    firstYears.slice(0, await rows(page).count()).map(({ handle }) => handle),
  );
  await expect(rows(page).getByText("2nd", { exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("lists everyone without a rank when nobody has points", async ({ page }) => {
  await open(page, "/?mock=empty");

  await expect(rows(page).first()).toBeVisible();
  await expect(rows(page).locator(".rank-number").filter({ hasNotText: "–" })).toHaveCount(0);
  await expect(rows(page).locator(".points").filter({ hasNotText: /^0$/ })).toHaveCount(0);
  await expect(page.locator('[data-total="points"]')).toHaveText("0");
  await expect(page.locator("#podium")).toBeHidden();
  await expectAccessible(page);
});

test("shows the final standings with a podium", async ({ page }) => {
  await open(page, "/?phase=over", "2027-01-20T12:00:00Z");

  await expect(status(page)).toContainText("Final standings");
  await expect(page.locator("#podium li a")).toHaveText(
    overall.slice(0, 3).map(({ handle }) => handle),
  );
  await expect(rows(page).first()).toContainText(overall[3].handle);
  await expect(page.locator("#endCountdown")).toBeHidden();
  await expectAccessible(page);
});

test("fits the width of the screen", async ({ page }, { project }) => {
  await open(page, "/");
  await expect(rows(page).first()).toContainText(overall[0].handle);

  const onPhone = project.name === "phone";
  await expect(page.getByRole("columnheader", { name: "Year" })).toBeVisible({ visible: !onPhone });
  const details = rows(page).first().locator(".phone-details");
  await expect(details).toBeVisible({ visible: onPhone });
  await expect(details).toContainText(`${overall[0].year}Y`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

// Only the live host loads real standings, so it's served here from the local server. The sprint
// is over and this browser already holds the final standings from an earlier visit.
async function openSavedFinal(page, baseURL, { hidden = false, failing = false } = {}) {
  const live = "https://mergefest.channeli.in";
  const snapshot = JSON.parse(
    readFileSync(new URL("../mock/snapshot.json", import.meta.url), "utf8"),
  );
  const body = JSON.stringify({ ...snapshot, final: true });
  const server = { requests: 0, failing };

  await page.route(`${live}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname === "/final.json" || pathname === "/snapshot.json") {
      server.requests += 1;
      return server.failing ? route.abort() : route.fulfill({ body });
    }
    return route.fulfill({ response: await route.fetch({ url: baseURL + pathname + search }) });
  });
  await page.addInitScript(
    ({ body, hidden }) => {
      localStorage.setItem("mergefest.standings.live", body);
      let isHidden = hidden;
      Object.defineProperty(document, "hidden", { get: () => isHidden });
      window.showTab = () => {
        isHidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
      };
    },
    { body, hidden },
  );
  await open(page, `${live}/`, "2027-01-20T12:00:00+05:30");
  return server;
}

test("loads the final standings when a background tab is first shown", async ({
  page,
  baseURL,
}) => {
  const server = await openSavedFinal(page, baseURL, { hidden: true });
  await expect(status(page)).toContainText("Refreshing");
  await page.clock.runFor(120_000);
  expect(server.requests).toBe(0);

  await page.evaluate(() => window.showTab());
  await expect(status(page)).toContainText("Final standings");
  await expect(status(page)).not.toContainText("Refreshing");
  await page.clock.runFor(120_000);
  expect(server.requests).toBe(1);
});

test("retries the final standings after the first request fails", async ({ page, baseURL }) => {
  const server = await openSavedFinal(page, baseURL, { failing: true });
  // final.json, then the fallback to snapshot.json
  await expect.poll(() => server.requests).toBe(2);

  server.failing = false;
  await page.clock.runFor(60_000);
  await expect(status(page)).toContainText("Final standings");
  await expect(status(page)).not.toContainText("Refreshing");
  await page.clock.runFor(120_000);
  expect(server.requests).toBe(3);
});

test("repository tabs support keyboard navigation", async ({ page }) => {
  await open(page, "/#/repos/demo-calendar");

  const tabs = page.getByRole("tablist", {
    name: "Repository board",
  });

  const overallTab = tabs.getByRole("tab", { name: "Overall" });
  const firstTab = tabs.getByRole("tab", { name: "1st year" });
  const search = page.locator("#repoSearchInput");

  await overallTab.focus();

  // Right arrow
  await page.keyboard.press("ArrowRight");
  await expect(firstTab).toBeFocused();
  await expect(firstTab).toHaveAttribute("aria-selected", "true");

  // Right arrow wraparound
  await page.keyboard.press("ArrowRight");
  await expect(overallTab).toBeFocused();

  // Left arrow wraparound
  await page.keyboard.press("ArrowLeft");
  await expect(firstTab).toBeFocused();

  // Home and End
  await page.keyboard.press("Home");
  await expect(overallTab).toBeFocused();

  await page.keyboard.press("End");
  await expect(firstTab).toBeFocused();

  // Check Tab order
  await expect(firstTab).toHaveAttribute("tabindex", "0");
  await expect(overallTab).toHaveAttribute("tabindex", "-1");

  await page.keyboard.press("Home");
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(overallTab).toBeFocused();

  // Check accessibility
  await expect(overallTab).toHaveAttribute("aria-controls", "reposTable");
  await expect(page.locator("#reposTable")).toHaveAttribute("aria-labelledby", "repo-tab-all");
});
