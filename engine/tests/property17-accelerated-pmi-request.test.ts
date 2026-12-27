import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/index.js";
import type { EngineInput } from "../src/index.js";
import { monthlyInterestPennies } from "../src/math.js";
import { validEngineInput } from "./helpers/arbitraries.js";

/**
 * Property 17: Accelerated PMI request reference model.
 *
 * **Validates: Requirements 11.3, 11.5**
 */

const inputArb = fc
  .record({
    base: validEngineInput,
    pmi: fc.integer({ min: 1, max: 500_000 }),
    homePercentOfBalance: fc.integer({ min: 50, max: 300 }),
    withHome: fc.boolean(),
    loanTermMonths: fc.option(fc.integer({ min: 2, max: 480 }), {
      nil: undefined,
    }),
  })
  .map(({ base, pmi, homePercentOfBalance, withHome, loanTermMonths }) => {
    const input: EngineInput = { ...base, pmiPennies: pmi, loanTermMonths };
    if (withHome) {
      input.originalHomeValuePennies = Math.ceil(
        (base.balancePennies * homePercentOfBalance) / 100,
      );
    }
    return input;
  });

/** Independent integer simulation of end balances (1-based rows via index + 1). */
function endBalances(
  input: EngineInput,
  extra: number,
  lump: number,
): number[] {
  const out: number[] = [];
  let balance = input.balancePennies;
  for (let k = 1; balance > 0 && k <= 1200; k++) {
    const interest = monthlyInterestPennies(balance, input.rateTenThousandths);
    const principal = Math.min(
      balance,
      input.piPaymentPennies - interest + extra + (k === 1 ? lump : 0),
    );
    balance -= principal;
    out.push(balance);
  }
  return out;
}

function firstAtOrBelow(ends: number[], home: number, pct: bigint): number {
  const idx = ends.findIndex((e) => BigInt(e) * 100n <= BigInt(home) * pct);
  return idx < 0 ? -1 : idx + 1;
}

function referenceCutoff(
  input: EngineInput,
  baseEnds: number[],
): number | null {
  const candidates: number[] = [];
  const home = input.originalHomeValuePennies;
  if (home !== undefined && home > 0) {
    const i = firstAtOrBelow(baseEnds, home, 78n);
    if (i > 0) candidates.push(i);
  }
  const term = input.loanTermMonths;
  if (term !== undefined && term > 0) candidates.push(Math.floor(term / 2));
  return candidates.length === 0 ? null : Math.min(...candidates);
}

describe("Property 17: Accelerated PMI request reference model (Req 11.3, 11.5)", () => {
  it("date and avoidable amount match the integer reference (Req 11.3, 11.5)", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = buildSchedule(input);
        fc.pre(result.ok);
        if (!result.ok) return;

        const home = input.originalHomeValuePennies ?? 0;
        const pmi = input.pmiPennies ?? 0;
        const eligible =
          pmi > 0 &&
          home > 0 &&
          BigInt(input.balancePennies) * 100n > BigInt(home) * 80n;

        if (!eligible) {
          expect(result.acceleratedPmiRequestMonth).toBeUndefined();
          expect(result.acceleratedPmiRequestYear).toBeUndefined();
          expect(result.acceleratedPmiRequestIndex).toBeUndefined();
          expect(result.pmiAvoidableByRequestPennies).toBe(0);
          return;
        }

        const baseEnds = endBalances(input, 0, 0);
        const accelEnds = endBalances(
          input,
          input.extraPrincipalPennies ?? 0,
          input.lumpSumPennies ?? 0,
        );
        const accelIdx = firstAtOrBelow(accelEnds, home, 80n);
        const baseIdx = firstAtOrBelow(baseEnds, home, 80n);
        // The final row ends at zero, so an index always exists.
        expect(accelIdx).toBeGreaterThan(0);

        const total = input.referenceMonth - 1 + (accelIdx - 1);
        expect(result.acceleratedPmiRequestIndex).toBe(accelIdx);
        expect(result.acceleratedPmiRequestMonth).toBe((total % 12) + 1);
        expect(result.acceleratedPmiRequestYear).toBe(
          input.referenceYear + Math.floor(total / 12),
        );
        expect(accelIdx).toBeLessThanOrEqual(baseIdx);

        const cutoff = referenceCutoff(input, baseEnds);
        let expected = 0;
        for (let k = accelIdx + 1; k <= accelEnds.length; k++) {
          if (cutoff === null || k <= cutoff) expected += pmi;
        }
        expect(result.pmiAvoidableByRequestPennies).toBe(expected);
        expect(result.pmiAvoidableByRequestPennies).toBeGreaterThanOrEqual(0);
        if (cutoff !== null && cutoff <= accelIdx) {
          expect(result.pmiAvoidableByRequestPennies).toBe(0);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("equals the baseline request date with zero extra and zero lump (Req 11.3)", () => {
    fc.assert(
      fc.property(inputArb, (raw) => {
        const input: EngineInput = {
          ...raw,
          extraPrincipalPennies: 0,
          lumpSumPennies: 0,
        };
        const result = buildSchedule(input);
        fc.pre(result.ok);
        if (!result.ok) return;
        expect(result.acceleratedPmiRequestMonth).toBe(result.pmiRequestMonth);
        expect(result.acceleratedPmiRequestYear).toBe(result.pmiRequestYear);
      }),
      { numRuns: 200 },
    );
  });
});
