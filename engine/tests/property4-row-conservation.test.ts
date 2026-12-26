import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { monthlyInterestPennies } from "../src/math.js";
import { buildSchedule } from "../src/schedule.js";
import type { EngineInput } from "../src/types.js";
import { validEngineInput } from "./helpers/arbitraries.js";

/**
 * Shared generator, with the payment raised to at least first-month interest
 * plus balance/600 so principal per month is >= balance/600 and payoff is
 * guaranteed within 600 payments (this property needs payable schedules).
 */
const payableInput = validEngineInput.map((input): EngineInput => {
  const interest = monthlyInterestPennies(
    input.balancePennies,
    input.rateTenThousandths,
  );
  const floor = interest + Math.ceil(input.balancePennies / 600);
  return {
    ...input,
    piPaymentPennies: Math.max(input.piPaymentPennies, floor),
  };
});

// Feature: mortgage-paydown-calculator, Property 4: Row conservation invariant
// **Validates: Requirements 8.1, 8.4, 8.6**
describe("Property 4: row conservation invariant (Req 8.1, 8.4, 8.6)", () => {
  it("every row conserves interest + principal, balance, and integer pennies (Req 8.1, 8.4, 8.6)", () => {
    fc.assert(
      fc.property(payableInput, (input) => {
        const result = buildSchedule(input);
        expect(result.ok).toBe(true);
        if (!result.ok) return;

        // Same input without escrow: principal must be unaffected (Req 8.6).
        const noEscrow = buildSchedule({ ...input, escrowPennies: 0 });
        expect(noEscrow.ok).toBe(true);
        if (!noEscrow.ok) return;
        expect(result.schedule.map((r) => r.principalPennies)).toEqual(
          noEscrow.schedule.map((r) => r.principalPennies),
        );

        const extra = input.extraPrincipalPennies ?? 0;
        const lump = input.lumpSumPennies ?? 0;
        const last = result.schedule.length - 1;

        result.schedule.forEach((row, i) => {
          const fullPayment =
            input.piPaymentPennies + extra + (i === 0 ? lump : 0);
          const applied = row.interestPennies + row.principalPennies;

          if (i < last) expect(applied).toBe(fullPayment);
          else {
            expect(applied).toBeLessThanOrEqual(fullPayment);
            expect(row.endBalancePennies).toBe(0);
          }
          expect(row.endBalancePennies).toBe(
            row.startBalancePennies - row.principalPennies,
          );
          expect(row.escrowPennies).toBe(input.escrowPennies ?? 0);

          for (const v of [
            row.startBalancePennies,
            row.interestPennies,
            row.principalPennies,
            row.pmiPennies,
            row.escrowPennies,
            row.endBalancePennies,
          ]) {
            expect(Number.isSafeInteger(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
          }
        });
      }),
      { numRuns: 200 },
    );
  });
});
