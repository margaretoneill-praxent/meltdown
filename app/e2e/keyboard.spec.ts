/**
 * Keyboard-only operation and focus visibility (Req 3.7, 3.10, 9.5, 16.8).
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { NO_HOME_VALUE, expectedResult, usd } from "./helpers";

interface Focused {
  label: string;
  role: string | null;
  tag: string;
  outlineStyle: string;
  outlineWidth: number;
  focusVisible: boolean;
}

async function focused(page: Page): Promise<Focused> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    const labelled = (el as HTMLInputElement).labels?.[0]?.textContent ?? "";
    return {
      label: labelled || el.textContent || "",
      role: el.getAttribute("role"),
      tag: el.tagName,
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      focusVisible: el.matches(":focus-visible"),
    };
  });
}

test("the whole flow works by keyboard with a visible focus ring at every stop (Req 3.7, 9.5, 3.10)", async ({
  page,
}) => {
  await page.goto("/");
  const typed: Record<string, string> = {
    "Current loan balance": String(NO_HOME_VALUE.balance),
    "Annual interest rate": String(NO_HOME_VALUE.ratePercent),
    "Total monthly payment": String(NO_HOME_VALUE.total),
    "Monthly escrow": String(NO_HOME_VALUE.escrow),
    "Monthly PMI": String(NO_HOME_VALUE.pmi),
    "Extra principal per month": "200",
  };
  const done = new Set<string>();
  let sawTab = false;

  let reachedCalculate = false;
  for (let step = 0; step < 40 && !reachedCalculate; step++) {
    await page.keyboard.press("Tab");
    const f = await focused(page);

    // Every keyboard focus stop shows a visible outline (Req 3.7).
    expect(f.focusVisible, `focus-visible at "${f.label}"`).toBe(true);
    expect(f.outlineStyle, `focus style at "${f.label}"`).not.toBe("none");
    expect(f.outlineWidth, `focus width at "${f.label}"`).toBeGreaterThan(0);

    if (f.role === "tab") {
      sawTab = true;
      // Arrow keys move between tabs and back (Req 3.7).
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("tab", { name: "Lump Sum" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByRole("tab", { name: "Lump Sum" })).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(
        page.getByRole("tab", { name: "Extra Principal" }),
      ).toBeFocused();
      continue;
    }
    const key = Object.keys(typed).find((k) => f.label.startsWith(k));
    if (key && !done.has(key)) {
      done.add(key);
      await page.keyboard.type(typed[key]);
    }
    reachedCalculate = f.tag === "BUTTON" && f.label === "Calculate";
  }

  expect(sawTab).toBe(true);
  expect(reachedCalculate).toBe(true);
  expect([...done].sort()).toEqual(Object.keys(typed).sort());

  await page.keyboard.press("Enter");
  // No reference month was typed, so the app uses the current month. Interest
  // saved does not depend on the calendar, so any valid reference matches.
  await expect(page.getByTestId("results-area")).toBeVisible();
  await expect(page.getByTestId("interest-saved")).toHaveText(
    usd(expectedResult(NO_HOME_VALUE, "extra", 200).interestSavedPennies),
  );
  await expect(page.getByTestId("results-live")).toContainText("you save");
});

test("Home and End select the first and last tab (Req 3.7)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Extra Principal" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Lump Sum" })).toBeFocused();
  await expect(page.getByLabel(/Lump sum amount/)).toBeVisible();
  await page.keyboard.press("Home");
  await expect(
    page.getByRole("tab", { name: "Extra Principal" }),
  ).toBeFocused();
  await expect(page.getByLabel("Extra principal per month")).toBeVisible();
});

test("every aria-controls refers to an element in the DOM, before and after a tab switch (Req 2.4, 3.7)", async ({
  page,
}) => {
  await page.goto("/");
  const danglingControls = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("[aria-controls]")]
        .flatMap((el) =>
          (el.getAttribute("aria-controls") ?? "").split(/\s+/).filter(Boolean),
        )
        .filter((id) => !document.getElementById(id)),
    );
  const selectedControls = (name: string) =>
    page.getByRole("tab", { name }).getAttribute("aria-controls");

  expect(await danglingControls()).toEqual([]);
  expect(await selectedControls("Extra Principal")).toBeTruthy();
  await expect(page.getByRole("tab", { name: "Lump Sum" })).not.toHaveAttribute(
    "aria-controls",
  );

  await page.getByRole("tab", { name: "Lump Sum" }).click();
  expect(await danglingControls()).toEqual([]);
  expect(await selectedControls("Lump Sum")).toBeTruthy();
  await expect(
    page.getByRole("tab", { name: "Extra Principal" }),
  ).not.toHaveAttribute("aria-controls");
});

test("Space and Enter both activate Calculate (Req 3.7, 9.5)", async ({
  page,
}) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Calculate" });
  await button.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("alert")).toContainText(
    "Please correct the required inputs",
  );
});

test("Enter on Calculate with the balance empty moves focus to the balance field and its error (Req 9.4, 9.6, 3.7)", async ({
  page,
}) => {
  await page.goto("/");
  const calculate = page.getByRole("button", { name: "Calculate" });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    if (await calculate.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(calculate).toBeFocused();
  await page.keyboard.press("Enter");

  const balance = page.getByLabel(/Current loan balance/);
  await expect(page.getByRole("alert")).toContainText(
    "Please correct the required inputs",
  );
  await expect(balance).toBeFocused();
  const activeId = await page.evaluate(() => document.activeElement?.id);
  expect(activeId).toBe(await balance.getAttribute("id"));
  await expect(balance).toHaveAttribute("aria-invalid", "true");
  const error = page.locator(
    "#" + (await balance.getAttribute("id")) + "-errors",
  );
  await expect(error).toBeVisible();
  await expect(error).toContainText("Enter the current loan balance.");
  await expect(balance).toHaveAccessibleDescription(
    /Enter the current loan balance\./,
  );

  // The focused field shows the focus ring.
  const ring = await balance.evaluate((el) => {
    const s = getComputedStyle(el);
    return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
  });
  expect(ring.style).not.toBe("none");
  expect(ring.width).toBeGreaterThan(0);

  // The warning box is not a tab stop: Tab moves on from the balance field.
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("role") !== "alert",
    ),
  ).toBe(true);
  await expect(page.getByRole("alert")).not.toHaveAttribute("tabindex");
});
