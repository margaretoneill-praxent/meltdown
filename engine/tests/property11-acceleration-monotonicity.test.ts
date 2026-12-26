import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/index.js";
import type { Row } from "../src/index.js";
import { validEngineInput } from "./helpers/arbitraries.js";

const sum = (rows: Row[], pick: (r: Row) => number): number =>
  rows.reduce((acc, r) => acc + pick(r), 0);

// Feature: mortgage-paydown-calculator, Property 11: Acceleration monotonicity
describe("Property 11: acceleration monotonicity (Req 9.2, 9.3, 10.3)", () => {
  it("a larger extra principal and lump sum never increases months, interest, or PMI paid (Req 9.2, 9.3, 10.3)", () => {
    // **Validates: Requirements 9.2, 9.3, 10.3**
    let compared = 0;
    fc.assert(
      fc.property(
        validEngineInput,
        fc.integer({ min: 0, max: 200_000 }),
        fc.integer({ min: 0, max: 5_000_000 }),
        fc.integer({ min: 0, max: 500_000 }),
        fc.integer({ min: 0, max: 5_000_000 }),
        (input, extraSmall, lumpSmall, delta, delta2) => {
          const small = buildSchedule({
            ...input,
            extraPrincipalPennies: extraSmall,
            lumpSumPennies: lumpSmall,
          });
          const large = buildSchedule({
            ...input,
            extraPrincipalPennies: extraSmall + delta,
            lumpSumPennies: lumpSmall + delta2,
          });
          fc.pre(small.ok && large.ok);
          if (!small.ok || !large.ok) return;
          compared += 1;
          expect(large.schedule.length).toBeLessThanOrEqual(
            small.schedule.length,
          );
          expect(
            sum(large.schedule, (r) => r.interestPennies),
          ).toBeLessThanOrEqual(sum(small.schedule, (r) => r.interestPennies));
          expect(sum(large.schedule, (r) => r.pmiPennies)).toBeLessThanOrEqual(
            sum(small.schedule, (r) => r.pmiPennies),
          );
        },
      ),
      { numRuns: 300 },
    );
    expect(compared).toBeGreaterThan(0);
  });
});
