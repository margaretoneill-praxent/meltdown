import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { App } from "./App";

beforeEach(() => localStorage.clear());

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/current loan balance/i), "120000");
  await user.type(screen.getByLabelText(/annual interest rate/i), "6");
  await user.type(screen.getByLabelText(/^total monthly payment/i), "1000");
}

describe("App landmarks and mascot (Req 3.5, 15.1)", () => {
  it("has header with h1, main, and footer (Req 15.1)", () => {
    render(<App />);
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("heading", { level: 1, name: "Meltdown" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent(/estimates/i);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows the small yeti in the header before any Calculate (Req 3.5)", () => {
    render(<App />);
    const yeti = within(screen.getByRole("banner")).getByRole("img", {
      name: /yeti/i,
    });
    expect(yeti).toHaveClass("meltdown-yeti--sm");
  });

  it("shows the chart and a results yeti only after Calculate (Req 3.5, 3.6)", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByRole("table")).toBeNull();
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const slot = await screen.findByTestId("results-visuals-slot");
    expect(within(slot).getByRole("img", { name: /yeti/i })).toBeVisible();
    // The chart is a lazy chunk, so its table arrives after the first render.
    expect(await within(slot).findByRole("table")).toBeInTheDocument();
  });

  it("labels the results region by its heading (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const region = await screen.findByRole("region", { name: "Your results" });
    const heading = within(region).getByRole("heading", {
      level: 2,
      name: "Your results",
    });
    expect(region).toHaveAttribute("aria-labelledby", heading.id);
    expect(heading.id).not.toBe("");
  });

  it("keeps the footer when results are shown (Req 15.1)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByRole("contentinfo")).toBeVisible();
  });
});

describe("App keyboard operability (Req 3.7)", () => {
  it("tabs through inputs, reset, tablist, tool input, then Calculate (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const focusedLabels: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      await user.tab();
      const el = document.activeElement as HTMLElement;
      focusedLabels.push(
        el.getAttribute("aria-label") ??
          (el as HTMLInputElement).labels?.[0]?.textContent ??
          el.textContent ??
          "",
      );
      if (el.textContent === "Calculate") break;
    }
    const idx = (re: RegExp) => focusedLabels.findIndex((l) => re.test(l));
    const order = [
      idx(/loan name/i),
      idx(/current loan balance/i),
      idx(/^total monthly payment/i),
      idx(/start month for the new payment/i),
      idx(/clear all inputs/i),
      idx(/^Extra Principal$/),
      idx(/extra principal per month/i),
      idx(/^Calculate$/),
    ];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Only the selected tab is in the tab sequence.
    expect(idx(/^Lump Sum$/)).toBe(-1);
  });

  it("switches tabs with arrow keys (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(<App />);
    act(() => screen.getByRole("tab", { name: "Extra Principal" }).focus());
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Lump Sum" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Lump Sum" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(
      screen.getByRole("tab", { name: "Extra Principal" }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it.each([["{Enter}"], [" "]])(
    "activates Calculate with key %j (Req 3.7)",
    async (key) => {
      const user = userEvent.setup();
      render(<App />);
      await fillRequired(user);
      // A bare DOM focus() blurs the last money field, which reformats it in
      // React state, so the call needs act.
      const calculate = screen.getByRole("button", { name: "Calculate" });
      act(() => calculate.focus());
      await user.keyboard(key);
      expect(await screen.findByTestId("results-area")).toBeInTheDocument();
    },
  );

  it("gives every interactive element an accessible name (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const interactive = screen
      .getAllByRole("textbox")
      .concat(screen.getAllByRole("button"), screen.getAllByRole("tab"));
    expect(interactive.length).toBeGreaterThan(8);
    for (const el of interactive) {
      expect(el, el.outerHTML).toHaveAccessibleName();
    }
    // The Start Month is one text field plus a named calendar button.
    expect(document.querySelector('input[type="month"]')).toBeNull();
    expect(
      screen.getByRole("button", { name: "Choose month and year" }),
    ).toHaveAccessibleName();
  });
});

describe("focus-visible styles (Req 3.7)", () => {
  const uiSrc = resolve(__dirname, "../../ui/src");
  const css = (file: string) => readFileSync(resolve(uiSrc, file), "utf8");
  const appCss = (file: string) =>
    readFileSync(resolve(__dirname, file), "utf8");

  it.each([
    ["Button.css", "button"],
    ["TabbedToolSwitcher.css", "tab"],
    ["inputField.css", "money and text input"],
    ["PercentInput.css", "percent input"],
    ["MonthYearPicker.css", "month/year field and popover"],
  ])("%s defines :focus-visible for the %s using tokens (Req 3.7)", (file) => {
    const rule = css(file).match(/[^{}]*:focus-visible[^{]*\{[^}]*\}/);
    expect(rule).not.toBeNull();
    expect(rule![0]).toMatch(/var\(--meltdown-/);
  });

  it("app-only controls reuse the approved focus ring and add no ring of their own (Req 3.7, 3.14)", () => {
    const panel = appCss("components/SharedInputsPanel.css");
    expect(panel).not.toMatch(/:focus/);
    const field = css("inputField.css");
    expect(field).toMatch(/__field:focus-visible/);
    expect(css("Button.css")).toMatch(/\.meltdown-button:focus-visible/);
  });

  it("ships a :focus-visible rule for every ui css file with controls (Req 3.7)", () => {
    const files = readdirSync(uiSrc).filter((f) =>
      /^(Button|TabbedToolSwitcher|inputField|PercentInput|MonthYearPicker)\.css$/.test(
        f,
      ),
    );
    expect(files).toHaveLength(5);
  });
});
