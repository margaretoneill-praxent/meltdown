import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PercentInput } from "./PercentInput";

function setup(props: Partial<React.ComponentProps<typeof PercentInput>> = {}) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(
    <PercentInput
      label="Annual interest rate"
      onChange={onChange}
      {...props}
    />,
  );
  const input = screen.getByLabelText(
    /Annual interest rate/,
  ) as HTMLInputElement;
  return { onChange, user, input };
}

describe("PercentInput masking (Req 6.1)", () => {
  it("drops letters, symbols, and minus signs while typing", async () => {
    const { user, input } = setup();
    await user.type(input, "-a5b.$1%");
    expect(input.value).toBe("5.1%");
  });

  it("accepts at most one decimal point", async () => {
    const { user, input } = setup();
    await user.type(input, "5.1.2");
    expect(input.value).toBe("5.12%");
  });
});

describe("PercentInput display (Req 6.2)", () => {
  it("shows the percent sign after every keystroke and keeps it on blur and focus", async () => {
    const { user, input } = setup();
    await user.click(input);
    const steps = ["6%", "6.%", "6.1%", "6.12%", "6.125%"];
    const keys = ["6", ".", "1", "2", "5"];
    for (let i = 0; i < keys.length; i += 1) {
      await user.keyboard(keys[i]);
      expect(input.value).toBe(steps[i]);
    }
    await user.tab();
    expect(input.value).toBe("6.125%");
    await user.click(input);
    expect(input.value).toBe("6.125%");
  });
  it("keeps entered zeros while typing and trims trailing zeros on blur (Req 6.2)", async () => {
    const { user, input } = setup();
    await user.type(input, "6.1000");
    expect(input.value).toBe("6.1000%");
    await user.tab();
    expect(input.value).toBe("6.1%");
    await user.click(input);
    await user.clear(input);
    await user.type(input, "6.0");
    expect(input.value).toBe("6.0%");
    await user.tab();
    expect(input.value).toBe("6%");
  });
  it("formats pasted text with or without a percent sign (Req 6.1)", async () => {
    const { user, input } = setup();
    await user.click(input);
    await user.paste("6.125%");
    expect(input.value).toBe("6.125%");
    await user.clear(input);
    await user.paste("6.125");
    expect(input.value).toBe("6.125%");
  });

  it("preserves four decimals of entered precision", async () => {
    const { user, input } = setup();
    await user.type(input, "4.0625");
    await user.tab();
    expect(input.value).toBe("4.0625%");
  });

  it("formats an initial value", () => {
    const { input } = setup({ value: 51250 });
    expect(input.value).toBe("5.125%");
  });
});

