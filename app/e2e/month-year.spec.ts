/**
 * The reference month field is one masked MM/YYYY field with a calendar
 * popover in the real browser (Req 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 16.8).
 */
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

const LABEL = "Reference month and year (optional)";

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
