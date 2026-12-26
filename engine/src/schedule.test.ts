import { describe, expect, it } from "vitest";
import { buildSchedule } from "./schedule.js";
import type { EngineInput, EngineOkResult } from "./types.js";

/**
 * Hand-computed fixture: $1,200.00 at 12% (1% per month), $400.00 P&I,
 * reference month November 2024.
 *   m1: interest 1200, principal 38800, end 81200
 *   m2: interest  812, principal 39188, end 42012
 *   m3: interest  420 (420.12), principal 39580, end 2432
 *   m4: interest   24 (24.32), final payment 2456, principal 2432, end 0
 * Total interest 2456.
 */
const BASE: EngineInput = {
  balancePennies: 120000,
  piPaymentPennies: 40000,
  rateTenThousandths: 120000,
  referenceMonth: 11,
  referenceYear: 2024,
};

function ok(input: EngineInput): EngineOkResult {
  const r = buildSchedule(input);
  if (!r.ok) throw new Error(`expected ok result, got ${r.error}`);
  return r;
}

describe("P&I payment drives the schedule (Req 8.2, 8.4)", () => {
  it("splits a derived P&I payment into interest and principal", () => {
    // App layer derives P&I = total 65000 - escrow 25000 = 40000 (Req 8.2).
    const total = 65000;
    const escrow = 25000;
    const r = ok({
      ...BASE,
      piPaymentPennies: total - escrow,
      escrowPennies: escrow,
    });
    const [m1, m2, m3, m4] = r.schedule;
    expect([
      m1.interestPennies,
      m1.principalPennies,
      m1.endBalancePennies,
    ]).toEqual([1200, 38800, 81200]);
    expect([
      m2.interestPennies,
      m2.principalPennies,
      m2.endBalancePennies,
    ]).toEqual([812, 39188, 42012]);
    expect([
      m3.interestPennies,
      m3.principalPennies,
      m3.endBalancePennies,
    ]).toEqual([420, 39580, 2432]);
    expect([
      m4.interestPennies,
      m4.principalPennies,
      m4.endBalancePennies,
    ]).toEqual([24, 2432, 0]);
    expect(r.monthsScheduled).toBe(4);
  });
});

describe("monthly interest rounds half-up per row (Req 8.3)", () => {
  it("rounds 10.5 up to 11 and 5.61 to 6 and 0.67 to 1", () => {
    // 1050 pennies at 1%/month = 10.5 -> 11; 561 -> 5.61 -> 6; 67 -> 0.67 -> 1.
    const r = ok({ ...BASE, balancePennies: 1050, piPaymentPennies: 500 });
    expect(r.schedule.map((row) => row.interestPennies)).toEqual([11, 6, 1]);
    expect(r.schedule.map((row) => row.endBalancePennies)).toEqual([
      561, 67, 0,
    ]);
  });
});

describe("final payment absorbs the remainder (Req 8.5, 8.11)", () => {
  it("ends at exactly zero, with the last payment smaller than the P&I payment", () => {
    const r = ok(BASE);
    const last = r.schedule[r.schedule.length - 1];
    expect(last.endBalancePennies).toBe(0);
    expect(last.interestPennies + last.principalPennies).toBe(2456);
    expect(last.interestPennies + last.principalPennies).toBeLessThan(40000);
  });

  it("stops scheduling once the balance is zero (Req 8.11)", () => {
    const r = ok(BASE);
    expect(r.schedule).toHaveLength(4);
    expect(
      r.schedule.slice(0, -1).every((row) => row.endBalancePennies > 0),
    ).toBe(true);
  });
});

describe("escrow never reduces the balance (Req 8.6)", () => {
  it("carries escrow on every row and leaves balances unchanged", () => {
    const withEscrow = ok({ ...BASE, escrowPennies: 25000 });
    const without = ok(BASE);
    expect(
      withEscrow.schedule.every((row) => row.escrowPennies === 25000),
    ).toBe(true);
    expect(withEscrow.schedule.map((row) => row.endBalancePennies)).toEqual(
      without.schedule.map((row) => row.endBalancePennies),
    );
  });
});

