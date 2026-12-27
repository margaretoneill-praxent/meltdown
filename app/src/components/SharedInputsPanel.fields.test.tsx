import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { initialState } from "../state/mortgageInputs";
import { SharedInputsPanel } from "./SharedInputsPanel";

describe("SharedInputsPanel shared controls (Req 2.6, 3.13, 3.14)", () => {
  it("'Clear all inputs' is the shared Button component (Req 2.6, 3.14)", async () => {
    const onReset = vi.fn();
    render(
      <SharedInputsPanel
        inputs={initialState}
        onChange={() => {}}
        onReset={onReset}
      />,
    );
    const button = screen.getByRole("button", { name: "Clear all inputs" });
    expect(button).toHaveClass("meltdown-button");
    expect(button).toHaveAttribute("type", "button");
    await userEvent.click(button);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("loan name and loan term use the approved input field styling (Req 3.13, 3.14)", () => {
    render(<SharedInputsPanel inputs={initialState} onChange={() => {}} />);
    for (const label of [/Loan name/, /Loan term in months/]) {
      const field = screen.getByLabelText(label);
      expect(field).toHaveClass("meltdown-text-input__field");
      expect(field.parentElement).toHaveClass("meltdown-text-input");
      expect(field).not.toHaveClass("meltdown-money-input__field");
    }
  });

  it("an invalid loan name and loan term show the error state and an ErrorList (Req 3.13, 14.2)", async () => {
    render(
      <SharedInputsPanel
        inputs={{ ...initialState, loanName: "12345" }}
        onChange={() => {}}
      />,
    );
    const name = screen.getByLabelText(/Loan name/);
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name.parentElement).toHaveClass("meltdown-text-input--error");
    expect(screen.getByText(/Don't enter account numbers/)).toBeVisible();

    const term = screen.getByLabelText(/Loan term in months/);
    await userEvent.type(term, "900");
    expect(term).toHaveAttribute("aria-invalid", "true");
    expect(term.parentElement).toHaveClass("meltdown-text-input--error");
  });
});
