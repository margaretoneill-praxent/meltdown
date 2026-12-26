import fc from "fast-check";
import { monthlyInterestPennies } from "../../src/math.js";
import type { EngineInput } from "../../src/types.js";

/**
 * Generator of valid engine inputs: the P&I payment always exceeds the
 * first month's interest, so INSUFFICIENT_PAYMENT cannot occur. Tiny margins
 * at high rates may still yield NO_PAYOFF, which callers must handle.
 */
export const validEngineInput: fc.Arbitrary<EngineInput> = fc
  .record({
    balancePennies: fc.integer({ min: 1_000, max: 100_000_000 }),
    rateTenThousandths: fc.integer({ min: 0, max: 300_000 }),
    marginSeed: fc.double({ min: 0, max: 1, noNaN: true }),
    escrowPennies: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
      nil: undefined,
    }),
    pmiPennies: fc.option(fc.integer({ min: 0, max: 100_000 }), {
      nil: undefined,
    }),
    extraPrincipalPennies: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
      nil: undefined,
    }),
    lumpSumPennies: fc.option(fc.integer({ min: 0, max: 50_000_000 }), {
      nil: undefined,
    }),
    referenceMonth: fc.integer({ min: 1, max: 12 }),
    referenceYear: fc.integer({ min: 2000, max: 2100 }),
  })
  .map(({ marginSeed, ...rest }) => {
    const firstInterest = monthlyInterestPennies(
      rest.balancePennies,
      rest.rateTenThousandths,
    );
    // Margin over interest between 1 penny and the full balance, skewed small-to-large.
    const margin =
      1 + Math.floor(marginSeed * marginSeed * rest.balancePennies);
    return { ...rest, piPaymentPennies: firstInterest + margin } as EngineInput;
  });
