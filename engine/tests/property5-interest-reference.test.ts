import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildSchedule } from "../src/schedule.js";
import { validEngineInput } from "./helpers/arbitraries.js";

/**
 * Independent reference: roundHalfUp(balance * rate / 12 / 100 / 10000) in
 * exact BigInt. The rate is scaled by ten thousand relative to its percentage
 * value (5.125% = 51250), so converting percent to a fraction adds the /100.
 */
function referenceInterest(balance: number, rate: number): number {
  const num = BigInt(balance) * BigInt(rate);
  const den = 12n * 100n * 10_000n;
  return Number((2n * num + den) / (2n * den));
}

describe("Property 5: interest reference-model equivalence (Req 8.3, 8.18)", () => {
  it("every row interest equals the BigInt half-up reference (Req 8.3)", () => {
    // **Validates: Requirements 8.3, 8.18**
    let checkedRows = 0;
    fc.assert(
      fc.property(validEngineInput, (input) => {
        const result = buildSchedule(input);
        fc.pre(result.ok);
        if (!result.ok) return;
        for (const row of result.schedule) {
          expect(row.interestPennies).toBe(
            referenceInterest(
              row.startBalancePennies,
              input.rateTenThousandths,
            ),
          );
          checkedRows++;
        }
      }),
      { numRuns: 200 },
    );
    expect(checkedRows).toBeGreaterThan(0);
  });

  it("zero rate yields zero interest in every row (Req 8.18)", () => {
    // **Validates: Requirements 8.3, 8.18**
    fc.assert(
      fc.property(
        validEngineInput.map((i) => ({ ...i, rateTenThousandths: 0 })),
        (input) => {
          const result = buildSchedule(input);
          fc.pre(result.ok);
          if (!result.ok) return;
          expect(result.schedule.length).toBeGreaterThan(0);
          for (const row of result.schedule) {
            expect(row.interestPennies).toBe(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("rounds an exact half-penny up (Req 8.3)", () => {
    // 6_000_000 * 1 / 12_000_000 = 0.5 exactly
    expect(referenceInterest(6_000_000, 1)).toBe(1);
    const result = buildSchedule({
      balancePennies: 6_000_000,
      rateTenThousandths: 1,
      piPaymentPennies: 3_000_000,
      referenceMonth: 1,
      referenceYear: 2025,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.schedule[0]!.interestPennies).toBe(1);
  });
});
