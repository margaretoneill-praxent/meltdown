import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/schedule.js";
import type { EngineInput } from "../src/types.js";

/** Independent reference: round-half-up(balance * rate / 12 / 10000 / 100) in BigInt. */
function refInterest(balance: number, rate: number): number {
  const num = BigInt(balance) * BigInt(rate);
  const den = 12_000_000n;
  const q = num / den;
  return Number(2n * (num % den) >= den ? q + 1n : q);
}

const optionals = {
  escrowPennies: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
    nil: undefined,
  }),
  pmiPennies: fc.option(fc.integer({ min: 0, max: 100_000 }), {
    nil: undefined,
  }),
  extraPrincipalPennies: fc.option(fc.integer({ min: 0, max: 5_000_000 }), {
    nil: undefined,
  }),
  lumpSumPennies: fc.option(fc.integer({ min: 0, max: 200_000_000 }), {
    nil: undefined,
  }),
  referenceMonth: fc.integer({ min: 1, max: 12 }),
  referenceYear: fc.integer({ min: 2000, max: 2100 }),
};

const base = { balancePennies: fc.integer({ min: 1_000, max: 100_000_000 }) };

const insufficientInput: fc.Arbitrary<EngineInput> = fc
  .record({
    ...base,
    rateTenThousandths: fc.integer({ min: 0, max: 300_000 }),
    shortfallSeed: fc.double({ min: 0, max: 1, noNaN: true }),
    ...optionals,
  })
  .map(({ shortfallSeed, ...rest }) => {
    const interest = refInterest(rest.balancePennies, rest.rateTenThousandths);
    // Payment between 0 and the first month's interest, inclusive (payment <= interest).
    const pi = Math.floor(shortfallSeed * interest);
    return { ...rest, piPaymentPennies: shortfallSeed > 0.9 ? interest : pi };
  });

const noPayoffInput: fc.Arbitrary<EngineInput> = fc
  .record({
    balancePennies: fc.integer({ min: 50_000_000, max: 100_000_000 }),
    rateTenThousandths: fc.integer({ min: 30_000, max: 60_000 }),
    margin: fc.integer({ min: 1, max: 20 }),
    referenceMonth: fc.integer({ min: 1, max: 12 }),
    referenceYear: fc.integer({ min: 2000, max: 2100 }),
    escrowPennies: optionals.escrowPennies,
    pmiPennies: optionals.pmiPennies,
  })
  .map(({ margin, ...rest }) => ({
    ...rest,
    piPaymentPennies:
      refInterest(rest.balancePennies, rest.rateTenThousandths) + margin,
  }));

const sufficientInput: fc.Arbitrary<EngineInput> = fc
  .record({
    ...base,
    rateTenThousandths: fc.integer({ min: 0, max: 300_000 }),
    ...optionals,
  })
  .map((rest) => ({
    ...rest,
    // Principal of at least balance/300 each month pays off well inside 1200 payments.
    piPaymentPennies:
      refInterest(rest.balancePennies, rest.rateTenThousandths) +
      Math.ceil(rest.balancePennies / 300),
  }));

describe("Property 8: generated error conditions (Req 8.10, 8.14)", () => {
  // **Validates: Requirements 8.10, 8.14**
  it("returns INSUFFICIENT_PAYMENT when P&I does not exceed first-month interest, even with extra/lump (Req 8.10)", () => {
    fc.assert(
      fc.property(insufficientInput, (input) => {
        expect(buildSchedule(input)).toEqual({
          ok: false,
          error: "INSUFFICIENT_PAYMENT",
        });
      }),
      { numRuns: 200 },
    );
  });

  it("returns NO_PAYOFF when the payment barely exceeds interest and 1200 payments cannot finish (Req 8.14)", () => {
    fc.assert(
      fc.property(noPayoffInput, (input) => {
        expect(buildSchedule(input)).toEqual({ ok: false, error: "NO_PAYOFF" });
      }),
      { numRuns: 100 },
    );
  });

  it("returns ok for clearly sufficient payments (Req 8.10, 8.14)", () => {
    fc.assert(
      fc.property(sufficientInput, (input) => {
        const result = buildSchedule(input);
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.schedule.length).toBeLessThanOrEqual(1200);
      }),
      { numRuns: 100 },
    );
  });
});
