import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ErrorList } from "./ErrorList";
import { MoneyInput } from "./MoneyInput";
import { MonthYearPicker } from "./MonthYearPicker";
import { PercentInput } from "./PercentInput";

function css(name: string): string {
  return readFileSync(resolve(__dirname, name), "utf8");
}

function focusRules(source: string): string[] {
  return source.match(/[^{}]*:focus(?:-visible)?[^{]*\{[^}]*\}/g) ?? [];
}

const CONTROL_FILES = [
  "inputField.css",
  "PercentInput.css",
  "MonthYearPicker.css",
  "TabbedToolSwitcher.css",
];

describe.each(CONTROL_FILES)(
  "%s uses solid lines and one focus ring (Req 3.12, 3.14)",
  (file) => {
    const source = css(file);

    it("has no dashed or dotted line (Req 3.12)", () => {
      expect(source).not.toMatch(/dashed|dotted/);
    });

    it("has exactly one focus rule, on :focus-visible, using the ring tokens (Req 3.14)", () => {
      const rules = focusRules(source);
      expect(rules).toHaveLength(1);
      expect(rules[0]).toMatch(/:focus-visible/);
      expect(rules[0]).toMatch(
        /outline:\s*var\(--meltdown-focus-ring-width\)\s+solid\s+var\(--meltdown-color-focus-ring\)/,
      );
      expect(rules[0]).toMatch(
        /outline-offset:\s*var\(--meltdown-focus-ring-offset\)/,
      );
    });

    it("adds no wrapper focus ring or box-shadow ring (Req 3.14)", () => {
      expect(source).not.toMatch(/:focus-within/);
      expect(source).not.toMatch(/box-shadow/);
    });
  },
);

describe.each([
  ["inputField.css", "meltdown-money-input"],
  ["inputField.css", "meltdown-text-input"],
  ["PercentInput.css", "meltdown-percent-input"],
])("%s input styling (Req 3.12, 3.13, 5.3, 6.3)", (file, block) => {
  const source = css(file);

  it("draws a single solid border on the field background in Inter with the token radius", () => {
    const rule = source.match(
      new RegExp(`\\.${block}__field(?:,\\s*\\.[\\w-]+)?\\s*\\{[^}]*\\}`),
    )![0];
    expect(rule).toMatch(
      /border:\s*var\(--meltdown-border-width\)\s+solid\s+var\(--meltdown-color-field-border\)/,
    );
    expect(rule).toMatch(/background:\s*var\(--meltdown-color-field\)/);
    expect(rule).toMatch(/border-radius:\s*var\(--meltdown-radius-igloo\)/);
    expect(rule).toMatch(/font-family:\s*var\(--meltdown-font-body\)/);
  });

  it("styles the label with the label type tokens", () => {
    const rule = source.match(
      new RegExp(`\\.${block}__label(?:,\\s*\\.[\\w-]+)?\\s*\\{[^}]*\\}`),
    )![0];
    expect(rule).toMatch(/font-size:\s*var\(--meltdown-font-size-label\)/);
    expect(rule).toMatch(/font-weight:\s*var\(--meltdown-font-weight-label\)/);
  });

  it("turns the border to the Error Color at strong width in the error state (Req 3.13)", () => {
    const rule = source.match(
      new RegExp(`\\.${block}--error[^{]*\\{[^}]*\\}`),
    )![0];
    expect(rule).toMatch(
      /border:\s*var\(--meltdown-border-width-strong\)\s+solid\s+var\(--meltdown-color-error\)/,
    );
  });

  it("shows the required marker in a token color", () => {
    const rule = source.match(
      new RegExp(`\\.${block}__required(?:,\\s*\\.[\\w-]+)?\\s*\\{[^}]*\\}`),
    )![0];
    expect(rule).toMatch(/color:\s*var\(--meltdown-color-primary\)/);
  });
});

