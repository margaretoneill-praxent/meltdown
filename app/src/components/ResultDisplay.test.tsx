import { render, screen, within } from "@testing-library/react";
import { buildSchedule } from "@meltdown/engine";
import type { EngineInput, EngineOkResult } from "@meltdown/engine";
import { ResultDisplay } from "./ResultDisplay";
import type { ResultDisplayProps } from "./ResultDisplay";

// $1,200 at 12%, $400 P&I, reference January 2030 (hand-checkable).
const BASE: EngineInput = {
  balancePennies: 120000,
  piPaymentPennies: 40000,
  rateTenThousandths: 120000,
  referenceMonth: 1,
  referenceYear: 2030,
};

function run(overrides: Partial<EngineInput>): EngineOkResult {
  const r = buildSchedule({ ...BASE, ...overrides });
  if (!r.ok) throw new Error("fixture must be payable");
  return r;
}

function renderDisplay(
  result: EngineOkResult | null,
  extra: Partial<ResultDisplayProps> = {},
) {
  const props: ResultDisplayProps = {
    result,
    baselineSchedule: [],
    tool: "extra",
    amountPennies: 10000,
    pmiPennies: 0,
    pmiCutoffKnown: true,
    showEmptyState: result === null,
    ...extra,
  };
  return render(<ResultDisplay {...props} />);
}

