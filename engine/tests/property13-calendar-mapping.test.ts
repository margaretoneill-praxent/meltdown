import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/index.js";
import type { EngineInput } from "../src/index.js";
import { validEngineInput } from "./helpers/arbitraries.js";

/** Bias half of the runs toward December/January references to exercise year rollover. */
const rolloverBiased: fc.Arbitrary<EngineInput> = fc
  .tuple(validEngineInput, fc.constantFrom(12, 1, 11, 0))
  .map(([input, pick]) =>
    pick === 0 ? input : { ...input, referenceMonth: pick },
  );

/** Independent integer-math reference model for the calendar mapping. */
function referenceCalendar(
  referenceYear: number,
  referenceMonth: number,
  k: number,
): { month: number; year: number } {
  const n = referenceYear * 12 + (referenceMonth - 1) + (k - 1);
  return { year: Math.floor(n / 12), month: (n % 12) + 1 };
}

// Feature: mortgage-paydown-calculator, Property 13: Calendar mapping reference model
describe("Property 13: calendar mapping reference model (Req 8.17)", () => {
  it("row k maps to the reference month advanced k-1 months and payoff equals the final row (Req 8.17)", () => {
    // **Validates: Requirements 8.17**
    let okCount = 0;
    fc.assert(
      fc.property(rolloverBiased, (input) => {
        const result = buildSchedule(input);
        if (!result.ok) return;
        okCount += 1;
        const { schedule } = result;
        expect(schedule.length).toBeGreaterThan(0);

        expect(schedule[0]!.calendarMonth).toBe(input.referenceMonth);
        expect(schedule[0]!.calendarYear).toBe(input.referenceYear);

        schedule.forEach((row, i) => {
          const k = i + 1;
          const expected = referenceCalendar(
            input.referenceYear,
            input.referenceMonth,
            k,
          );
          expect(row.monthIndex).toBe(k);
          expect(row.calendarMonth).toBe(expected.month);
          expect(row.calendarYear).toBe(expected.year);
        });

        const last = schedule[schedule.length - 1]!;
        expect(result.payoffMonth).toBe(last.calendarMonth);
        expect(result.payoffYear).toBe(last.calendarYear);
      }),
      { numRuns: 200 },
    );
    expect(okCount).toBeGreaterThan(0);
  });
});