describe("zero interest rate (Req 8.18)", () => {
  it("has zero interest each month and reduces principal by the full payment", () => {
    const r = ok({
      ...BASE,
      balancePennies: 100000,
      piPaymentPennies: 30000,
      rateTenThousandths: 0,
    });
    expect(r.schedule.map((row) => row.interestPennies)).toEqual([0, 0, 0, 0]);
    expect(r.schedule.map((row) => row.principalPennies)).toEqual([
      30000, 30000, 30000, 10000,
    ]);
  });
});

describe("reference-date mapping (Req 8.16, 8.17)", () => {
  it("advances the calendar one month per row and reports the final row as payoff", () => {
    const r = ok(BASE);
    expect(
      r.schedule.map((row) => [row.calendarMonth, row.calendarYear]),
    ).toEqual([
      [11, 2024],
      [12, 2024],
      [1, 2025],
      [2, 2025],
    ]);
    expect([r.payoffMonth, r.payoffYear]).toEqual([2, 2025]);
  });

  it("does not depend on the system clock (Req 8.16)", () => {
    expect(buildSchedule(BASE)).toEqual(buildSchedule(BASE));
  });
});

describe("extra principal (Req 9.2, 9.3)", () => {
  it("shortens the loan and reports interest saved against the baseline", () => {
    // Payment 50000: m1 1200/48800/71200; m2 712/49288/21912; m3 219 + 21912 final.
    const r = ok({ ...BASE, extraPrincipalPennies: 10000 });
    expect(r.schedule.map((row) => row.interestPennies)).toEqual([
      1200, 712, 219,
    ]);
    expect(r.schedule.map((row) => row.principalPennies)).toEqual([
      48800, 49288, 21912,
    ]);
    expect(r.interestSavedPennies).toBe(2456 - 2131);
    expect(r.fewerPayments).toBe(1);
    expect([r.payoffMonth, r.payoffYear]).toEqual([1, 2025]);
  });

  it("is identical to the baseline when extra principal is zero (Req 8.15)", () => {
    const baseline = ok(BASE);
    const zero = ok({ ...BASE, extraPrincipalPennies: 0, lumpSumPennies: 0 });
    expect(zero).toEqual(baseline);
    expect(zero.interestSavedPennies).toBe(0);
    expect(zero.pmiAvoidedPennies).toBe(0);
    expect(zero.fewerPayments).toBe(0);
  });
});

describe("lump sum applies at the next payment (Req 8.12, 10.2)", () => {
  it("applies the lump sum to principal in the first row", () => {
    // m1: interest 1200, principal 40000-1200+50000 = 88800, end 31200.
    // m2: interest 312, final principal 31200.
    const r = ok({ ...BASE, lumpSumPennies: 50000 });
    expect(r.schedule.map((row) => row.principalPennies)).toEqual([
      88800, 31200,
    ]);
    expect(r.schedule.map((row) => row.interestPennies)).toEqual([1200, 312]);
    expect(r.interestSavedPennies).toBe(2456 - 1512);
    expect(r.fewerPayments).toBe(2);
  });

  it("pays off at the next payment when the lump sum covers the balance", () => {
    for (const lump of [120000, 500000]) {
      const r = ok({ ...BASE, lumpSumPennies: lump });
      expect(r.schedule).toHaveLength(1);
      expect(r.schedule[0].endBalancePennies).toBe(0);
      expect(r.schedule[0].principalPennies).toBe(120000);
      expect([r.payoffMonth, r.payoffYear]).toEqual([11, 2024]);
    }
  });
});

describe("PMI on schedule rows (Req 8.7, 8.13)", () => {
  it("carries PMI on every row when no cutoff input is supplied", () => {
    const r = ok({ ...BASE, pmiPennies: 10000 });
    expect(r.schedule.map((row) => row.pmiPennies)).toEqual([
      10000, 10000, 10000, 10000,
    ]);
    expect(r.pmiAutoTerminationMonth).toBeUndefined();
  });

  it("stops PMI after the first baseline month at or below 78% of home value (Req 8.8)", () => {
    // Home 101500: 78% = 79170; baseline end balances 81200, 42012 -> cutoff month 2.
    const r = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
    });
    expect(r.schedule.map((row) => row.pmiPennies)).toEqual([
      10000, 10000, 0, 0,
    ]);
    expect([r.pmiAutoTerminationMonth, r.pmiAutoTerminationYear]).toEqual([
      12, 2024,
    ]);
  });

  it("terminates PMI at the loan-term midpoint when no home value is given (Req 8.9)", () => {
    const r = ok({ ...BASE, pmiPennies: 10000, loanTermMonths: 6 });
    expect(r.schedule.map((row) => row.pmiPennies)).toEqual([
      10000, 10000, 10000, 0,
    ]);
  });

  it("uses the earlier of the 78% month and the midpoint (Req 8.8, 8.9)", () => {
    const early = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
      loanTermMonths: 2,
    });
    expect(early.schedule.map((row) => row.pmiPennies)).toEqual([
      10000, 0, 0, 0,
    ]);
    const late = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
      loanTermMonths: 100,
    });
    expect(late.schedule.map((row) => row.pmiPennies)).toEqual([
      10000, 10000, 0, 0,
    ]);
  });
});

