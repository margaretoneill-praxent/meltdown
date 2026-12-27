/**
 * PMI request date conditional display (Req 11.1, 11.2, 16.8).
 */
import { expect, test } from "@playwright/test";
import {
  BASE,
  calculate,
  expectedResult,
  fillExtra,
  fillShared,
  formatMonthYear,
  usd,
} from "./helpers";
import type { Scenario } from "./helpers";

test("PMI request date shows when PMI is above zero and balance exceeds 80% of home value (Req 11.1)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, BASE); // $250,000 of $300,000 is about 83%.
  await fillExtra(page, 200);
  await calculate(page);

  const expected = expectedResult(BASE, "extra", 200);
  expect(expected.pmiRequestMonth).toBeDefined();
  await expect(page.getByTestId("pmi-request-date")).toContainText(
    formatMonthYear(expected.pmiRequestMonth!, expected.pmiRequestYear!),
  );
  // Shown alongside the automatic termination date (Req 11.1).
  await expect(page.getByTestId("pmi-auto-termination")).toContainText(
    formatMonthYear(
      expected.pmiAutoTerminationMonth!,
      expected.pmiAutoTerminationYear!,
    ),
  );
});

test("PMI request date is hidden when PMI is zero (Req 11.2)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, { ...BASE, pmi: 0 });
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await expect(page.getByTestId("pmi-request-date")).toHaveCount(0);
  await expect(page.getByTestId("pmi-auto-termination")).toHaveCount(0);
});

test("PMI request date is hidden when PMI is left empty (Req 11.2)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, { ...BASE, pmi: undefined });
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await expect(page.getByTestId("pmi-request-date")).toHaveCount(0);
});

test("PMI request date is hidden when no home value is given (Req 11.2)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, { ...BASE, homeValue: undefined });
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await expect(page.getByTestId("pmi-request-date")).toHaveCount(0);
});

test("PMI request date is hidden when the balance is already at or below 80% of home value (Req 11.1)", async ({
  page,
}) => {
  await page.goto("/");
  const scenario = { ...BASE, balance: 200000 }; // about 67%
  await fillShared(page, scenario);
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  expect(
    expectedResult(scenario, "extra", 200).pmiRequestMonth,
  ).toBeUndefined();
  await expect(page.getByTestId("pmi-request-date")).toHaveCount(0);
});

/** Accelerated request date and avoidable PMI are both visible here (Req 11.4, 11.5). */
const ACCELERATED: Scenario = {
  balance: 300000,
  ratePercent: 6.5,
  total: 2500,
  escrow: 400,
  pmi: 150,
  homeValue: 350000,
  loanTermMonths: 360,
  refMonth: 1,
  refYear: 2025,
};

test("accelerated PMI request date, months sooner, and avoidable PMI show with the servicer note (Req 11.4, 11.5)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, ACCELERATED);
  await fillExtra(page, 500);
  await calculate(page);

  const expected = expectedResult(ACCELERATED, "extra", 500);
  const baseline = expectedResult(ACCELERATED, "extra", 0);
  const monthsSooner =
    (baseline.pmiRequestYear! - expected.acceleratedPmiRequestYear!) * 12 +
    (baseline.pmiRequestMonth! - expected.acceleratedPmiRequestMonth!);
  expect(monthsSooner).toBeGreaterThan(1);
  expect(expected.pmiAvoidableByRequestPennies).toBeGreaterThan(0);

  await expect(page.getByTestId("pmi-accelerated-request-date")).toHaveText(
    `With your extra payments, you can ask your servicer to cancel PMI starting ${formatMonthYear(
      expected.acceleratedPmiRequestMonth!,
      expected.acceleratedPmiRequestYear!,
    )}, ${monthsSooner} months sooner than your original schedule.`,
  );
  await expect(page.getByTestId("pmi-avoidable-by-request")).toHaveText(
    usd(expected.pmiAvoidableByRequestPennies),
  );
  await expect(page.getByTestId("pmi-avoidable-note")).toHaveText(
    "Cancellation requires a written request to your servicer and the servicer's approval.",
  );
});

test("PMI Avoided is hidden and the add-home-value note shows without a home value or term (Req 11.6)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, {
    ...ACCELERATED,
    homeValue: undefined,
    loanTermMonths: undefined,
  });
  await fillExtra(page, 500);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await expect(page.getByTestId("pmi-avoided")).toHaveCount(0);
  await expect(page.getByTestId("pmi-cutoff-note")).toHaveText(
    "Add your original home value to see how much PMI you could save.",
  );
});
