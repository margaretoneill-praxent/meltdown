/**
 * The payoff chart code is fetched at the first Calculate, not on first load
 * (Req 3.6, 1.1, 1.4; review finding W3). Against the Vite dev server the
 * chart chunk is the Recharts dependency and the PayoffChart module, so those
 * are the script requests this spec watches for.
 */
import { expect, test } from "@playwright/test";
import {
  BASE,
  calculate,
  fillExtra,
  fillShared,
  formatMonthYear,
  expectedResult,
} from "./helpers";

const CHART_CODE = /recharts|PayoffChart|payoff-chart/i;

test("first load does not request the chart code, and Calculate does (Req 3.6, 1.1, 1.4)", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (req.resourceType() === "script" || /\.(m?js|tsx?)$/.test(path)) {
      scripts.push(path);
    }
  });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Calculate" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((p) => CHART_CODE.test(p))).toEqual([]);

  await fillShared(page, BASE);
  await fillExtra(page, 200);
  await calculate(page);

  const slot = page.getByTestId("results-visuals-slot");
  const table = slot.getByRole("table", {
    name: /baseline schedule versus accelerated/i,
  });
  await expect(table).toBeAttached();
  await expect(slot.locator("figure.meltdown-payoff-chart svg")).toBeVisible();
  expect(scripts.filter((p) => CHART_CODE.test(p)).length).toBeGreaterThan(0);

  // The yeti, figures, and accessible yearly table are all there once loaded.
  await expect(slot.getByRole("img", { name: /yeti/i })).toBeVisible();
  const expected = expectedResult(BASE, "extra", 200);
  await expect(page.getByTestId("payoff-date")).toHaveText(
    `Payoff: ${formatMonthYear(expected.payoffMonth, expected.payoffYear)}`,
  );
  await expect(table.getByRole("rowheader").first()).toHaveText("2025");
  await expect(page.getByTestId("chart-fallback")).toHaveCount(0);
});
