import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const axeScript = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.addInitScript({ path: axeScript });
  // Mock standings and all assets needed by the test are local. Use fallback fonts in CI.
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
});

async function expectAccessible(page) {
  const violations = await page.evaluate(async () => {
    const { violations } = await window.axe.run();
    return violations
      .filter(({ impact }) => impact === "serious" || impact === "critical")
      .map(({ id, impact, nodes }) => ({
        id,
        impact,
        elements: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      }));
  });
  expect(violations, "Serious or critical accessibility violations").toEqual([]);
}

test("shows a running countdown before the sprint", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:00:00+05:30"));
  await page.goto("/?phase=before");

  await expect(page.getByText("Leaderboard goes live in")).toBeVisible();
  await expect(page.locator("#clock b")).toHaveText(["00", "11", "00", "00"]);
  await expect(page.getByRole("tablist", { name: "Board" })).toBeHidden();
  await expect(page.getByRole("table")).toBeHidden();
  await expectAccessible(page);
});

test("renders live standings on the overall and first-year boards", async ({ page }) => {
  await page.goto("/?phase=live");

  const overall = page.getByRole("tab", { name: "Overall" });
  const firstYear = page.getByRole("tab", { name: "1st year" });
  const rows = page.getByRole("table").getByRole("row");
  await expect(overall).toHaveAttribute("aria-selected", "true");
  await expect(rows.nth(1)).toContainText("zoya_u");
  await expect(rows.nth(2)).toContainText("tara_2y");
  await expectAccessible(page);

  await firstYear.click();
  await expect(firstYear).toHaveAttribute("aria-selected", "true");
  await expect(overall).toHaveAttribute("aria-selected", "false");
  await expect(rows.nth(2)).toContainText("pooja_s");
  await expect(page.getByRole("cell", { name: "2nd", exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("lists registered contributors without ranks before anyone earns points", async ({ page }) => {
  await page.goto("/?mock=empty");

  await expect(page.locator("[data-total='points']")).toHaveText("0");
  const firstRow = page.getByRole("table").getByRole("row").nth(1);
  await expect(firstRow).toContainText("aarav_s");
  await expect(firstRow.getByRole("cell").first()).toHaveText("–");
  await expect(page.getByRole("list", { name: "Top contributors" })).toBeHidden();
  await expectAccessible(page);
});

test("shows final standings and moves the top three to the podium", async ({ page }) => {
  await page.goto("/?phase=over");

  await expect(page.getByText(/^Final standings\./)).toBeVisible();
  const podium = page.getByRole("list", { name: "Top contributors" });
  await expect(podium.getByRole("listitem")).toHaveCount(3);
  await expect(podium.getByRole("listitem").first()).toContainText("zoya_u");
  await expect(page.getByRole("table").getByRole("row").nth(1)).toContainText("pooja_s");
  await expectAccessible(page);
});

test("keeps search usable at a 360 pixel viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/?phase=live");

  const search = page.getByRole("searchbox", { name: "Search by handle" });
  await expect(search).toBeVisible();
  await expect(page.getByRole("link", { name: "MergeFest 2026 home" })).toBeVisible();
  await search.fill("zoya");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("cell", { name: "zoya_u" })).toBeVisible();
  const fitsViewport = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fitsViewport).toBe(true);
  await expectAccessible(page);
});
