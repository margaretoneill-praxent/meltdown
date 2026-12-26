/**
 * Responsive layout in a real browser (Req 3.8, 3.9).
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const SIZES = [
  { name: "360", width: 360, height: 740, sideBySide: false },
  { name: "768", width: 768, height: 1024, sideBySide: true },
];

async function noHorizontalOverflow(page: Page) {
  const m = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(m.scroll).toBeLessThanOrEqual(m.inner);
}

async function fillAndCalculate(page: Page) {
  await page.getByLabel(/Current loan balance/).fill("250000");
  await page.getByLabel(/Annual interest rate/).fill("6.5");
  await page.getByLabel(/Total monthly payment/).fill("2000");
  await page.getByLabel(/Monthly escrow/).fill("300");
  await page.getByLabel(/Monthly PMI/).fill("100");
  await page.getByLabel(/Original home value/).fill("300000");
  await page.getByRole("textbox", { name: /extra/i }).fill("200");
  await page.getByRole("button", { name: /calculate/i }).click();
}

for (const size of SIZES) {
  test(`layout at ${size.name}px (Req 3.8, 3.9)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await noHorizontalOverflow(page);

    const panel = await page.locator(".meltdown-shared-inputs").boundingBox();
    const tools = await page.getByTestId("tool-region").boundingBox();
    expect(panel).not.toBeNull();
    expect(tools).not.toBeNull();
    if (size.sideBySide) {
      expect(tools!.x).toBeGreaterThanOrEqual(panel!.x + panel!.width - 1);
      expect(Math.abs(tools!.y - panel!.y)).toBeLessThan(200);
    } else {
      expect(tools!.y).toBeGreaterThanOrEqual(panel!.y + panel!.height - 1);
      expect(panel!.x + panel!.width).toBeLessThanOrEqual(size.width);
    }

    await page.screenshot({
      path: `e2e/__screenshots__/layout-${size.name}-empty.png`,
      fullPage: true,
    });

    await fillAndCalculate(page);
    await expect(page.getByText(/interest saved/i).first()).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({
      path: `e2e/__screenshots__/layout-${size.name}-results.png`,
      fullPage: true,
    });
  });
}
