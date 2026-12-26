/**
 * Page title, favicon and web app manifest (Req 12.1, 12.2, 12.3, 16.8).
 */
import { expect, test } from "@playwright/test";

test("the page title is Meltdown (Req 12.1)", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Meltdown");
});

test("favicon and touch icon links resolve with status 200 (Req 12.2)", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const links = await page
    .locator('head link[rel="icon"], head link[rel="apple-touch-icon"]')
    .evaluateAll((nodes) =>
      nodes.map((n) => ({
        rel: n.getAttribute("rel"),
        sizes: n.getAttribute("sizes"),
        href: (n as HTMLLinkElement).href,
      })),
    );
  expect(links.length).toBeGreaterThanOrEqual(3);
  expect(links.some((l) => l.sizes === "32x32")).toBe(true);
  expect(links.some((l) => l.sizes === "180x180")).toBe(true);
  for (const link of links) {
    const response = await request.get(link.href);
    expect(response.status(), link.href).toBe(200);
  }
});

test("the manifest is linked, loads, and names Meltdown with icons that resolve (Req 12.3)", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const href = await page
    .locator('head link[rel="manifest"]')
    .evaluate((n) => (n as HTMLLinkElement).href);
  expect(new URL(href).pathname).toBe("/site.webmanifest");

  const response = await request.get("/site.webmanifest");
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest.name).toBe("Meltdown");
  expect(manifest.short_name).toBe("Meltdown");
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons as { src: string }[]) {
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.status(), icon.src).toBe(200);
  }
});
