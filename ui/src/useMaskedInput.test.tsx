import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { formatMoneyLive, formatPercentLive } from "./liveFormat";
import { formatMoney, parseMoney } from "./money";
import { formatPercent, parsePercent } from "./percent";
import { useMaskedInput } from "./useMaskedInput";

interface HarnessProps {
  kind: "money" | "percent";
  value?: number | null;
  normalize?: boolean;
}

function Harness({ kind, value, normalize = false }: HarnessProps) {
  const money = kind === "money";
  const [emitted, setEmitted] = useState<number | null>(null);
  const { inputProps } = useMaskedInput<number>({
    value,
    format: money ? formatMoneyLive : formatPercentLive,
    toText: (v) => (v == null ? "" : money ? formatMoney(v) : formatPercent(v)),
    matches: (text, v) =>
      (money ? parseMoney(text) : parsePercent(text)) === (v ?? null),
    onTextChange: (text) =>
      setEmitted(money ? parseMoney(text) : parsePercent(text)),
    normalize: normalize
      ? (text) => {
          const parsed = money ? parseMoney(text) : parsePercent(text);
          if (parsed === null) return text;
          return money ? formatMoney(parsed) : formatPercent(parsed);
        }
      : undefined,
  });
  return (
    <>
      <input aria-label="field" {...inputProps} />
      <output aria-label="emitted">{String(emitted)}</output>
    </>
  );
}

function field(): HTMLInputElement {
  return screen.getByLabelText("field") as HTMLInputElement;
}

describe("useMaskedInput", () => {
  it("restores the caret after reformatting a mid-text edit (Req 5.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="money" />);
    await user.type(field(), "1234");
    expect(field().value).toBe("$1,234");
    field().setSelectionRange(2, 2);
    await user.keyboard("5");
    expect(field().value).toBe("$15,234");
    expect(field().selectionStart).toBe(3);
  });

  it("emits the formatted text through onTextChange (Req 5.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="money" />);
    await user.type(field(), "12.5");
    expect(screen.getByLabelText("emitted").textContent).toBe("1250");
  });

  it("keeps the caret before the percent sign while typing (Req 6.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="percent" />);
    await user.type(field(), "5");
    expect(field().value).toBe("5%");
    expect(field().selectionStart).toBe(1);
  });

  it("Backspace on a comma removes the neighboring digit (Req 5.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="money" />);
    await user.type(field(), "1234");
    field().setSelectionRange(3, 3);
    await user.keyboard("{Backspace}");
    expect(field().value).toBe("$234");
  });

  it("Delete on a comma removes the neighboring digit (Req 5.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="money" />);
    await user.type(field(), "1234");
    field().setSelectionRange(2, 2);
    await user.keyboard("{Delete}");
    expect(field().value).toBe("$134");
  });

  it("Backspace beside the percent sign removes the last digit (Req 6.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="percent" />);
    await user.type(field(), "5.1");
    await user.keyboard("{Backspace}");
    expect(field().value).toBe("5.%");
  });

  it("syncs a changed value prop while the field is not focused (Req 7.2)", () => {
    const { rerender } = render(<Harness kind="money" value={1000} />);
    expect(field().value).toBe("$10.00");
    rerender(<Harness kind="money" value={2550} />);
    expect(field().value).toBe("$25.50");
  });

  it("does not overwrite the text while the field is focused (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness kind="money" value={1000} />);
    await user.click(field());
    rerender(<Harness kind="money" value={2550} />);
    expect(field().value).toBe("$10.00");
  });

  it("clears the text when a controlled value becomes null (Req 7.2)", () => {
    const { rerender } = render(<Harness kind="percent" value={51250} />);
    expect(field().value).toBe("5.125%");
    rerender(<Harness kind="percent" value={null} />);
    expect(field().value).toBe("");
  });

  it("leaves an uncontrolled field alone (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness kind="money" />);
    await user.type(field(), "7");
    await user.tab();
    rerender(<Harness kind="money" />);
    expect(field().value).toBe("$7");
  });

  it("normalizes the text on blur (Req 5.1)", async () => {
    const user = userEvent.setup();
    render(<Harness kind="money" normalize />);
    await user.type(field(), "7");
    await user.tab();
    expect(field().value).toBe("$7.00");
  });
});
