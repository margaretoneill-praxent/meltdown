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
  it("drops letters, minus signs, a second decimal point, and a third decimal", async () => {
    const { input, user } = setup();
    await user.type(input, "-a1b2.3.4");
    expect(input.value).toBe("$12.34");
    await user.type(input, "5");
    expect(input.value).toBe("$12.34");
  });
});

describe("MoneyInput formats as you type (Req 5.1)", () => {
  it("shows the dollar sign and comma groups after every keystroke", async () => {
    const { input, user } = setup();
    await user.click(input);
    const expected = [
      "$1",
      "$12",
      "$123",
      "$1,234",
      "$12,345",
      "$123,456",
      "$1,234,567",
    ];
    for (let i = 0; i < expected.length; i += 1) {
      await user.keyboard(String(i + 1));
      expect(input.value).toBe(expected[i]);
    }
  });

  it("shows a trailing decimal point and partial decimals while typing", async () => {
    const { input, user } = setup();
    await user.type(input, "1234.");
    expect(input.value).toBe("$1,234.");
    await user.type(input, "5");
    expect(input.value).toBe("$1,234.5");
  });

  it("keeps the caret at the end while typing at the end", async () => {
    const { input, user } = setup();
    await user.type(input, "1234");
    expect(input.selectionStart).toBe(input.value.length);
  });

  it("keeps the caret right after a digit inserted mid-string, even when a comma is added", async () => {
    const { input, user } = setup();
    await user.type(input, "123456");
    expect(input.value).toBe("$123,456");
    input.setSelectionRange(5, 5); // just after the comma
    await user.keyboard("9");
    expect(input.value).toBe("$1,239,456");
    expect(input.selectionStart).toBe(6);
  });

  it("keeps the caret after a digit inserted near the start", async () => {
    const { input, user } = setup();
    await user.type(input, "1234");
    input.setSelectionRange(2, 2);
    await user.keyboard("9");
    expect(input.value).toBe("$19,234");
    expect(input.selectionStart).toBe(3);
  });

  it("deletes the digit before a comma when Backspace is pressed right after the comma", async () => {
    const { input, user, onChange } = setup();
    await user.type(input, "1234");
    expect(input.value).toBe("$1,234");
    input.setSelectionRange(3, 3);
    await user.keyboard("{Backspace}");
    expect(input.value).toBe("$234");
    expect(input.selectionStart).toBe(1);
    expect(onChange).toHaveBeenLastCalledWith(23400);
  });

  it("formats pasted text with or without symbols", async () => {
    const { input, user } = setup();
    await user.click(input);
    await user.paste("$1,234.56");
    expect(input.value).toBe("$1,234.56");
    await user.clear(input);
    await user.paste("1234.56");
    expect(input.value).toBe("$1,234.56");
  });
});

describe("MoneyInput formatted display (Req 5.2)", () => {
  it("normalizes to two decimals on blur", async () => {
    const { input, user } = setup();
    await user.type(input, "1234567.5");
    expect(input.value).toBe("$1,234,567.5");
    await user.tab();
    expect(input.value).toBe("$1,234,567.50");
  });

  it("keeps the formatted text when focused again", async () => {
    const { input, user } = setup();
    await user.type(input, "1234");
    await user.tab();
    expect(input.value).toBe("$1,234.00");
    await user.click(input);
    expect(input.value).toBe("$1,234.00");
  });

  it("leaves empty text empty on blur", async () => {
    const { input, user } = setup();
    await user.click(input);
    await user.tab();
    expect(input.value).toBe("");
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
