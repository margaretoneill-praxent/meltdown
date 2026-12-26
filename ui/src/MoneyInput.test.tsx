import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MoneyInput } from "./MoneyInput";

function setup(props: Partial<React.ComponentProps<typeof MoneyInput>> = {}) {
  const onChange = vi.fn();
  render(<MoneyInput label="Loan balance" onChange={onChange} {...props} />);
  const input = screen.getByLabelText(/Loan balance/);
  return {
    onChange,
    input: input as HTMLInputElement,
    user: userEvent.setup(),
  };
}

describe("MoneyInput masking (Req 5.1)", () => {
  it("drops letters, minus signs, and a second decimal point", async () => {
    const { input, user } = setup();
    await user.type(input, "-a1b2.3.4");
    expect(input.value).toBe("12.34");
  });
});

describe("MoneyInput formatted display (Req 5.2)", () => {
  it("shows raw masked text while focused and $#,###.## after blur", async () => {
    const { input, user } = setup();
    await user.type(input, "1234567.5");
    expect(input.value).toBe("1234567.5");
    await user.tab();
    expect(input.value).toBe("$1,234,567.50");
  });

  it("shows raw digits again on focus", async () => {
    const { input, user } = setup();
    await user.type(input, "1234");
    await user.tab();
    expect(input.value).toBe("$1,234.00");
    await user.click(input);
    expect(input.value).toBe("1234.00");
  });

  it("formats an initial value prop", () => {
    setup({ value: 123456 });
    expect(screen.getByLabelText(/Loan balance/)).toHaveValue("$1,234.56");
  });
});

describe("MoneyInput error state (Req 5.3)", () => {
  it("lists passed errors below the input and links them with aria-describedby", () => {
    const { input } = setup({ errors: ["Too small", "Too odd"] });
    expect(input).toHaveAttribute("aria-invalid", "true");
    const list = screen.getByRole("list");
    expect(list).toHaveTextContent("Too small");
    expect(list).toHaveTextContent("Too odd");
    expect(input.getAttribute("aria-describedby")).toBe(list.id);
    expect(
      input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows a message for unparseable text", async () => {
    const { input, user } = setup();
    await user.type(input, ".");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("list")).toBeInTheDocument();
  });

  it("shows a message for more than two decimal places", async () => {
    const { input, user } = setup();
    await user.type(input, "1.234");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("has no error state for valid or empty input", async () => {
    const { input, user } = setup();
    expect(input).toHaveAttribute("aria-invalid", "false");
    await user.type(input, "5");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("MoneyInput required marker (Req 5.4)", () => {
  it("shows a visible marker and aria-required when required", () => {
    const { input } = setup({ required: true });
    expect(input).toHaveAttribute("aria-required", "true");
    expect(screen.getByText("*")).toBeVisible();
  });

  it("shows no marker when not required", () => {
    const { input } = setup();
    expect(input).not.toHaveAttribute("aria-required", "true");
    expect(screen.queryByText("*")).toBeNull();
  });
});

describe("MoneyInput pennies callback (Req 5.5)", () => {
  it("emits integer pennies as the user types", async () => {
    const { onChange, user, input } = setup();
    await user.type(input, "12.5");
    expect(onChange).toHaveBeenLastCalledWith(1250);
    expect(onChange).toHaveBeenCalledWith(1200);
  });

  it("emits null when cleared or invalid", async () => {
    const { onChange, user, input } = setup();
    await user.type(input, "7");
    await user.clear(input);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe("MoneyInput uncontrolled blur keeps formatted text (Req 5.2)", () => {
  it("keeps the formatted value after blur when no value prop is passed", async () => {
    const { input, user } = setup();
    await user.type(input, "1234.5");
    await user.tab();
    expect(input.value).toBe("$1,234.50");
  });
});

describe("MoneyInput controlled reset (Req 2.6, 5.2)", () => {
  function Host() {
    const [v, setV] = useState<number | null>(null);
    return (
      <>
        <button onClick={() => setV(null)}>reset</button>
        <MoneyInput label="Loan balance" value={v} onChange={setV} />
      </>
    );
  }
  it("clears the displayed text when the parent sets value to null", async () => {
    const user = userEvent.setup();
    render(<Host />);
    const input = screen.getByLabelText(/Loan balance/) as HTMLInputElement;
    await user.type(input, "1234.5");
    await user.tab();
    expect(input.value).toBe("$1,234.50");
    await user.click(screen.getByText("reset"));
    expect(input.value).toBe("");
  });
  it("clears when a controlled value changes from a number to null", () => {
    const { rerender } = render(
      <MoneyInput label="Loan balance" value={123456} onChange={() => {}} />,
    );
    rerender(
      <MoneyInput label="Loan balance" value={null} onChange={() => {}} />,
    );
    expect(screen.getByLabelText(/Loan balance/)).toHaveValue("");
  });
});
