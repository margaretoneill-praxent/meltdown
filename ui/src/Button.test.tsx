import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button renders its required label (Req 4.2)", () => {
  it("shows the label as the accessible name", () => {
    render(<Button label="Save" onClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("shows exactly the label it is given, with no fallback text", () => {
    render(<Button label="Calculate" onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveTextContent(/^Calculate$/);
  });

  it("rejects a missing label at compile time (Req 4.2)", () => {
    // The type error is the assertion; the runtime throw is caught below.
    expect(() =>
      render(
        // @ts-expect-error label is required
        <Button onClick={() => {}} />,
      ),
    ).toThrow();
  });

  it.each(["", "   ", "\t\n"])(
    "throws a clear development error for the blank label %j (Req 4.2)",
    (label) => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<Button label={label} onClick={() => {}} />)).toThrow(
        /Button requires a non-empty label/,
      );
      spy.mockRestore();
    },
  );
});

describe("Button is never disabled (Req 9.5)", () => {
  it("is a native button of type button with no disabled attributes", () => {
    render(<Button label="Save" onClick={() => {}} />);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.tagName).toBe("BUTTON");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("disabled");
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("invokes onClick on every activation, including repeats (Req 9.5)", async () => {
    const onClick = vi.fn();
    render(<Button label="Save" onClick={onClick} />);
    const user = userEvent.setup();
    const button = screen.getByRole("button");
    await user.click(button);
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("activates from the keyboard (Req 9.5)", async () => {
    const onClick = vi.fn();
    render(<Button label="Save" onClick={onClick} />);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Button styling uses tokens only (Req 3.12, 3.14)", () => {
  const css = readFileSync(resolve(__dirname, "Button.css"), "utf8");

  it("has a solid border from the border token and no dashed or dotted style (Req 3.12)", () => {
    expect(css).toMatch(
      /border:\s*var\(--meltdown-border-width-strong\)\s+solid\s+var\(--meltdown-/,
    );
    expect(css).not.toMatch(/dashed|dotted/);
  });

  it("has exactly one focus ring on :focus-visible using the ring tokens (Req 3.14)", () => {
    const rules = css.match(/[^{}]*:focus-visible[^{]*\{[^}]*\}/g) ?? [];
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatch(/var\(--meltdown-focus-ring-width\)/);
    expect(rules[0]).toMatch(/var\(--meltdown-focus-ring-offset\)/);
    expect(rules[0]).toMatch(/var\(--meltdown-color-focus-ring\)/);
    expect(css).not.toMatch(/box-shadow/);
  });

  it("defines hover and active states and uses no color or size literals", () => {
    expect(css).toMatch(/:hover/);
    expect(css).toMatch(/:active/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\d+px|rgb\(|hsl\(/);
  });

  it("uses the body font at label weight", () => {
    expect(css).toMatch(/font-family:\s*var\(--meltdown-font-body\)/);
    expect(css).toMatch(/font-weight:\s*var\(--meltdown-font-weight-label\)/);
  });
});
