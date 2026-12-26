/**
 * Zero outbound network calls (Req 1.1, 1.4, 16.8).
 */
import { expect, test } from "@playwright/test";
import {
  NO_HOME_VALUE,
  calculate,
  fillExtra,
  fillLump,
  fillShared,
} from "./helpers";

test("a full flow makes only same-origin requests to the dev server (Req 1.1, 1.4)", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const requests: { url: string; type: string }[] = [];
  const sockets: string[] = [];
  page.on("request", (r) =>
    requests.push({ url: r.url(), type: r.resourceType() }),
  );
  page.on("websocket", (ws) => sockets.push(ws.url()));

  await page.goto("/");
  await fillShared(page, NO_HOME_VALUE);
  await page.getByLabel(/Loan name/).fill("Main house");
  await fillExtra(page, 200);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await page.getByRole("tab", { name: "Lump Sum" }).click();
  await fillLump(page, 10000);
  await calculate(page);
  await expect(page.getByTestId("results-area")).toBeVisible();
  await page.getByRole("button", { name: "Clear all inputs" }).click();
  await page.reload();
  await page.waitForLoadState("networkidle");

  expect(requests.length).toBeGreaterThan(0);
  const outside = requests.filter(
    (r) =>
      !r.url.startsWith("data:") &&
      !r.url.startsWith("blob:") &&
      new URL(r.url).origin !== origin,
  );
  expect(outside).toEqual([]);

  // No beacons or pings, and any HMR websocket stays on the dev server.
  expect(requests.filter((r) => r.type === "ping")).toEqual([]);
  for (const url of sockets) {
    expect(new URL(url).host).toBe(new URL(origin).host);
  }
});

test("entered data never appears in any request URL or body (Req 1.4, 14.1)", async ({
  page,
}) => {
  const seen: string[] = [];
  const methods = new Set<string>();
  page.on("request", (r) => {
    seen.push(r.url(), r.postData() ?? "");
    methods.add(r.method());
  });
  await page.goto("/");
  await page.getByLabel(/Loan name/).fill("Zebra nickname");
  await page.getByLabel(/Current loan balance/).fill("187654.32");
  await calculate(page);
  await page.waitForLoadState("networkidle");

  for (const text of seen) {
    expect(text).not.toContain("Zebra");
    expect(text).not.toContain("187654");
  }
  // Non-GET requests would indicate data being sent somewhere.
  expect([...methods].filter((m) => m !== "GET")).toEqual([]);
});
