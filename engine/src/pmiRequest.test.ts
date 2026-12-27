import { describe, expect, it } from "vitest";
import { buildSchedule } from "./schedule.js";
import type { EngineInput, EngineOkResult } from "./types.js";

/**
 * Same hand-computed fixture as schedule.test.ts: $1,200.00 at 1% per month,
 * $400.00 P&I, reference month November 2024, PMI 10000 pennies per month.
 * Baseline end balances: 81200, 42012, 2432, 0.
 */
const BASE: EngineInput = {
  balancePennies: 120000,
  piPaymentPennies: 40000,
  rateTenThousandths: 120000,
  pmiPennies: 10000,
  referenceMonth: 11,
  referenceYear: 2024,
};

function ok(input: EngineInput): EngineOkResult {
  const r = buildSchedule(input);
  if (!r.ok) throw new Error(`expected ok result, got ${r.error}`);
  return r;
}

function absent(r: EngineOkResult): void {
  expect(r.acceleratedPmiRequestMonth).toBeUndefined();
  expect(r.acceleratedPmiRequestYear).toBeUndefined();
  expect(r.acceleratedPmiRequestIndex).toBeUndefined();
  expect(r.pmiAvoidableByRequestPennies).toBe(0);
}

describe("Accelerated PMI Request Date (Req 11.3)", () => {
  it("moves earlier than the baseline request date with extra principal", () => {
    // Home 90000: 80% = 72000. Baseline ends 81200 (no), 42012 (yes) -> index 2, Dec 2024.
    // Extra 10000: payment 50000, m1 principal 48800, end 71200 <= 72000 -> index 1, Nov 2024.
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    });
    expect([r.pmiRequestMonth, r.pmiRequestYear]).toEqual([12, 2024]);
    expect([
      r.acceleratedPmiRequestMonth,
      r.acceleratedPmiRequestYear,
      r.acceleratedPmiRequestIndex,
    ]).toEqual([11, 2024, 1]);
  });

  it("is month 1 (the Start Month) when a lump sum reaches 80% immediately", () => {
    // Home 101500: 80% = 81200. Lump 50000: m1 principal 88800, end 31200 <= 81200.
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 101500,
      lumpSumPennies: 50000,
    });
    expect([
      r.acceleratedPmiRequestMonth,
      r.acceleratedPmiRequestYear,
      r.acceleratedPmiRequestIndex,
    ]).toEqual([11, 2024, 1]);
  });

  it("equals the baseline request date with zero extra and zero lump", () => {
    // Home 90000: baseline and accelerated both first reach <= 72000 at row 2 (42012).
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 0,
      lumpSumPennies: 0,
    });
    expect([r.pmiRequestMonth, r.pmiRequestYear]).toEqual([12, 2024]);
    expect([
      r.acceleratedPmiRequestMonth,
      r.acceleratedPmiRequestYear,
      r.acceleratedPmiRequestIndex,
    ]).toEqual([12, 2024, 2]);
  });

  it("is absent without a home value", () => {
    absent(ok(BASE));
  });

  it("is absent when the starting balance is already at or below 80%", () => {
    // Home 150000: 80% = 120000 equals the starting balance, so not eligible.
    absent(ok({ ...BASE, originalHomeValuePennies: 150000 }));
    // Home 200000: 80% = 160000 exceeds the starting balance.
    absent(ok({ ...BASE, originalHomeValuePennies: 200000 }));
  });

  it("is absent when PMI is zero", () => {
    absent(ok({ ...BASE, pmiPennies: 0, originalHomeValuePennies: 90000 }));
  });
});

describe("PMI Avoidable by Request (Req 11.5)", () => {
  it("equals PMI times the PMI-carrying accelerated rows after the request month", () => {
    // Home 90000: 78% = 70200, baseline cutoff = row 2 (81200, 42012 <= 70200 at row 2).
    // Extra 10000: request index 1; accelerated rows: 71200, 21912, 0 (3 rows).
    // PMI rows: 1, 2. After index 1 only row 2 carries PMI -> 1 x 10000.
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    });
    expect(r.schedule.map((row) => row.pmiPennies)).toEqual([10000, 10000, 0]);
    expect(r.pmiAvoidableByRequestPennies).toBe(10000);
  });

  it("counts the PMI row after a month-1 request when the cutoff is row 2", () => {
    // Home 101500: 80% = 81200, 78% = 79170 (baseline cutoff row 2).
    // Lump 1 penny: m1 principal 38801, end 81199 <= 81200 -> request index 1.
    // m2 end 42011. PMI rows 1 and 2; only row 2 follows index 1 -> 1 x 10000.
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 101500,
      lumpSumPennies: 1,
    });
    expect(r.acceleratedPmiRequestIndex).toBe(1);
    expect(r.pmiAvoidableByRequestPennies).toBe(10000);
  });

  it("is zero when the automatic cutoff is on the request month", () => {
    // Home 90000, no extra: request index 2, cutoff index 2 -> no PMI after.
    const r = ok({ ...BASE, originalHomeValuePennies: 90000 });
    expect(r.acceleratedPmiRequestIndex).toBe(2);
    expect(r.pmiAvoidableByRequestPennies).toBe(0);
  });

  it("is zero when the automatic cutoff is before the request month", () => {
    // Home 90000, loanTermMonths 2 -> midpoint cutoff 1; request index 2.
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 90000,
      loanTermMonths: 2,
    });
    expect(r.schedule.map((row) => row.pmiPennies)).toEqual([10000, 0, 0, 0]);
    expect(r.acceleratedPmiRequestIndex).toBe(2);
    expect(r.pmiAvoidableByRequestPennies).toBe(0);
  });

  it("is zero without a home value or with zero PMI", () => {
    expect(ok(BASE).pmiAvoidableByRequestPennies).toBe(0);
    expect(
      ok({ ...BASE, pmiPennies: 0, originalHomeValuePennies: 90000 })
        .pmiAvoidableByRequestPennies,
    ).toBe(0);
  });

  it("leaves pmiAvoidedPennies and the baseline request date unchanged (Req 11.3)", () => {
    const r = ok({
      ...BASE,
      originalHomeValuePennies: 90000,
      extraPrincipalPennies: 10000,
    });
    // Baseline PMI rows 1-2 (20000); accelerated rows 1-2 (20000) -> 0 avoided.
    expect(r.pmiAvoidedPennies).toBe(0);
    expect([r.pmiAutoTerminationMonth, r.pmiAutoTerminationYear]).toEqual([
      12, 2024,
    ]);
  });
});
