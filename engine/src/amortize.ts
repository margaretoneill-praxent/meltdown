/**
 * Core month-by-month amortization (Requirements 8.1-8.6, 8.10-8.12, 8.14,
 * 8.17, 8.18, 10.2). Produces rows without PMI; PMI is layered on by the
 * schedule builder once the cutoff month is known.
 */

import { monthlyInterestPennies } from "./math.js";
import type { EngineInput, Row } from "./types.js";

/** Max scheduled payments before NO_PAYOFF is returned (Requirement 8.14). */
export const MAX_SCHEDULED_PAYMENTS = 1200;

export type AmortizeResult =
  | { ok: true; rows: Row[] }
  | { ok: false; error: "INSUFFICIENT_PAYMENT" | "NO_PAYOFF" };

/** Calendar month/year of the k-th (1-based) payment (Requirement 8.17). */
export function calendarFor(
  input: Pick<EngineInput, "referenceMonth" | "referenceYear">,
  monthIndex: number,
): { month: number; year: number } {
  const total = input.referenceMonth - 1 + (monthIndex - 1);
  return {
    month: (total % 12) + 1,
    year: input.referenceYear + Math.floor(total / 12),
  };
}

function assertPennies(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}

export function amortize(
  input: EngineInput,
  extraPennies: number,
  lumpPennies: number,
): AmortizeResult {
  assertPennies("balancePennies", input.balancePennies);
  assertPennies("piPaymentPennies", input.piPaymentPennies);
  assertPennies("extraPrincipalPennies", extraPennies);
  assertPennies("lumpSumPennies", lumpPennies);
  if (input.balancePennies === 0) {
    throw new RangeError("balancePennies must be greater than zero");
  }

  const escrow = input.escrowPennies ?? 0;
  const firstInterest = monthlyInterestPennies(
    input.balancePennies,
    input.rateTenThousandths,
  );
  if (input.piPaymentPennies <= firstInterest) {
    return { ok: false, error: "INSUFFICIENT_PAYMENT" };
  }

  const rows: Row[] = [];
  let balance = input.balancePennies;
  for (let k = 1; k <= MAX_SCHEDULED_PAYMENTS && balance > 0; k++) {
    const interest = monthlyInterestPennies(balance, input.rateTenThousandths);
    const lump = k === 1 ? lumpPennies : 0;
    const principal = Math.min(
      balance,
      input.piPaymentPennies - interest + extraPennies + lump,
    );
    const { month, year } = calendarFor(input, k);
    rows.push({
      monthIndex: k,
      calendarMonth: month,
      calendarYear: year,
      startBalancePennies: balance,
      interestPennies: interest,
      principalPennies: principal,
      pmiPennies: 0,
      escrowPennies: escrow,
      endBalancePennies: balance - principal,
    });
    balance -= principal;
  }
  if (balance > 0) return { ok: false, error: "NO_PAYOFF" };
  return { ok: true, rows };
}