describe("PercentInput zero is valid (Req 6.5)", () => {
  it("emits 0 and shows no error for zero", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "0");
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input.value).toBe("0%");
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("PercentInput error state (Req 6.3)", () => {
  it("flags values above 30 percent with messages below, linked by aria-describedby", async () => {
    const { user, input } = setup();
    await user.type(input, "30.0001");
    expect(input.value).toBe("30.0001%");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const list = screen.getByRole("list");
    expect(list).toHaveTextContent(/30/);
    expect(input.getAttribute("aria-describedby")).toBe(list.id);
    expect(
      input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("accepts exactly 30 percent", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "30");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(onChange).toHaveBeenLastCalledWith(300000);
  });

  it("ignores a fifth decimal digit instead of flagging it (Req 6.1)", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "5.12345");
    expect(input.value).toBe("5.1234%");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(onChange).toHaveBeenLastCalledWith(51234);
  });

  it("flags a lone decimal point as unparseable", async () => {
    const { user, input } = setup();
    await user.type(input, ".");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("honors a custom max", async () => {
    const { user, input } = setup({ max: 100000 });
    await user.type(input, "10.5");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("renders consumer-supplied errors", () => {
    setup({ errors: ["Rate is required"] });
    expect(screen.getByRole("list")).toHaveTextContent("Rate is required");
  });

  it("emits null for an invalid value", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "45");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe("PercentInput scaled callback (Req 6.4)", () => {
  it("emits the value scaled by ten thousand", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "5.125");
    expect(onChange).toHaveBeenLastCalledWith(51250);
  });

  it("emits null when cleared", async () => {
    const { user, input, onChange } = setup();
    await user.type(input, "6");
    await user.clear(input);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe("PercentInput required marker and labeling (Req 6.1, 6.3)", () => {
  it("shows a required marker and aria-required when required", () => {
    const { input } = setup({ required: true });
    expect(input).toHaveAttribute("aria-required", "true");
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("omits the marker when optional", () => {
    const { input } = setup();
    expect(input).not.toHaveAttribute("aria-required");
    expect(screen.queryByText("*")).toBeNull();
  });
});

describe("PercentInput controlled reset (Req 2.6, 6.2)", () => {
  it("clears the displayed text when the parent sets value to null", async () => {
    function Host() {
      const [v, setV] = useState<number | null>(null);
      return (
        <>
          <button onClick={() => setV(null)}>reset</button>
          <PercentInput
            label="Annual interest rate"
            value={v}
            onChange={setV}
          />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Host />);
    const input = screen.getByLabelText(
      /Annual interest rate/,
    ) as HTMLInputElement;
    await user.type(input, "6.5");
    await user.tab();
    expect(input.value).toBe("6.5%");
    await user.click(screen.getByText("reset"));
    expect(input.value).toBe("");
  });
  it("clears when a controlled value changes from a number to null", () => {
    const { rerender } = render(
      <PercentInput
        label="Annual interest rate"
        value={65000}
        onChange={() => {}}
      />,
    );
    rerender(
      <PercentInput
        label="Annual interest rate"
        value={null}
        onChange={() => {}}
      />,
    );
    expect(screen.getByLabelText(/Annual interest rate/)).toHaveValue("");
  });
  it("keeps the formatted text after blur when uncontrolled (Req 6.2)", async () => {
    const { input, user } = setup();
    await user.type(input, "6.5");
    await user.tab();
    expect(input.value).toBe("6.5%");
  });
});

describe("PercentInput caret stays before the percent sign (Req 6.1)", () => {
  it("keeps the caret just before the % while typing at the end", async () => {
    const { user, input } = setup();
    await user.click(input);
    await user.keyboard("6.12");
    expect(input.value).toBe("6.12%");
    expect(input.selectionStart).toBe(4);
    expect(input.selectionEnd).toBe(4);
  });

  it("moves the caret before the % when clicking or pressing End", async () => {
    const { user, input } = setup({ value: 61250 });
    await user.click(input);
    expect(input.selectionStart).toBe(input.value.length - 1);
    await user.keyboard("{Home}");
    expect(input.selectionStart).toBe(0);
    await user.keyboard("{End}");
    expect(input.selectionStart).toBe(input.value.length - 1);
  });

  it("keeps the caret right after a digit inserted mid-string", async () => {
    const { user, input } = setup({ value: 65000 });
    await user.click(input);
    input.setSelectionRange(1, 1);
    await user.keyboard("9");
    expect(input.value).toBe("69.5%");
    expect(input.selectionStart).toBe(2);
  });

  it("backspace with the caret before the % deletes the last digit, not the %", async () => {
    const { user, input } = setup();
    await user.click(input);
    await user.keyboard("6.12");
    await user.keyboard("{Backspace}");
    expect(input.value).toBe("6.1%");
    await user.keyboard("{Backspace}{Backspace}");
    expect(input.value).toBe("6%");
    expect(input.selectionStart).toBe(1);
  });

  it("becomes empty, with no lone %, when the last digit is deleted", async () => {
    const { user, input, onChange } = setup();
    await user.click(input);
    await user.keyboard("6{Backspace}");
    expect(input.value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
