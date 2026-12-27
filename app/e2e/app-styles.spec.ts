/**
 * Computed styles in a real browser: Brand Fonts, tabular figures, solid
 * lines only, and the shared Button and field styling (Req 3.11-3.14).
 */
import { expect, test } from "@playwright/test";

test("headings use Fredoka, body text Inter, and figures are tabular (Req 3.11)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/Current loan balance/).fill("250000");
  await page.getByLabel(/Annual interest rate/).fill("6.5");
  await page.getByLabel(/Total monthly payment/).fill("2000");
  await page.getByRole("button", { name: "Calculate" }).click();
  const fonts = await page.evaluate(() => {
    const family = (sel: string) =>
      getComputedStyle(document.querySelector(sel)!).fontFamily;
    return {
      h1: family("h1"),
      h2: family(".meltdown-results h2"),
      legend: family(".meltdown-shared-inputs__legend"),
      label: family(".meltdown-money-input__label"),
      figure: family("[data-testid=interest-saved]"),
      numeric: getComputedStyle(
        document.querySelector("[data-testid=interest-saved]")!,
      ).fontVariantNumeric,
    };
  });
  expect(fonts.h1).toContain("Fredoka");
  expect(fonts.h2).toContain("Fredoka");
  expect(fonts.legend).toContain("Fredoka");
  expect(fonts.label).toContain("Inter");
  expect(fonts.figure).toContain("Inter");
  expect(fonts.numeric).toContain("tabular-nums");
});

test("no element draws a dashed or dotted line (Req 3.12)", async ({
  page,
}) => {
  await page.goto("/");
  const offenders = await page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((el) => {
        const s = getComputedStyle(el);
        return [
          s.borderTopStyle,
          s.borderRightStyle,
          s.borderBottomStyle,
          s.borderLeftStyle,
          s.outlineStyle,
        ].some((v) => v === "dashed" || v === "dotted");
      })
      .map((el) => el.tagName),
  );
  expect(offenders).toEqual([]);
});

test("loan name matches the money field and Clear is the shared Button (Req 3.13, 3.14)", async ({
  page,
}) => {
  await page.goto("/");
  const frame = (label: RegExp) =>
    page.getByLabel(label).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderTopColor, s.borderRadius, s.padding];
    });
  const money = await frame(/Current loan balance/);
  expect(await frame(/Loan name/)).toEqual(money);
  expect(await frame(/Loan term in months/)).toEqual(money);
  const clear = page.getByRole("button", { name: "Clear all inputs" });
  await expect(clear).toHaveClass(/meltdown-button/);
  await clear.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const ring = await clear.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth, s.boxShadow];
  });
  expect(ring).toEqual(["solid", "2px", "none"]);
});
