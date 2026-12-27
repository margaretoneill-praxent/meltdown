/**
 * The error boundary's friendly screen, shown in dev with ?force-error=1
 * (Req 1.6, 1.4).
 */
import { expect, test } from "@playwright/test";

test("a render error shows the friendly screen, stays on the origin, and Reload reloads (Req 1.6, 1.4)", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", () => {});

  await page.goto("/?force-error=1");
  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(/Reload the page/);
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(page.getByText(/forced render error/i)).toHaveCount(0);

  // A marker on window disappears only if the page really reloads.
  await page.evaluate(() => {
    (window as unknown as { marker: string }).marker = "before";
  });
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Reload" }).click();
  await reloaded;
  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { marker?: string }).marker,
    ),
  ).toBeUndefined();

  const outside = requests.filter(
    (u) =>
      !u.startsWith("data:") &&
      !u.startsWith("blob:") &&
      new URL(u).origin !== origin,
  );
  expect(outside).toEqual([]);
});
