import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule, MAX_SCHEDULED_PAYMENTS } from "../src/index.js";
import { validEngineInput } from "./helpers/arbitraries.js";

describe("Property 6: terminal closure and schedule bounds (Req 8.5, 8.11)", () => {
  it("final row closes at zero, no rows follow the first zero balance, length <= 1200", () => {
    let payable = 0;
    // **Validates: Requirements 8.5, 8.11**
    fc.assert(
      fc.property(validEngineInput, (input) => {
        const result = buildSchedule(input);
        if (!result.ok) {
          // Payment exceeds first-month interest by construction.
          expect(result.error).toBe("NO_PAYOFF");
          return;
        }
        payable++;
        const { schedule } = result;
        expect(schedule.length).toBeGreaterThan(0);
        expect(schedule.length).toBeLessThanOrEqual(MAX_SCHEDULED_PAYMENTS);
        expect(schedule.length).toBeLessThanOrEqual(1200);
        expect(schedule[schedule.length - 1].endBalancePennies).toBe(0);
        const firstZero = schedule.findIndex((r) => r.endBalancePennies === 0);
        expect(firstZero).toBe(schedule.length - 1);
        for (const row of schedule.slice(0, -1)) {
          expect(row.endBalancePennies).toBeGreaterThan(0);
        }
        // Final payment is adjusted: it never exceeds the scheduled amount.
        const last = schedule[schedule.length - 1];
        const scheduled =
          input.piPaymentPennies +
          (input.extraPrincipalPennies ?? 0) +
          (schedule.length === 1 ? (input.lumpSumPennies ?? 0) : 0);
        expect(
          last.interestPennies + last.principalPennies,
        ).toBeLessThanOrEqual(scheduled);
        expect(last.principalPennies).toBe(last.startBalancePennies);
      }),
      { numRuns: 200 },
    );
    expect(payable).toBeGreaterThan(0);
  });
});
