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
} from "./helpers";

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
