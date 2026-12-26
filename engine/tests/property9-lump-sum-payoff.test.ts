import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/schedule.js";
import { validEngineInput } from "./helpers/arbitraries.js";

// Feature: mortgage-paydown-calculator, Property 9: Lump-sum payoff implication
// **Validates: Requirements 8.12, 10.2**
describe("Property 9: lump sum >= balance pays off in one payment (Req 8.12, 10.2)", () => {
  it("yields exactly one row, dated the first scheduled month, ending at zero (Req 8.12, 10.2)", () => {
    let checked = 0;
    fc.assert(
      fc.property(
        validEngineInput,
        fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 50_000_000 })),
        (generated, offset) => {
          const input = {
            ...generated,
            lumpSumPennies: generated.balancePennies + offset,
          };
          const result = buildSchedule(input);
          // Inputs whose baseline cannot amortize (NO_PAYOFF) are outside this property.
          if (!result.ok) return;
          checked++;
          expect(result.schedule).toHaveLength(1);
          expect(result.monthsScheduled).toBe(1);
          const row = result.schedule[0]!;
          expect(row.monthIndex).toBe(1);
          expect(row.calendarMonth).toBe(input.referenceMonth);
          expect(row.calendarYear).toBe(input.referenceYear);
          expect(row.endBalancePennies).toBe(0);
          expect(result.payoffMonth).toBe(input.referenceMonth);
          expect(result.payoffYear).toBe(input.referenceYear);
        },
      ),
      { numRuns: 200 },
    );
    expect(checked).toBeGreaterThan(0);
  });

  it("handles the exact boundary: lump sum equal to the balance (Req 8.12, 10.2)", () => {
    fc.assert(
      fc.property(validEngineInput, (generated) => {
        const result = buildSchedule({
          ...generated,
          lumpSumPennies: generated.balancePennies,
        });
        if (!result.ok) return;
        expect(result.schedule).toHaveLength(1);
        expect(result.schedule[0]!.endBalancePennies).toBe(0);
      }),
      { numRuns: 200 },
    );
  });
});
