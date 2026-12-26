import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SharedInputsPanel } from "./SharedInputsPanel";
import { useMortgageInputs } from "../state/mortgageInputs";

function Harness() {
  const { inputs, setField, reset } = useMortgageInputs();
  return (
    <>
      <SharedInputsPanel inputs={inputs} onChange={setField} onReset={reset} />
      <output data-testid="state">{JSON.stringify(inputs)}</output>
    </>
  );
}

function stateOf(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId("state").textContent ?? "{}");
}

describe("loan name account-number error (Req 14.2)", () => {
  it("shows an error below the field with aria wiring for five or more digits (Req 14.2)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const name = screen.getByLabelText(/Loan name/);
    await user.type(name, "Acct 12345");
    expect(name).toHaveAttribute("aria-invalid", "true");
    const message = screen.getByText(/Don't enter account numbers/);
    expect(message).toBeInTheDocument();
    const describedBy = name.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toContain(
      message.closest("ul")?.id ?? "missing",
    );
  });

  it("shows no error for four digits or a nickname (Req 14.2)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const name = screen.getByLabelText(/Loan name/);
    await user.type(name, "Unit 1234");
    expect(name).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(/Don't enter account numbers/)).toBeNull();
  });

  it("clears the error when the digits are removed (Req 14.2)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const name = screen.getByLabelText(/Loan name/);
    await user.type(name, "12345");
    await user.clear(name);
    await user.type(name, "Main house");
    expect(screen.queryByText(/Don't enter account numbers/)).toBeNull();
    expect(stateOf().loanName).toBe("Main house");
  });
});

describe("Clear/Reset control (Req 2.6)", () => {
  it("clears a valid value, an invalid draft, and an invalid term draft (Req 2.6)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const balance = screen.getByLabelText(/Current loan balance/);
    const escrow = screen.getByLabelText(/Monthly escrow/);
    const term = screen.getByLabelText(/Loan term in months/);
    await user.type(balance, "1000");
    await user.type(escrow, ".");
    await user.type(term, "601");
    expect(escrow).toHaveValue("$.");
    expect(stateOf().escrowPennies).toBeNull();

    await user.click(screen.getByRole("button", { name: /clear all inputs/i }));

    expect(screen.getByLabelText(/Current loan balance/)).toHaveValue("");
    expect(screen.getByLabelText(/Monthly escrow/)).toHaveValue("");
    expect(screen.getByLabelText(/Loan term in months/)).toHaveValue("");
    expect(screen.getByLabelText(/Loan name/)).toHaveValue("");
    expect(stateOf().balancePennies).toBeNull();
  });

  it("is a non-submitting button (Req 2.6)", () => {
    render(<Harness />);
    expect(
      screen.getByRole("button", { name: /clear all inputs/i }),
    ).toHaveAttribute("type", "button");
  });
});
