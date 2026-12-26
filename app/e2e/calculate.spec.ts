/**
 * Calculate on both tools, tab state, invalid inputs, live region, chart
 * (Req 2.7, 3.5, 3.6, 3.10, 9.2, 9.3, 9.4, 10.3, 16.8).
 * Expected figures are computed by the engine in the test, not hard-coded.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  BASE,
  NO_HOME_VALUE,
  calculate,
  engineInputFor,
  expectedResult,
  fillExtra,
  fillLump,
  fillShared,
  formatFewerPayments,
  formatMonthYear,
  usd,
} from "./helpers";
import type { Scenario } from "./helpers";
import { buildSchedule } from "@meltdown/engine";

async function expectResults(
  page: Page,
  scenario: Scenario,
  tool: "extra" | "lump",
  amount: number,
) {
  const expected = expectedResult(scenario, tool, amount);
  await expect(page.getByTestId("interest-saved")).toHaveText(
    usd(expected.interestSavedPennies),
  );
  if (expected.pmiAvoidedPennies > 0) {
    await expect(page.getByTestId("pmi-avoided")).toHaveText(
      usd(expected.pmiAvoidedPennies),
    );
  } else {
    await expect(page.getByTestId("pmi-avoided")).toHaveCount(0);
  }
  await expect(page.getByTestId("fewer-payments")).toHaveText(
    formatFewerPayments(expected.fewerPayments),
  );
  await expect(page.getByTestId("payoff-date")).toHaveText(
    `Payoff: ${formatMonthYear(expected.payoffMonth, expected.payoffYear)}`,
  );
  return expected;
}

test("Extra Principal shows interest saved, PMI avoided, fewer payments and payoff date from the derived P&I (Req 9.2, 9.3, 8.2)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, NO_HOME_VALUE);
  await fillExtra(page, 200);
  await calculate(page);

  const expected = await expectResults(page, NO_HOME_VALUE, "extra", 200);
  // Scenario guards: PMI avoided is shown, and the derived P&I matters.
  expect(expected.pmiAvoidedPennies).toBeGreaterThan(0);
  expect(expected.fewerPayments).toBeGreaterThan(12);
  await expect(page.getByTestId("fewer-payments")).toContainText(/years?/);
  await expect(page.getByTestId("fewer-payments")).toContainText(/months?/);

  const wrongInput = {
    ...engineInputFor(NO_HOME_VALUE, "extra", 200),
    piPaymentPennies: NO_HOME_VALUE.total * 100,
  };
  const wrong = buildSchedule(wrongInput);
  expect(wrong.ok).toBe(true);
  if (wrong.ok) {
    expect(wrong.interestSavedPennies).not.toBe(expected.interestSavedPennies);
  }
});

test("Extra Principal hides PMI avoided when the PMI cutoff is unchanged (Req 9.2)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, BASE);
  await fillExtra(page, 200);
  await calculate(page);
  const expected = await expectResults(page, BASE, "extra", 200);
  expect(expected.pmiAvoidedPennies).toBe(0);
});

test("Lump Sum shows interest saved, PMI avoided, fewer payments and payoff date (Req 10.3)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, NO_HOME_VALUE);
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await fillLump(page, 10000);
  await calculate(page);
  const expected = await expectResults(page, NO_HOME_VALUE, "lump", 10000);
  expect(expected.pmiAvoidedPennies).toBeGreaterThan(0);
});

test("each tab keeps its entered amount when switching (Req 2.7)", async ({
  page,
}) => {
  await page.goto("/");
  await fillExtra(page, 150);
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await fillLump(page, 5000);
  await page.getByRole("tab", { name: "Extra Principal" }).click();
  await expect(page.getByLabel("Extra principal per month")).toHaveValue(
    "$150.00",
  );
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await expect(page.getByLabel(/Lump sum amount/)).toHaveValue("$5,000.00");
});

test("results go stale when the tab changes, so old numbers never show (Req 2.8, 2.4)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, NO_HOME_VALUE);
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await expect(page.getByTestId("results-area")).toHaveCount(0);
});

test("Calculate with a required field missing warns and stays enabled (Req 9.4, 9.5)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/Annual interest rate/).fill("6.5");
  await page.getByLabel(/Total monthly payment/).fill("2000");
  // Current loan balance left empty.
  const button = page.getByRole("button", { name: "Calculate" });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByRole("alert")).toContainText(
    "Please correct the required inputs",
  );
  await expect(page.getByRole("alert")).toContainText(
    "Enter your current loan balance",
  );
  await expect(button).toBeEnabled();
  await expect(page.getByTestId("results-area")).toHaveCount(0);
});

test("the Lump Sum tab shows the same warning for missing inputs (Req 9.4)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await calculate(page);
  await expect(page.getByRole("alert")).toContainText(
    "Please correct the required inputs",
  );
  await expect(page.getByRole("button", { name: "Calculate" })).toBeEnabled();
});

test("the live region exists before Calculate and announces results after (Req 3.10)", async ({
  page,
}) => {
  await page.goto("/");
  const live = page.getByTestId("results-live");
  await expect(live).toHaveAttribute("aria-live", "polite");
  await expect(live).toBeEmpty();

  await fillShared(page, NO_HOME_VALUE);
  await fillExtra(page, 200);
  await calculate(page);
  const expected = expectedResult(NO_HOME_VALUE, "extra", 200);
  await expect(live).toContainText(
    `you save ${usd(expected.interestSavedPennies)} in interest`,
  );
  await expect(live).toContainText(
    `pay off in ${formatMonthYear(expected.payoffMonth, expected.payoffYear)}`,
  );
});

test("the yeti, payoff chart and its accessible data table show after Calculate (Req 3.5, 3.6)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, NO_HOME_VALUE);
  await fillExtra(page, 200);
  await calculate(page);

  const slot = page.getByTestId("results-visuals-slot");
  await expect(
    slot.getByRole("img", { name: "Meltdown the happy yeti" }),
  ).toBeVisible();
  await expect(slot.locator(".recharts-line").first()).toBeAttached();
  await expect(slot.locator(".recharts-line")).toHaveCount(2);

  const table = slot.getByRole("table");
  await expect(table.locator("caption")).toContainText("Remaining balance");
  await expect(
    table.getByRole("columnheader", { name: "Baseline balance" }),
  ).toBeAttached();
  await expect(
    table.getByRole("columnheader", { name: "Accelerated balance" }),
  ).toBeAttached();

  // The table carries one row per calendar year of the baseline schedule.
  const baseline = buildSchedule({
    ...engineInputFor(NO_HOME_VALUE, "extra", 0),
  });
  if (!baseline.ok) throw new Error("baseline failed");
  const years = new Set(baseline.schedule.map((r) => r.calendarYear));
  await expect(table.locator("tbody tr")).toHaveCount(years.size);
  const lastYear = Math.max(...years);
  await expect(
    table.locator("tbody tr").last().getByRole("rowheader"),
  ).toHaveText(String(lastYear));
});

test("an engine error shows a message instead of results (Req 9.4)", async ({
  page,
}) => {
  await page.goto("/");
  // Payment barely above escrow + PMI: P&I below the monthly interest.
  await fillShared(page, { ...BASE, total: 500 });
  await fillExtra(page, 100);
  await calculate(page);
  await expect(page.getByRole("alert")).toContainText(
    "doesn't cover the monthly interest",
  );
  await expect(page.getByTestId("results-area")).toHaveCount(0);
});
