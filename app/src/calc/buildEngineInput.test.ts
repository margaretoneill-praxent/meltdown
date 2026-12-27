import { buildEngineInput } from "./buildEngineInput";
import { initialState } from "../state/mortgageInputs";
import type { MortgageInputs } from "../state/mortgageInputs";

const NOW = new Date(2025, 6, 15); // July 2025, local time

const valid: MortgageInputs = {
  ...initialState,
  balancePennies: 120000,
  totalPaymentPennies: 50000,
  escrowPennies: 7000,
  pmiPennies: 3000,
  ratePercentScaled: 120000,
};

describe("buildEngineInput", () => {
  it("derives P&I as total minus escrow minus PMI (Req 8.2)", () => {
    const r = buildEngineInput(valid, "extra", NOW);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.piPaymentPennies).toBe(40000);
      expect(r.input.balancePennies).toBe(120000);
      expect(r.input.rateTenThousandths).toBe(120000);
      expect(r.input.escrowPennies).toBe(7000);
      expect(r.input.pmiPennies).toBe(3000);
    }
  });

  it("treats missing escrow and PMI as zero (Req 8.2)", () => {
    const r = buildEngineInput(
      { ...valid, escrowPennies: null, pmiPennies: null },
      "extra",
      NOW,
    );
    expect(r.ok && r.input.piPaymentPennies).toBe(50000);
  });

  it("reports a problem when escrow plus PMI equals the total (Req 8.2, 9.4)", () => {
    const r = buildEngineInput(
      { ...valid, escrowPennies: 40000, pmiPennies: 10000 },
      "extra",
      NOW,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join(" ")).toMatch(/escrow plus PMI/i);
  });

  it("reports a problem when escrow plus PMI exceeds the total (Req 8.2, 9.4)", () => {
    const r = buildEngineInput({ ...valid, escrowPennies: 60000 }, "lump", NOW);
    expect(r.ok).toBe(false);
  });

  it("lists every missing required field (Req 9.4)", () => {
    const r = buildEngineInput(initialState, "extra", NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems).toHaveLength(3);
      expect(r.problems.join(" ")).toMatch(/balance/i);
      expect(r.problems.join(" ")).toMatch(/total monthly payment/i);
      expect(r.problems.join(" ")).toMatch(/interest rate/i);
    }
  });

  it("keys each missing required field's message by field (Req 9.6)", () => {
    const r = buildEngineInput(initialState, "extra", NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldProblems).toEqual({
        balance: "Enter the current loan balance.",
        totalPayment: "Enter your total monthly payment.",
        rate: "Enter the annual interest rate.",
      });
      expect(r.problems).toEqual([
        "Enter the current loan balance.",
        "Enter your total monthly payment.",
        "Enter the annual interest rate.",
      ]);
    }
  });

  it("keys only the fields that are missing (Req 9.6)", () => {
    const r = buildEngineInput(
      { ...valid, balancePennies: null },
      "extra",
      NOW,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldProblems).toEqual({
        balance: "Enter the current loan balance.",
      });
    }
  });

  it("puts the escrow-plus-PMI problem on Total monthly payment (Req 9.6)", () => {
    const r = buildEngineInput(
      { ...valid, escrowPennies: 40000, pmiPennies: 10000 },
      "extra",
      NOW,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldProblems).toEqual({
        totalPayment:
          "Escrow plus PMI can't equal or exceed your total monthly payment.",
      });
      expect(r.problems).toEqual([
        "Escrow plus PMI can't equal or exceed your total monthly payment.",
      ]);
    }
  });

  it("rejects a zero balance as not a usable amount (Req 9.4)", () => {
    expect(
      buildEngineInput({ ...valid, balancePennies: 0 }, "extra", NOW).ok,
    ).toBe(false);
  });

  it("accepts a zero rate (Req 6.5, 8.18)", () => {
    const r = buildEngineInput(
      { ...valid, ratePercentScaled: 0 },
      "extra",
      NOW,
    );
    expect(r.ok && r.input.rateTenThousandths).toBe(0);
  });

  it("falls back to the injected current month and year (Req 2.9)", () => {
    const r = buildEngineInput(valid, "extra", NOW);
    expect(r.ok && [r.input.referenceMonth, r.input.referenceYear]).toEqual([
      7, 2025,
    ]);
  });

  it("uses an entered Start Month over the default (Req 2.9)", () => {
    const r = buildEngineInput(
      { ...valid, startMonth: { month: 2, year: 2030 } },
      "extra",
      NOW,
    );
    expect(r.ok && [r.input.referenceMonth, r.input.referenceYear]).toEqual([
      2, 2030,
    ]);
  });

  it("passes only the extra principal on the Extra Principal tab (Req 9.1)", () => {
    const r = buildEngineInput(
      { ...valid, extraPrincipalPennies: 10000, lumpSumPennies: 99900 },
      "extra",
      NOW,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.extraPrincipalPennies).toBe(10000);
      expect(r.input.lumpSumPennies).toBeUndefined();
    }
  });

  it("passes only the lump sum on the Lump Sum tab (Req 10.1)", () => {
    const r = buildEngineInput(
      { ...valid, extraPrincipalPennies: 10000, lumpSumPennies: 99900 },
      "lump",
      NOW,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.lumpSumPennies).toBe(99900);
      expect(r.input.extraPrincipalPennies).toBeUndefined();
    }
  });

  it("treats an empty tool amount as zero (Req 9.1)", () => {
    const r = buildEngineInput(valid, "extra", NOW);
    expect(r.ok && r.input.extraPrincipalPennies).toBe(0);
  });

  it("rejects a negative tool amount (Req 9.1, 10.1)", () => {
    const r = buildEngineInput({ ...valid, lumpSumPennies: -5 }, "lump", NOW);
    expect(r.ok).toBe(false);
  });

  it("passes optional home value and loan term through", () => {
    const r = buildEngineInput(
      {
        ...valid,
        originalHomeValuePennies: 30000000,
        loanTermMonths: 360,
      },
      "extra",
      NOW,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.originalHomeValuePennies).toBe(30000000);
      expect(r.input.loanTermMonths).toBe(360);
    }
  });
});
