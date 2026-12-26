/**
 * Exact integer money math for the amortization engine (Requirement 8.3).
 *
 * Interest is computed as the outstanding balance multiplied by the monthly
 * rate and rounded to the nearest penny, round-half-up, using BigInt
 * intermediates so no floating point ever touches a dollar amount.
 */

/**
 * Divide `numerator` by `denominator` using BigInt integer division and
 * round the quotient half-up (ties away from zero). Both operands may be
 * negative or non-negative; the denominator must be non-zero.
 */
export function roundHalfUp(numerator: bigint, denominator: bigint): number {
  if (denominator === 0n) {
    throw new RangeError("roundHalfUp: denominator must be non-zero");
  }
  const sign = numerator < 0n ? -1n : 1n;
  const absNumerator = sign * numerator;
  const absDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = absNumerator / absDenominator;
  const remainder = absNumerator % absDenominator;
  const rounded = 2n * remainder >= absDenominator ? quotient + 1n : quotient;
  return Number(sign * rounded);
}

/**
 * Monthly interest in pennies for a balance held for one full month.
 *
 * The rate is scaled by ten thousand relative to its percentage value
 * (5.125 percent = 51250), so the exact monthly interest in pennies is
 *   balancePennies * rateTenThousandths / (12 * 100 * 10_000)
 * and that quotient is rounded half-up to the nearest penny using BigInt
 * intermediates (Requirement 8.3). A zero rate yields exactly zero pennies
 * of interest for every balance (Requirement 8.18).
 */
export function monthlyInterestPennies(
  balancePennies: number,
  rateTenThousandths: number,
): number {
  if (!Number.isInteger(balancePennies) || balancePennies < 0) {
    throw new RangeError(
      "monthlyInterestPennies: balancePennies must be a non-negative integer",
    );
  }
  if (!Number.isInteger(rateTenThousandths) || rateTenThousandths < 0) {
    throw new RangeError(
      "monthlyInterestPennies: rateTenThousandths must be a non-negative integer",
    );
  }
  const numerator = BigInt(balancePennies) * BigInt(rateTenThousandths);
  // 12 months per year * 100 (percent to fraction) * 10_000 (rate scaling).
  const denominator = 12n * 100n * 10_000n;
  return roundHalfUp(numerator, denominator);
}
