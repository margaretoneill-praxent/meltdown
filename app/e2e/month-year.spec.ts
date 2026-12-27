/**
 * The Start Month field is one masked MM/YYYY field with a calendar popover
 * in the real browser, prefilled with the current month (Req 2.9, 7.1, 7.2,
 * 7.3, 7.4, 7.5, 7.6, 16.8).
 */
import { expect, test } from "@playwright/test";
import { START_MONTH_LABEL } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

const LABEL = START_MONTH_LABEL;

/** The browser's current month as MM/YYYY, read from the page's own Date. */
async function browserMonth(
  page: import("@playwright/test").Page,
): Promise<string> {
  return page.evaluate(() => {
    const now = new Date();
    return `${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  });
}

test("is prefilled with the browser's current month and restored by Clear all inputs (Req 2.6, 2.9)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  const expected = await browserMonth(page);
  await expect(field).toHaveValue(expected);
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  // The untouched prefill writes nothing to storage (Req 2.6).
  expect(
    await page.evaluate(() => localStorage.getItem("meltdown:inputs")),
  ).toBeNull();

  await field.fill("06/2030");
  await expect(field).toHaveValue("06/2030");
  await page.getByRole("button", { name: "Clear all inputs" }).click();
  await expect(field).toHaveValue(expected);
});

test("shows the Start date section with its help text (Req 2.9)", async ({
  page,
}) => {
  await expect(page.getByText("Start date", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "The month your extra principal or lump sum starts. Payoff dates are counted from this month.",
    ),
  ).toBeVisible();
  await expect(page.getByText(/Reference month/i)).toHaveCount(0);
});

test("renders one text field with a calendar button (Req 7.1)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveAttribute("placeholder", "MM/YYYY");
  await expect(page.locator('input[type="month"]')).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Choose month and year" }),
  ).toBeVisible();
});

test("shows the slash after every keystroke of 032027 (Req 7.2, 7.6)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("");
  await field.click();
  const steps: Array<[string, string]> = [
    ["0", "0"],
    ["3", "03/"],
    ["2", "03/2"],
    ["0", "03/20"],
    ["2", "03/202"],
    ["7", "03/2027"],
  ];
  for (const [key, expected] of steps) {
    await field.pressSequentially(key);
    await expect(field).toHaveValue(expected);
  }
});

test("flags an invalid month on blur and clears it when corrected (Req 7.5)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("");
  await field.click();
  await field.pressSequentially("13/2027");
  await field.blur();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/month from 1 to 12/)).toBeVisible();
  await field.fill("");
  await field.pressSequentially("12/2027");
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
});

test("picks a month in the popover by mouse (Req 7.3, 7.4)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("");
  await field.click();
  await field.pressSequentially("032027");
  await page.getByRole("button", { name: "Choose month and year" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "March 2027" })).toBeFocused();
  await page.getByRole("button", { name: "June 2027" }).click();
  await expect(field).toHaveValue("06/2027");
  await expect(dialog).toBeHidden();
  await expect(field).toBeFocused();
});

test("picks a month by keyboard and closes with Escape unchanged (Req 7.3, 7.4)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("06/2027");
  const open = page.getByRole("button", { name: "Choose month and year" });
  await open.click();
  await expect(page.getByRole("button", { name: "June 2027" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "November 2027" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("11/2027");
  await expect(field).toBeFocused();

  await open.click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(field).toHaveValue("11/2027");
  await expect(field).toBeFocused();
});

test("closes when Tab moves focus out of the popover and leaves the value alone (Req 7.4)", async ({
  page,
}) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("06/2027");
  await page.getByRole("button", { name: "Choose month and year" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const focusInDialog = () =>
    page.evaluate(() =>
      Boolean(document.activeElement?.closest("[role=dialog]")),
    );
  for (let i = 0; i < 10 && (await focusInDialog()); i += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Clear all inputs" }),
  ).toBeFocused();
  await expect(field).toHaveValue("06/2027");
});

test("arrow keys wrap into the next year (Req 7.4)", async ({ page }) => {
  const field = page.getByLabel(LABEL, { exact: true });
  await field.fill("12/2027");
  await page.getByRole("button", { name: "Choose month and year" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("button", { name: "January 2028" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("01/2028");
});
