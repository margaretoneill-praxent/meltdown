/**
 * The percent field formats as you type in the real browser (Req 6.1, 6.2, 6.3, 6.4, 16.8).
 */
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

const caret = (field: import("@playwright/test").Locator) =>
  field.evaluate((el: HTMLInputElement) => el.selectionStart);

test("shows the percent sign after every keystroke (Req 6.1, 6.4)", async ({
  page,
}) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  const steps: Array<[string, string]> = [
    ["6", "6%"],
    [".", "6.%"],
    ["1", "6.1%"],
    ["2", "6.12%"],
    ["5", "6.125%"],
  ];
  for (const [key, expected] of steps) {
    await field.pressSequentially(key);
    await expect(field).toHaveValue(expected);
  }
});

test("ignores a fifth decimal, letters, a minus sign, and a second point (Req 6.1)", async ({
  page,
}) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  await field.pressSequentially("6.1250");
  await field.pressSequentially("9");
  await expect(field).toHaveValue("6.1250%");
  await field.pressSequentially("a");
  await expect(field).toHaveValue("6.1250%");
  await field.pressSequentially("-");
  await expect(field).toHaveValue("6.1250%");
  await field.pressSequentially(".");
  await expect(field).toHaveValue("6.1250%");
  await field.pressSequentially("%");
  await expect(field).toHaveValue("6.1250%");
});

test("keeps the caret just before the percent sign (Req 6.1)", async ({
  page,
}) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  await field.pressSequentially("6.12");
  await expect(field).toHaveValue("6.12%");
  expect(await caret(field)).toBe(4);
  // Move to the start, then to the end of the line, and click the far right edge.
  await field.press("ControlOrMeta+ArrowLeft");
  expect(await caret(field)).toBe(0);
  await field.press("ControlOrMeta+ArrowRight");
  expect(await caret(field)).toBe(4);
  await field.press("ControlOrMeta+ArrowLeft");
  const box = await field.boundingBox();
  await field.click({ position: { x: box!.width - 4, y: box!.height / 2 } });
  expect(await caret(field)).toBe(4);
});

test("backspace removes digits, never the percent sign (Req 6.1)", async ({
  page,
}) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  await field.pressSequentially("6.12");
  await field.press("Backspace");
  await expect(field).toHaveValue("6.1%");
  await field.press("Backspace");
  await expect(field).toHaveValue("6.%");
  await field.press("Backspace");
  await field.press("Backspace");
  await expect(field).toHaveValue("");
});

test("blur trims trailing zeros (Req 6.2)", async ({ page }) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  await field.pressSequentially("6.1000");
  await expect(field).toHaveValue("6.1000%");
  await field.blur();
  await expect(field).toHaveValue("6.1%");
});

test("shows the over-30 error for 31 (Req 6.3)", async ({ page }) => {
  const field = page.getByLabel(/Annual interest rate/);
  await field.click();
  await field.pressSequentially("31");
  await expect(field).toHaveValue("31%");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/Enter a rate between 0% and 30%/)).toBeVisible();
});