describe("PMI request date (Req 11.1, 11.2)", () => {
  it("reports the first baseline month at or below 80% of home value", () => {
    // Home 101500: 80% = 81200 exactly equals row 1 end balance (inclusive).
    const r = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
    });
    expect([r.pmiRequestMonth, r.pmiRequestYear]).toEqual([11, 2024]);
  });

  it("is omitted without PMI, without home value, or when balance is already at 80%", () => {
    expect(
      ok({ ...BASE, originalHomeValuePennies: 101500 }).pmiRequestMonth,
    ).toBeUndefined();
    expect(ok({ ...BASE, pmiPennies: 10000 }).pmiRequestMonth).toBeUndefined();
    const already = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 150000,
    });
    expect(already.pmiRequestMonth).toBeUndefined();
  });
});

describe("PMI avoided (Req 9.2, 10.3)", () => {
  it("counts PMI for the payments eliminated when PMI runs for the whole loan", () => {
    const r = ok({ ...BASE, pmiPennies: 10000, extraPrincipalPennies: 10000 });
    expect(r.pmiAvoidedPennies).toBe(10000);
  });

  it("counts only PMI the baseline would have paid past the accelerated payoff", () => {
    // Cutoff month 2. Payoff in one row leaves one baseline PMI payment unpaid.
    const r = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
      lumpSumPennies: 200000,
    });
    expect(r.pmiAvoidedPennies).toBe(10000);
    // Payoff after the cutoff avoids no PMI.
    const slow = ok({
      ...BASE,
      pmiPennies: 10000,
      originalHomeValuePennies: 101500,
      extraPrincipalPennies: 10000,
    });
    expect(slow.pmiAvoidedPennies).toBe(0);
  });
});

describe("error results (Req 8.10, 8.14)", () => {
  it("returns INSUFFICIENT_PAYMENT when P&I does not exceed first-month interest", () => {
    expect(buildSchedule({ ...BASE, piPaymentPennies: 1200 })).toEqual({
      ok: false,
      error: "INSUFFICIENT_PAYMENT",
    });
    expect(buildSchedule({ ...BASE, piPaymentPennies: 1000 })).toEqual({
      ok: false,
      error: "INSUFFICIENT_PAYMENT",
    });
  });

  it("returns INSUFFICIENT_PAYMENT for a zero payment at zero rate (Req 8.10, 8.18)", () => {
    const r = buildSchedule({
      ...BASE,
      piPaymentPennies: 0,
      rateTenThousandths: 0,
    });
    expect(r).toEqual({ ok: false, error: "INSUFFICIENT_PAYMENT" });
  });

  it("returns NO_PAYOFF when 1200 payments cannot retire the balance", () => {
    // Interest is 1,000,000 pennies; paying 1 penny of principal per month never finishes.
    const r = buildSchedule({
      ...BASE,
      balancePennies: 100_000_000,
      piPaymentPennies: 1_000_001,
    });
    expect(r).toEqual({ ok: false, error: "NO_PAYOFF" });
  });

  it("allows a payoff that lands exactly on payment 1200 (Req 8.14)", () => {
    const r = buildSchedule({
      ...BASE,
      balancePennies: 1200,
      piPaymentPennies: 1,
      rateTenThousandths: 0,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.monthsScheduled).toBe(1200);
    const over = buildSchedule({
      ...BASE,
      balancePennies: 1201,
      piPaymentPennies: 1,
      rateTenThousandths: 0,
    });
    expect(over).toEqual({ ok: false, error: "NO_PAYOFF" });
  });
});
