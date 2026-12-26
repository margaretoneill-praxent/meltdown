/**
 * Money fields format as you type in the real browser (Req 5.1, 5.2, 5.5, 16.8).
 */
import { expect, test } from "@playwright/test";

const FIELDS = [/Current loan balance/, /Total monthly payment/];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

for (const label of FIELDS) {
  test.describe(`${String(label)}`, () => {
    test("formats after every keystroke and normalizes on blur (Req 5.1, 5.2)", async ({
      page,
    }) => {
      const field = page.getByLabel(label);
      await field.click();
      const steps = [
        "$1",
        "$12",
        "$123",
        "$1,234",
        "$12,345",
        "$123,456",
        "$1,234,567",
      ];
      for (let i = 0; i < steps.length; i += 1) {
        await field.pressSequentially(String(i + 1));
        await expect(field).toHaveValue(steps[i]);
      }
      await field.pressSequentially(".");
      await expect(field).toHaveValue("$1,234,567.");
      await field.pressSequentially("5");
      await expect(field).toHaveValue("$1,234,567.5");
      await field.blur();
      await expect(field).toHaveValue("$1,234,567.50");
    });

    test("ignores letters, a minus sign, a second point, and a third decimal (Req 5.1)", async ({
      page,
    }) => {
      const field = page.getByLabel(label);
      await field.click();
      await field.pressSequentially("12");
      await field.pressSequentially("a");
      await expect(field).toHaveValue("$12");
      await field.pressSequentially("-");
      await expect(field).toHaveValue("$12");
      await field.pressSequentially(".34");
      await expect(field).toHaveValue("$12.34");
      await field.pressSequentially(".");
      await expect(field).toHaveValue("$12.34");
      await field.pressSequentially("5");
      await expect(field).toHaveValue("$12.34");
    });

    test("keeps the caret at the end while typing and after a mid-string edit (Req 5.1)", async ({
      page,
    }) => {
      const field = page.getByLabel(label);
      await field.click();
      await field.pressSequentially("1234");
      await expect(field).toHaveValue("$1,234");
      expect(
        await field.evaluate((el: HTMLInputElement) => el.selectionStart),
      ).toBe(6);

      // Place the caret after "$1" without navigation keys: on macOS Chromium,
      // Home scrolls a scrollable page instead of moving the caret.
      await field.evaluate((el: HTMLInputElement) =>
        el.setSelectionRange(2, 2),
      );
      await field.pressSequentially("9");
      await expect(field).toHaveValue("$19,234");
      expect(
        await field.evaluate((el: HTMLInputElement) => el.selectionStart),
      ).toBe(3);
    });
  });
}