describe("MonthYearPicker.css input styling (Req 3.12, 3.13, 7.5)", () => {
  const source = css("MonthYearPicker.css");

  it("draws a single solid field border with the field background and Inter", () => {
    const rule = source.match(/\.meltdown-month-year__input\s*\{[^}]*\}/)![0];
    expect(rule).toMatch(
      /border:\s*var\(--meltdown-border-width\)\s+solid\s+var\(--meltdown-color-field-border\)/,
    );
    expect(rule).toMatch(/background:\s*var\(--meltdown-color-field\)/);
    expect(rule).toMatch(/font-family:\s*var\(--meltdown-font-body\)/);
  });

  it("turns the border to the Error Color when aria-invalid (Req 3.13)", () => {
    const rule = source.match(/\[aria-invalid="true"\][^{]*\{[^}]*\}/)![0];
    expect(rule).toMatch(
      /border:\s*var\(--meltdown-border-width-strong\)\s+solid\s+var\(--meltdown-color-error\)/,
    );
  });

  it("no longer defines its own bulleted error list", () => {
    expect(source).not.toMatch(/__errors/);
  });
});

describe("ErrorList.css (Req 3.12, 3.13)", () => {
  const source = css("ErrorList.css");
  const listRule = source.match(/\.meltdown-error-list\s*\{[^}]*\}/)![0];

  it("has no bullets and no indent", () => {
    expect(listRule).toMatch(/list-style:\s*none/);
    expect(listRule).toMatch(/padding:\s*0/);
    expect(listRule).not.toMatch(/padding-inline-start/);
  });

  it("uses the Error Color and small type token", () => {
    expect(listRule).toMatch(/color:\s*var\(--meltdown-color-error\)/);
    expect(listRule).toMatch(/font-size:\s*var\(--meltdown-font-size-small\)/);
  });

  it("separates the list from the input and its messages from each other with spacing tokens", () => {
    expect(listRule).toMatch(
      /margin(?:-block-start|-top)?:[^;]*var\(--meltdown-spacing-icicle\)/,
    );
    expect(listRule).toMatch(/gap:\s*var\(--meltdown-spacing-flake\)/);
  });

  it("has no dashed or dotted line", () => {
    expect(source).not.toMatch(/dashed|dotted/);
  });
});

describe("ErrorList rendering (Req 3.13)", () => {
  it("renders an aria-hidden error icon before each message using currentColor", () => {
    render(<ErrorList messages={["First problem", "Second problem"]} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    for (const item of items) {
      const icon = item.querySelector("svg");
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(icon!.outerHTML).toContain("currentColor");
      expect(item.firstElementChild).toBe(icon);
    }
  });

  it("keeps the id on the list so aria-describedby can link to it", () => {
    render(<ErrorList id="x-errors" messages={["Bad"]} />);
    expect(screen.getByRole("list")).toHaveAttribute("id", "x-errors");
  });
});

describe("inputs link their error list by id (Req 5.3, 6.3, 7.5)", () => {
  it("MoneyInput links aria-describedby to the ErrorList", () => {
    render(
      <MoneyInput label="Balance" onChange={() => {}} errors={["Too small"]} />,
    );
    const input = screen.getByLabelText("Balance");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const list = screen.getByRole("list");
    expect(input.getAttribute("aria-describedby")).toBe(list.id);
    expect(list.querySelector("svg")).not.toBeNull();
  });

  it("PercentInput links aria-describedby to the ErrorList", () => {
    render(
      <PercentInput label="Rate" onChange={() => {}} errors={["Too high"]} />,
    );
    const input = screen.getByLabelText("Rate");
    const list = screen.getByRole("list");
    expect(input.getAttribute("aria-describedby")).toBe(list.id);
  });

  it("MonthYearPicker shows the shared ErrorList with icon and links the field", async () => {
    const user = userEvent.setup();
    render(<MonthYearPicker label="Reference month" onChange={() => {}} />);
    await user.type(screen.getByLabelText("Reference month"), "13/2027");
    const list = screen.getByRole("list");
    expect(list).toHaveClass("meltdown-error-list");
    expect(list.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByLabelText("Reference month").getAttribute("aria-describedby"),
    ).toBe(list.id);
  });
});
