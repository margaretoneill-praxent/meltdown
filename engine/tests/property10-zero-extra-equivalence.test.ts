import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/index.js";
import type { EngineInput } from "../src/index.js";
import { validEngineInput } from "./helpers/arbitraries.js";

const zeroForm = fc.constantFrom<0 | undefined>(0, undefined);

// Feature: mortgage-paydown-calculator, Property 10: Zero-extra metamorphic equivalence
describe("Property 10: zero-extra metamorphic equivalence (Req 8.15, 9.2)", () => {
  it("zero or absent extra principal and lump sum equals the baseline with zero savings (Req 8.15, 9.2)", () => {
    // **Validates: Requirements 8.15, 9.2**
    let okCount = 0;
    fc.assert(
      fc.property(
        validEngineInput,
        zeroForm,
        zeroForm,
        (input, extraForm, lumpForm) => {
          const {
            extraPrincipalPennies: _e,
            lumpSumPennies: _l,
            ...rest
          } = input;
          const baselineInput: EngineInput = rest;
          const zeroInput: EngineInput = {
            ...rest,
            extraPrincipalPennies: extraForm,
            lumpSumPennies: lumpForm,
          };

          const baseline = buildSchedule(baselineInput);
          const zeroed = buildSchedule(zeroInput);

          expect(zeroed).toEqual(baseline);
          if (zeroed.ok) {
            okCount += 1;
            expect(zeroed.interestSavedPennies).toBe(0);
            expect(zeroed.pmiAvoidedPennies).toBe(0);
            expect(zeroed.fewerPayments).toBe(0);
          } else {
            expect(baseline.ok).toBe(false);
            if (!baseline.ok) expect(zeroed.error).toBe(baseline.error);
          }
        },
      ),
      { numRuns: 200 },
    );
    expect(okCount).toBeGreaterThan(0);
  });
});
