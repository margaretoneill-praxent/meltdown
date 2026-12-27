/**
 * Shared inputs panel and empty state (Req 2.8, 2.10, 3.5, 15.1, 16.8).
 */
import { expect, test } from "@playwright/test";

const LABELS = [
  "Loan name (optional)",
  "Current loan balance",
  "Annual interest rate",
  "Total monthly payment (principal, interest, escrow, PMI)",
  "Monthly escrow (taxes and insurance), optional, included in total payment",
  "Monthly PMI (mortgage insurance), optional, included in total payment",
  "Original home value (optional)",
  "Loan term in months (optional)",
  "Start month for the new payment",
];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("every shared field has its accessible label (Req 2.10, 3.7)", async ({
  page,
}) => {
  for (const label of LABELS) {
    await expect(
      page.getByLabel(label, { exact: false }).first(),
    ).toBeVisible();
  }
  await expect(
    page.getByLabel(
      "Total monthly payment (principal, interest, escrow, PMI)",
      {
        exact: false,
      },
    ),
  ).toHaveCount(1);
  await expect(page.getByLabel("Extra principal per month")).toBeVisible();
});

test("the total payment label is exact and escrow and PMI are optional breakdowns (Req 2.10)", async ({
  page,
}) => {
  await expect(
    page.locator("label", {
      hasText: "Total monthly payment (principal, interest, escrow, PMI)",
    }),
  ).toBeVisible();
  await expect(page.getByLabel(/Monthly escrow/)).toHaveAccessibleName(
    /optional, included in total payment/,
  );
  await expect(page.getByLabel(/Monthly PMI/)).toHaveAccessibleName(
    /optional, included in total payment/,
  );
});

test("the three required fields are marked and the rest are not (Req 2.10, 3.7)", async ({
  page,
}) => {
  for (const name of [
    /Current loan balance/,
    /Annual interest rate/,
    /Total monthly payment/,
  ]) {
    const field = page.getByLabel(name);
    await expect(field).toHaveAttribute("required", "");
    await expect(field).toHaveAttribute("aria-required", "true");
    // The visible asterisk sits inside the field's label.
    await expect(
      page.locator("label", { hasText: name }).locator("span", {
        hasText: "*",
      }),
    ).toBeVisible();
  }
  for (const name of [
    /Monthly escrow/,
    /Monthly PMI/,
    /Original home value/,
    /Extra principal per month/,
  ]) {
    await expect(page.getByLabel(name)).not.toHaveAttribute("required", "");
  }
});

test("the shared panel stays visible and unchanged across tabs (Req 2.1, 2.4)", async ({
  page,
}) => {
  const panel = page.locator(".meltdown-shared-inputs");
  const tabList = page.getByRole("tablist");
  const panelBox = await panel.boundingBox();
  const tabsBox = await tabList.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(tabsBox).not.toBeNull();
  await page.getByLabel(/Current loan balance/).fill("123456");
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await expect(panel).toBeVisible();
  await expect(page.getByLabel(/Current loan balance/)).toHaveValue(
    "$123,456.00",
  );
});

test("exactly two tabs, Extra Principal selected first (Req 2.3)", async ({
  page,
}) => {
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveText(["Extra Principal", "Lump Sum"]);
  await expect(
    page.getByRole("tab", { name: "Extra Principal" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel(/Lump sum amount/)).toHaveCount(0);
});

test("the empty-state prompt shows before the first Calculate (Req 2.8)", async ({
  page,
}) => {
  await expect(page.locator(".meltdown-empty-state")).toContainText(
    "press Calculate",
  );
  await expect(page.getByTestId("results-area")).toHaveCount(0);
});

test("the yeti mascot is visible in the header (Req 3.5)", async ({ page }) => {
  await expect(
    page.getByRole("img", { name: "Meltdown the happy yeti" }).first(),
  ).toBeVisible();
});

test("the estimates disclaimer is visible on load (Req 15.1)", async ({
  page,
}) => {
  const footer = page.getByRole("contentinfo");
  await expect(footer).toBeVisible();
  await expect(footer).toContainText(/estimates/i);
  await expect(footer).toContainText(/lender or servicer/i);
});

test("every aria-describedby token refers to an existing element (Req 3.7, 2.9)", async ({
  page,
}) => {
  const missing = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll("[aria-describedby]")) {
      const tokens = (el.getAttribute("aria-describedby") ?? "")
        .split(" ")
        .filter(Boolean);
      for (const token of tokens) {
        if (!document.getElementById(token)) out.push(token);
      }
    }
    return out;
  });
  expect(missing).toEqual([]);
});

test("every help paragraph in the inputs panel is referenced by a field (Req 3.7, 2.9)", async ({
  page,
}) => {
  const help = page.locator(
    ".meltdown-shared-inputs .meltdown-shared-inputs__help",
  );
  const count = await help.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const id = await help.nth(i).getAttribute("id");
    expect(id).toBeTruthy();
    await expect(
      page.locator(`input[aria-describedby~="${id}"]`).first(),
    ).toBeVisible();
  }
});
