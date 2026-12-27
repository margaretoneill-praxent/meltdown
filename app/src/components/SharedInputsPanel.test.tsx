import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SharedInputsPanel } from "./SharedInputsPanel";
import { useMortgageInputs } from "../state/mortgageInputs";

const TOTAL_LABEL = "Total monthly payment (principal, interest, escrow, PMI)";

function Harness() {
  const { inputs, setField, reset } = useMortgageInputs();
  return (
    <>
      <SharedInputsPanel inputs={inputs} onChange={setField} />
      <button type="button" onClick={reset}>
        test-reset
      </button>
      <output data-testid="state">{JSON.stringify(inputs)}</output>
    </>
  );
}

function stateOf(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId("state").textContent ?? "{}");
}

describe("SharedInputsPanel fields (Req 2.2)", () => {
  it("renders every field with its accessible label (Req 2.2)", () => {
    render(<Harness />);
    for (const name of [
      /Loan name/,
      /Current loan balance/,
      /Annual interest rate/,
      /Monthly escrow/,
      /Monthly PMI/,
      /Original home value/,
      /Loan term in months/,
    ]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    const startMonth = screen.getByLabelText("Start month for the new payment");
    expect(startMonth).toHaveAttribute("type", "text");
    expect(startMonth).toHaveAttribute("placeholder", "MM/YYYY");
    expect(
      screen.getByRole("button", { name: "Choose month and year" }),
    ).toBeInTheDocument();
  });

  it("groups fields in labeled fieldsets (Req 2.2)", () => {
    render(<Harness />);
    expect(screen.getAllByRole("group").length).toBeGreaterThanOrEqual(3);
  });

  it("marks balance, total payment, and rate as required and the rest optional (Req 2.2)", () => {
    render(<Harness />);
    expect(screen.getByLabelText(/Current loan balance/)).toBeRequired();
    expect(screen.getByLabelText(/Total monthly payment/)).toBeRequired();
    expect(screen.getByLabelText(/Annual interest rate/)).toBeRequired();
    for (const name of [
      /Loan name/,
      /Monthly escrow/,
      /Monthly PMI/,
      /Original home value/,
      /Loan term in months/,
    ]) {
      expect(screen.getByLabelText(name)).not.toBeRequired();
    }
  });
});

describe("SharedInputsPanel labels (Req 2.10)", () => {
  it("shows the exact total monthly payment label (Req 2.10)", () => {
    render(<Harness />);
    const input = screen.getByLabelText(/Total monthly payment/);
    const label = document.querySelector(`label[for="${input.id}"]`);
    expect(label?.textContent?.replace(/\*$/, "")).toBe(TOTAL_LABEL);
  });

  it("labels escrow and PMI as optional parts of the total (Req 2.10)", () => {
    render(<Harness />);
    expect(
      screen.getByLabelText(
        /Monthly escrow \(taxes and insurance\), optional, included in total payment/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        /Monthly PMI \(mortgage insurance\), optional, included in total payment/,
      ),
    ).toBeInTheDocument();
  });

  it("explains home value and term are only used for PMI (Req 2.2)", () => {
    render(<Harness />);
    expect(screen.getByText(/only used for PMI/i)).toBeInTheDocument();
  });

  it("titles the section 'Start date' with the Start Month label and help text (Req 2.9)", () => {
    render(<Harness />);
    const legend = screen.getByText("Start date");
    expect(legend.tagName).toBe("LEGEND");
    const field = screen.getByLabelText("Start month for the new payment");
    expect(field).not.toBeRequired();
    expect(
      screen.getByText(
        "The month your extra principal or lump sum starts. Payoff dates are counted from this month.",
      ),
    ).toBeInTheDocument();
    // Always filled, so no optional marker on the label (Req 2.9).
    const label = document.querySelector(`label[for="${field.id}"]`);
    expect(label?.textContent).toBe("Start month for the new payment");
  });

  it("no longer shows 'Payoff date' or 'Reference month' wording in the panel (Req 2.9)", () => {
    render(<Harness />);
    expect(screen.queryByText(/payoff date \(optional\)/i)).toBeNull();
    expect(screen.queryByText("Payoff date")).not.toBeInTheDocument();
    expect(screen.queryByText(/reference month/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/reference month/i)).not.toBeInTheDocument();
  });
});

describe("SharedInputsPanel shared state wiring (Req 2.5)", () => {
  it("writes typed values (Req 2.5) into the state held outside the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByLabelText(/Loan name/), "Home");
    await user.type(screen.getByLabelText(/Current loan balance/), "250000");
    await user.type(screen.getByLabelText(/Total monthly payment/), "1800.50");
    await user.type(screen.getByLabelText(/Monthly escrow/), "300");
    await user.type(screen.getByLabelText(/Monthly PMI/), "75");
    await user.type(screen.getByLabelText(/Annual interest rate/), "5.125");
    await user.type(screen.getByLabelText(/Original home value/), "300000");
    await user.type(screen.getByLabelText(/Loan term in months/), "360");

    expect(stateOf()).toMatchObject({
      loanName: "Home",
      balancePennies: 25000000,
      totalPaymentPennies: 180050,
      escrowPennies: 30000,
      pmiPennies: 7500,
      ratePercentScaled: 51250,
      originalHomeValuePennies: 30000000,
      loanTermMonths: 360,
    });
  });

  it("emits a Start Month (Req 2.2) and year from the picker", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(
      screen.getByLabelText("Start month for the new payment"),
      "032026",
    );
    expect(stateOf().startMonth).toEqual({ month: 3, year: 2026 });
  });

  it("shows an error and emits null (Req 2.2) for a loan term outside 1 to 600", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const term = screen.getByLabelText(/Loan term in months/);
    await user.type(term, "601");
    expect(stateOf().loanTermMonths).toBeNull();
    expect(term).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/between 1 and 600/i)).toBeInTheDocument();
    await user.clear(term);
    await user.type(term, "600");
    expect(stateOf().loanTermMonths).toBe(600);
    expect(screen.queryByText(/between 1 and 600/i)).not.toBeInTheDocument();
  });

  it("masks non-digit (Req 2.2) characters in the loan term", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const term = screen.getByLabelText(/Loan term in months/);
    await user.type(term, "3a6.0");
    expect(term).toHaveValue("360");
  });

  it("clears every field (Req 2.5) when the state is reset", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText(/Current loan balance/), "1000");
    await user.type(screen.getByLabelText(/Loan term in months/), "120");
    await user.type(screen.getByLabelText(/Loan name/), "Home");
    await user.click(screen.getByRole("button", { name: "test-reset" }));
    expect(screen.getByLabelText(/Current loan balance/)).toHaveValue("");
    expect(screen.getByLabelText(/Loan term in months/)).toHaveValue("");
    expect(screen.getByLabelText(/Loan name/)).toHaveValue("");
  });
});
