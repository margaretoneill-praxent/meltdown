import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule, computePmiCutoff } from "../src/index.js";
import type { EngineInput } from "../src/index.js";
import { monthlyInterestPennies } from "../src/math.js";

/**
 * Property 7: PMI cutoff reference model.
 *
 * **Validates: Requirements 8.7, 8.8, 8.9, 8.13**
 */

/**
 * Local base generator (kept here so the property does not depend on the
 * shared helper's export shape): P&I exceeds first-month interest by at
 * least 0.2% of the balance, so most schedules amortize within 1200 months.
 */
function validEngineInputArb(): fc.Arbitrary<EngineInput> {
  return fc
    .record({
      balancePennies: fc.integer({ min: 1_000, max: 100_000_000 }),
      rateTenThousandths: fc.integer({ min: 0, max: 150_000 }),
      marginDivisor: fc.integer({ min: 100, max: 500 }),
      escrowPennies: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
        nil: undefined,
      }),
      extraPrincipalPennies: fc.option(fc.integer({ min: 0, max: 5_000_000 }), {
        nil: undefined,
      }),
      lumpSumPennies: fc.option(fc.integer({ min: 0, max: 50_000_000 }), {
        nil: undefined,
      }),
      referenceMonth: fc.integer({ min: 1, max: 12 }),
      referenceYear: fc.integer({ min: 2000, max: 2100 }),
    })
    .map(({ marginDivisor, ...rest }) => ({
      ...rest,
      piPaymentPennies:
        monthlyInterestPennies(rest.balancePennies, rest.rateTenThousandths) +
        Math.max(100, Math.ceil(rest.balancePennies / marginDivisor)),
    }));
}

type Variant = "homeOnly" | "termOnly" | "both" | "neither";

const pmiInputArb = fc
  .record({
    base: validEngineInputArb(),
    variant: fc.constantFrom<Variant>(
      "homeOnly",
      "termOnly",
      "both",
      "neither",
    ),
    pmi: fc.integer({ min: 1, max: 500_000 }),
    // Home value as a percentage of balance, from below the 78% line up to 3x.
    homePercentOfBalance: fc.integer({ min: 50, max: 300 }),
    loanTermMonths: fc.integer({ min: 2, max: 480 }),
  })
  .map(
    ({
      base,
      variant,
      pmi,
      homePercentOfBalance,
      loanTermMonths,
    }): EngineInput => {
      const input: EngineInput = { ...base, pmiPennies: pmi };
      delete input.originalHomeValuePennies;
      delete input.loanTermMonths;
      if (variant === "homeOnly" || variant === "both") {
        input.originalHomeValuePennies = Math.ceil(
          (base.balancePennies * homePercentOfBalance) / 100,
        );
      }
      if (variant === "termOnly" || variant === "both") {
        input.loanTermMonths = loanTermMonths;
      }
      return input;
    },
  );

/** Independent reference: cutoff month from a baseline schedule, integer math only. */
function referenceCutoff(
  input: EngineInput,
  baselineEndBalances: number[],
): number | null {
  const candidates: number[] = [];
  const home = input.originalHomeValuePennies;
  if (home !== undefined && home > 0) {
    const idx = baselineEndBalances.findIndex(
      (end) => BigInt(end) * 100n <= BigInt(home) * 78n,
    );
    if (idx >= 0) candidates.push(idx + 1);
  }
  const term = input.loanTermMonths;
  if (term !== undefined && term > 0) candidates.push(Math.floor(term / 2));
  return candidates.length === 0 ? null : Math.min(...candidates);
}

describe("Property 7: PMI cutoff reference model (Req 8.7, 8.8, 8.9, 8.13)", () => {
  it("cutoff month and per-row PMI match the reference model (Req 8.7, 8.8, 8.9, 8.13)", () => {
    fc.assert(
      fc.property(pmiInputArb, (input) => {
        const baseResult = buildSchedule({
          ...input,
          extraPrincipalPennies: 0,
          lumpSumPennies: 0,
        });
        fc.pre(baseResult.ok);
        if (!baseResult.ok) return;

        const expected = referenceCutoff(
          input,
          baseResult.schedule.map((r) => r.endBalancePennies),
        );
        expect(computePmiCutoff(input)).toBe(expected);

        const full = buildSchedule(input);
        fc.pre(full.ok);
        if (!full.ok) return;
        const pmi = input.pmiPennies ?? 0;

        for (const rows of [baseResult.schedule, full.schedule]) {
          for (const row of rows) {
            const carries = expected === null || row.monthIndex <= expected;
            expect(row.pmiPennies).toBe(carries ? pmi : 0);
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it("with neither home value nor loan term, every row carries full PMI (Req 8.13)", () => {
    fc.assert(
      fc.property(
        validEngineInputArb(),
        fc.integer({ min: 1, max: 500_000 }),
        (base, pmi) => {
          const input: EngineInput = { ...base, pmiPennies: pmi };
          delete input.originalHomeValuePennies;
          delete input.loanTermMonths;
          const result = buildSchedule(input);
          fc.pre(result.ok);
          if (!result.ok) return;
          expect(computePmiCutoff(input)).toBeNull();
          expect(result.schedule.every((r) => r.pmiPennies === pmi)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});