describe("ResultDisplay figures (Req 9.2, 9.3, 10.3)", () => {
  it("renders interest saved, fewer payments in months/years, and payoff date", () => {
    // Baseline 4 payments; $100 extra => 3 payments, $3.25 saved, payoff Mar 2030.
    renderDisplay(run({ extraPrincipalPennies: 10000 }));
    const area = screen.getByTestId("results-area");
    expect(within(area).getByRole("heading")).toBeVisible();
    expect(within(area).getByTestId("interest-saved")).toHaveTextContent(
      "$3.25",
    );
    expect(within(area).getByTestId("fewer-payments")).toHaveTextContent(
      "1 fewer payment",
    );
    expect(
      within(area).getByTestId("fewer-payments-duration"),
    ).toHaveTextContent("1 month");
    expect(within(area).getByTestId("payoff-date")).toHaveTextContent(
      "Payoff: March 2030",
    );
    expect(area.querySelector("dl")).not.toBeNull();
  });

  it("says No change when nothing is saved (Req 9.3)", () => {
    renderDisplay(run({ extraPrincipalPennies: 0 }), { amountPennies: 0 });
    expect(screen.getByTestId("fewer-payments")).toHaveTextContent("No change");
    expect(screen.queryByTestId("fewer-payments-duration")).toBeNull();
  });

  it("puts the count and the years-and-months line in separate elements (Req 3.16)", () => {
    renderDisplay(run({ extraPrincipalPennies: 10000 }));
    const count = screen.getByTestId("fewer-payments");
    const duration = screen.getByTestId("fewer-payments-duration");
    expect(count.textContent).toBe("1 fewer payment");
    expect(duration.textContent).toBe("1 month");
    expect(count.contains(duration)).toBe(false);
    expect(
      count.compareDocumentPosition(duration) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("marks the slot for the mascot and chart (task 4.5)", () => {
    renderDisplay(run({ extraPrincipalPennies: 10000 }));
    expect(screen.getByTestId("results-visuals-slot")).toBeInTheDocument();
  });
});

describe("ResultDisplay visuals (Req 3.5, 3.6)", () => {
  function renderWithBaseline() {
    const baseline = buildSchedule({ ...BASE });
    if (!baseline.ok) throw new Error("fixture must be payable");
    return renderDisplay(run({ extraPrincipalPennies: 10000 }), {
      baselineSchedule: baseline.schedule,
    });
  }

  it("shows a large happy yeti in the results slot (Req 3.5)", () => {
    renderWithBaseline();
    const slot = screen.getByTestId("results-visuals-slot");
    const yeti = within(slot).getByRole("img", { name: /yeti/i });
    expect(yeti).toHaveClass("meltdown-yeti--lg");
  });

  it("renders the payoff chart with a captioned data table (Req 3.6)", async () => {
    renderWithBaseline();
    const slot = screen.getByTestId("results-visuals-slot");
    // The chart is a lazy chunk, so it arrives after the first render (Req 1.4).
    const table = await within(slot).findByRole("table", {
      name: /baseline schedule versus accelerated/i,
    });
    expect(
      within(table).getByRole("columnheader", { name: "Baseline balance" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "Accelerated balance" }),
    ).toBeInTheDocument();
    // Both schedules finish in 2030, so there is one yearly row.
    expect(
      within(table).getByRole("rowheader", { name: "2030" }),
    ).toBeVisible();
  });

  it("renders no chart or results yeti in the empty state (Req 3.6)", () => {
    renderDisplay(null);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByTestId("results-visuals-slot")).toBeNull();
  });
});

describe("ResultDisplay PMI Avoided (Req 9.2, 10.3)", () => {
  it("hides PMI Avoided when zero", () => {
    renderDisplay(run({ extraPrincipalPennies: 10000 }));
    expect(screen.queryByTestId("pmi-avoided")).toBeNull();
  });

  it("shows PMI Avoided when over zero", () => {
    // PMI $50 with no cutoff data runs for the whole schedule, so the
    // accelerated schedule pays one fewer PMI payment ($50.00).
    const result = run({ extraPrincipalPennies: 10000, pmiPennies: 5000 });
    expect(result.pmiAvoidedPennies).toBeGreaterThan(0);
    renderDisplay(result, { pmiPennies: 5000 });
    expect(screen.getByTestId("pmi-avoided")).toHaveTextContent("$50.00");
  });
});

describe("ResultDisplay PMI dates (Req 11.1, 11.2)", () => {
  // Home value $1,000 puts 80% at $800 and the balance is $1,200 > $800.
  // Baseline balances: $812.00 after month 1, $420.12 after month 2.
  // Term 2 months => PMI stops after month 1 (Jan 2030); 80% is hit in month 2.
  const withDates: Partial<EngineInput> = {
    pmiPennies: 5000,
    originalHomeValuePennies: 100000,
    loanTermMonths: 2,
  };

  it("shows request and auto-termination dates when the engine returns them", () => {
    const result = run(withDates);
    expect(result.pmiRequestMonth).toBe(2);
    renderDisplay(result, { pmiPennies: 5000 });
    expect(screen.getByTestId("pmi-request-date")).toHaveTextContent(
      "You can ask your servicer to cancel PMI starting February 2030",
    );
    expect(screen.getByTestId("pmi-auto-termination")).toHaveTextContent(
      "January 2030",
    );
  });

  it("hides both dates when PMI is zero in the UI even if fields exist (Req 11.2)", () => {
    const result = run(withDates);
    renderDisplay(result, { pmiPennies: 0 });
    expect(screen.queryByTestId("pmi-request-date")).toBeNull();
    expect(screen.queryByTestId("pmi-auto-termination")).toBeNull();
  });

  it("hides both dates when the engine ran without PMI (Req 11.2)", () => {
    const result = run({
      originalHomeValuePennies: 100000,
      loanTermMonths: 2,
    });
    renderDisplay(result, { pmiPennies: 0 });
    expect(screen.queryByTestId("pmi-request-date")).toBeNull();
    expect(screen.queryByTestId("pmi-auto-termination")).toBeNull();
  });

  it("hides both when PMI has no home value or loan term (Req 11.2)", () => {
    const result = run({ pmiPennies: 5000 });
    renderDisplay(result, { pmiPennies: 5000 });
    expect(screen.queryByTestId("pmi-request-date")).toBeNull();
    expect(screen.queryByTestId("pmi-auto-termination")).toBeNull();
  });

  it("hides the request date when the balance is already at or below 80% (Req 11.1)", () => {
    // Home value $1,500 => 80% is $1,200, not exceeded by the $1,200 balance.
    const result = run({
      pmiPennies: 5000,
      originalHomeValuePennies: 150000,
      loanTermMonths: 2,
    });
    renderDisplay(result, { pmiPennies: 5000 });
    expect(screen.queryByTestId("pmi-request-date")).toBeNull();
    expect(screen.getByTestId("pmi-auto-termination")).toBeVisible();
  });
});

describe("ResultDisplay live region (Req 3.10)", () => {
  it("is mounted with polite/atomic attributes before any result", () => {
    renderDisplay(null);
    const live = screen.getByTestId("results-live");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveAttribute("aria-atomic", "true");
    expect(live).toHaveTextContent("");
    expect(screen.queryByTestId("results-area")).toBeNull();
    expect(screen.getByText(/enter your mortgage details/i)).toBeVisible();
  });

  it("keeps the same element and fills it with a summary when a result arrives", () => {
    const { rerender } = renderDisplay(null);
    const before = screen.getByTestId("results-live");
    rerender(
      <ResultDisplay
        result={run({ extraPrincipalPennies: 10000 })}
        baselineSchedule={[]}
        tool="extra"
        amountPennies={10000}
        pmiPennies={0}
        pmiCutoffKnown={true}
        showEmptyState={false}
      />,
    );
    const after = screen.getByTestId("results-live");
    expect(after).toBe(before);
    expect(after).toHaveTextContent(
      "With $100.00 extra each month you save $3.25 in interest and pay off in March 2030.",
    );
  });

  it("summarizes the lump sum tool (Req 10.3)", () => {
    renderDisplay(run({ lumpSumPennies: 80000 }), {
      tool: "lump",
      amountPennies: 80000,
    });
    expect(screen.getByTestId("results-live")).toHaveTextContent(
      "With a $800.00 lump sum you save $12.44 in interest and pay off in February 2030.",
    );
  });
});

// Hand-checkable PMI fixture shared with engine/src/pmiRequest.test.ts:
// $1,200.00 at 1% per month, $400.00 P&I, November 2024, PMI $100.00.
// Baseline end balances: 81200, 42012, 2432, 0.
const PMI_BASE: EngineInput = {
  ...BASE,
  rateTenThousandths: 120000,
  pmiPennies: 10000,
  referenceMonth: 11,
  referenceYear: 2024,
};

function runPmi(overrides: Partial<EngineInput>): EngineOkResult {
  return run({ ...PMI_BASE, ...overrides });
}

function baselineFor(overrides: Partial<EngineInput>) {
  const r = buildSchedule({
    ...PMI_BASE,
    ...overrides,
    extraPrincipalPennies: 0,
    lumpSumPennies: 0,
  });
  if (!r.ok) throw new Error("fixture must be payable");
  return r.schedule;
}

describe("ResultDisplay accelerated PMI request date (Req 11.4)", () => {
  it("shows the earlier date with 1 month sooner for extra principal (Req 11.4)", () => {
    // Home 90000: baseline request Dec 2024 (index 2), accelerated Nov 2024 (index 1).
    const over = {
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    };
    const result = runPmi(over);
    renderDisplay(result, {
      pmiPennies: 10000,
      baselineSchedule: baselineFor(over),
    });
    expect(
      screen.getByTestId("pmi-accelerated-request-date"),
    ).toHaveTextContent(
      "With your extra payments, you can ask your servicer to cancel PMI starting November 2024, 1 month sooner than your original schedule.",
    );
    expect(screen.getByTestId("pmi-request-date")).toHaveTextContent(
      "starting December 2024",
    );
  });

  it("uses lump sum wording and plural months (Req 11.4, 10.3)", () => {
    // Home 50000: baseline request index 3 (Jan 2025), accelerated index 1 (Nov 2024).
    const over = {
      originalHomeValuePennies: 50000,
      lumpSumPennies: 50000,
    };
    const result = runPmi(over);
    renderDisplay(result, {
      tool: "lump",
      amountPennies: 50000,
      pmiPennies: 10000,
    });
    expect(
      screen.getByTestId("pmi-accelerated-request-date"),
    ).toHaveTextContent(
      "With your lump sum, you can ask your servicer to cancel PMI starting November 2024, 2 months sooner than your original schedule.",
    );
  });

  it("shows only the baseline request line when the dates are equal (Req 11.4)", () => {
    // Home 101500: both schedules reach 80% in month 1.
    const result = runPmi({
      originalHomeValuePennies: 101500,
      lumpSumPennies: 50000,
    });
    expect(result.acceleratedPmiRequestIndex).toBe(1);
    expect(result.pmiRequestMonth).toBe(result.acceleratedPmiRequestMonth);
    renderDisplay(result, { tool: "lump", pmiPennies: 10000 });
    expect(screen.getByTestId("pmi-request-date")).toBeVisible();
    expect(screen.queryByTestId("pmi-accelerated-request-date")).toBeNull();
  });

  it("keeps the automatic termination line (Req 11.4, 11.1)", () => {
    const result = runPmi({
      originalHomeValuePennies: 90000,
      loanTermMonths: 2,
      extraPrincipalPennies: 10000,
    });
    renderDisplay(result, { pmiPennies: 10000 });
    expect(screen.getByTestId("pmi-auto-termination")).toBeVisible();
  });

  it("hides the accelerated line when PMI is zero in the UI (Req 11.2, 11.4)", () => {
    const result = runPmi({
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    });
    renderDisplay(result, { pmiPennies: 0 });
    expect(screen.queryByTestId("pmi-accelerated-request-date")).toBeNull();
  });
});

describe("ResultDisplay PMI avoidable by request (Req 11.5)", () => {
  it("shows a separate labeled figure and the servicer note when above zero (Req 11.5)", () => {
    // Accelerated request index 1; the 78% automatic cutoff falls after
    // month 2, so only row 2 still charges $100.00.
    const result = runPmi({
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    });
    expect(result.pmiAvoidableByRequestPennies).toBe(10000);
    renderDisplay(result, { pmiPennies: 10000 });
    const figure = screen.getByTestId("pmi-avoidable-by-request");
    expect(figure).toHaveTextContent("$100.00");
    expect(
      screen.getByText("PMI you could avoid by requesting cancellation"),
    ).toBeVisible();
    expect(figure.closest("dl")).not.toBeNull();
    expect(screen.getByTestId("pmi-avoidable-note")).toHaveTextContent(
      "Cancellation requires a written request to your servicer and the servicer's approval.",
    );
    // A separate figure: it never reuses the PMI Avoided test id.
    expect(figure).not.toHaveAttribute("data-testid", "pmi-avoided");
  });

  it("is absent when the amount is zero (Req 11.5)", () => {
    // A 2-month term stops PMI after month 1, so nothing is left to avoid.
    const result = runPmi({
      originalHomeValuePennies: 101500,
      lumpSumPennies: 50000,
      loanTermMonths: 2,
    });
    expect(result.pmiAvoidableByRequestPennies).toBe(0);
    renderDisplay(result, { tool: "lump", pmiPennies: 10000 });
    expect(screen.queryByTestId("pmi-avoidable-by-request")).toBeNull();
    expect(screen.queryByTestId("pmi-avoidable-note")).toBeNull();
  });
});

describe("ResultDisplay without a PMI cutoff (Req 11.6, 9.2, 10.3)", () => {
  it("hides PMI Avoided and shows the add-home-value note (Req 11.6)", () => {
    const result = runPmi({ extraPrincipalPennies: 10000 });
    expect(result.pmiAvoidedPennies).toBeGreaterThan(0);
    renderDisplay(result, { pmiPennies: 10000, pmiCutoffKnown: false });
    expect(screen.queryByTestId("pmi-avoided")).toBeNull();
    expect(screen.getByTestId("pmi-cutoff-note")).toHaveTextContent(
      "Add your original home value to see how much PMI you could save.",
    );
    expect(screen.getByTestId("results-live").textContent).not.toMatch(/PMI/);
  });

  it("keeps PMI Avoided when only a loan term is known (Req 9.2)", () => {
    // Term 8 puts the automatic cutoff at month 4, so the 3-payment
    // accelerated schedule skips one PMI payment.
    const result = runPmi({ extraPrincipalPennies: 10000, loanTermMonths: 8 });
    expect(result.pmiAvoidedPennies).toBeGreaterThan(0);
    renderDisplay(result, { pmiPennies: 10000, pmiCutoffKnown: true });
    expect(screen.queryByTestId("pmi-cutoff-note")).toBeNull();
    expect(screen.getByTestId("pmi-avoided")).toBeVisible();
  });

  it("shows no note when PMI is zero (Req 11.6)", () => {
    renderDisplay(run({ extraPrincipalPennies: 10000 }), {
      pmiPennies: 0,
      pmiCutoffKnown: false,
    });
    expect(screen.queryByTestId("pmi-cutoff-note")).toBeNull();
    expect(screen.queryByTestId("pmi-avoided")).toBeNull();
  });
});
