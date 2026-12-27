/**
 * localStorage persistence, reset, and storage failure (Req 1.2, 1.3, 1.5,
 * 2.6, 14.2, 16.8).
 */
import { expect, test } from "@playwright/test";
import {
  BASE,
  STORAGE_KEY,
  calculate,
  expectedResult,
  fillExtra,
  fillShared,
  START_MONTH_LABEL,
  usd,
} from "./helpers";

const FIELD_LABELS = [
  /Loan name/,
  /Current loan balance/,
  /Annual interest rate/,
  /Total monthly payment/,
  /Monthly escrow/,
  /Monthly PMI/,
  /Original home value/,
  /Loan term in months/,
  /Extra principal per month/,
];

test("inputs are restored after a reload (Req 1.2, 1.3)", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Loan name/).fill("Main house");
  await fillShared(page, BASE);
  await page.getByLabel(/Loan term in months/).fill("360");
  await fillExtra(page, 200);
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
        STORAGE_KEY,
      ),
    )
    .toMatchObject({
      loanName: "Main house",
      balancePennies: BASE.balance * 100,
      totalPaymentPennies: BASE.total * 100,
      extraPrincipalPennies: 20000,
      loanTermMonths: 360,
    });

  await page.reload();

  await expect(page.getByLabel(/Loan name/)).toHaveValue("Main house");
  await expect(page.getByLabel(/Current loan balance/)).toHaveValue(
    "$250,000.00",
  );
  await expect(page.getByLabel(/Annual interest rate/)).toHaveValue(/^6\.5/);
  await expect(page.getByLabel(/Total monthly payment/)).toHaveValue(
    "$2,000.00",
  );
  await expect(page.getByLabel(/Monthly escrow/)).toHaveValue("$300.00");
  await expect(page.getByLabel(/Monthly PMI/)).toHaveValue("$100.00");
  await expect(page.getByLabel(/Original home value/)).toHaveValue(
    "$300,000.00",
  );
  await expect(page.getByLabel(/Loan term in months/)).toHaveValue("360");
  await expect(page.getByLabel(START_MONTH_LABEL, { exact: true })).toHaveValue(
    "01/2025",
  );
  await expect(page.getByLabel("Extra principal per month")).toHaveValue(
    "$200.00",
  );

  // Restored inputs calculate the same figures (Req 1.2).
  await calculate(page);
  const expected = expectedResult({ ...BASE }, "extra", 200);
  await expect(page.getByTestId("interest-saved")).toHaveText(
    usd(expected.interestSavedPennies),
  );
});

test("the persisted payload holds only whitelisted mortgage fields (Req 14.3)", async ({
  page,
}) => {
  await page.goto("/");
  await fillShared(page, BASE);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .not.toBeNull();
  const keys = await page.evaluate(
    (key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}")),
    STORAGE_KEY,
  );
  expect(keys.sort()).toEqual(
    [
      "balancePennies",
      "escrowPennies",
      "extraPrincipalPennies",
      "loanName",
      "loanTermMonths",
      "lumpSumPennies",
      "originalHomeValuePennies",
      "pmiPennies",
      "ratePercentScaled",
      "startMonth",
      "totalPaymentPennies",
    ].sort(),
  );
  const storageKeys = await page.evaluate(() => Object.keys(localStorage));
  expect(storageKeys).toEqual([STORAGE_KEY]);
});

test("Clear all inputs empties every field and removes the storage key (Req 2.6)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/Loan name/).fill("Main house");
  await fillShared(page, BASE);
  await page.getByLabel(/Loan term in months/).fill("360");
  await fillExtra(page, 200);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .not.toBeNull();

  await page.getByRole("button", { name: "Clear all inputs" }).click();

  for (const label of FIELD_LABELS) {
    await expect(page.getByLabel(label)).toHaveValue("");
  }
  // The Start Month returns to the browser's current month, not empty (Req 2.9).
  const currentMonth = await page.evaluate(() => {
    const now = new Date();
    return `${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  });
  await expect(page.getByLabel(START_MONTH_LABEL, { exact: true })).toHaveValue(
    currentMonth,
  );
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBeNull();

  // Nothing comes back after a reload.
  await page.reload();
  await expect(page.getByLabel(/Current loan balance/)).toHaveValue("");
  await expect(page.getByLabel(START_MONTH_LABEL, { exact: true })).toHaveValue(
    currentMonth,
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY),
  ).toBeNull();
});

for (const [name, label, tab] of [
  ["Extra Principal", "Extra principal per month", null],
  ["Lump Sum", "Lump sum amount (one time)", "Lump Sum"],
] as const) {
  test(`Clear all inputs empties an unparseable draft and a valid amount in the ${name} tool (Req 2.6)`, async ({
    page,
  }) => {
    await page.goto("/");
    if (tab) await page.getByRole("tab", { name: tab }).click();

    await page.getByLabel(label).pressSequentially(".");
    await expect(page.getByLabel(label)).toHaveValue("$.");
    await page.getByRole("button", { name: "Clear all inputs" }).click();
    await expect(page.getByLabel(label)).toHaveValue("");

    await page.getByLabel(label).pressSequentially("250");
    await expect(page.getByLabel(label)).toHaveValue("$250");
    await page.getByRole("button", { name: "Clear all inputs" }).click();
    await expect(page.getByLabel(label)).toHaveValue("");
  });
}

test("a loan name with five digits is rejected and not persisted (Req 14.2)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/Loan name/).fill("Acct 12345");
  await expect(page.getByText(/Don't enter account numbers/)).toBeVisible();
  await page.getByLabel(/Current loan balance/).fill("1000");
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .not.toBeNull();
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
    STORAGE_KEY,
  );
  expect(saved.loanName).toBeUndefined();
});

test.describe("when localStorage throws", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException("blocked", "QuotaExceededError");
      };
      Storage.prototype.setItem = fail;
      Storage.prototype.getItem = fail;
      Storage.prototype.removeItem = fail;
    });
  });

  test("the app loads, calculates, and shows no error (Req 1.5)", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Meltdown" })).toBeVisible();
    await fillShared(page, BASE);
    await fillExtra(page, 200);
    await calculate(page);

    const expected = expectedResult(BASE, "extra", 200);
    await expect(page.getByTestId("interest-saved")).toHaveText(
      usd(expected.interestSavedPennies),
    );
    await expect(page.getByRole("alert")).toBeEmpty();
    await expect(page.locator(".meltdown-error-list")).toHaveCount(0);

    // Clear also works without storage.
    await page.getByRole("button", { name: "Clear all inputs" }).click();
    await expect(page.getByLabel(/Current loan balance/)).toHaveValue("");
    expect(pageErrors).toEqual([]);
  });
});
