/**
 * PMI termination rules (Requirements 8.7-8.9, 8.13, 11.1).
 *
 * The cutoff is the 1-based month index of the last payment that carries
 * PMI: the earlier of the first baseline-scheduled month whose ending
 * balance is at or below 78% of Original Home Value and the midpoint
 * (floor(term / 2)) of Loan Term Months. With neither input, PMI is
 * carried for every scheduled payment.
 */

import { amortize, calendarFor } from "./amortize.js";
import type { EngineInput, Row } from "./types.js";

function baselineRows(input: EngineInput): Row[] | null {
  const r = amortize(input, 0, 0);
  return r.ok ? r.rows : null;
}

/** Cutoff from already-built baseline rows. */
export function pmiCutoffFromBaseline(
  input: EngineInput,
  baseline: Row[],
): number | null {
  const candidates: number[] = [];
  const home = input.originalHomeValuePennies ?? 0;
  if (home > 0) {
    const row = baseline.find(
      (r) => BigInt(r.endBalancePennies) * 100n <= BigInt(home) * 78n,
    );
    if (row) candidates.push(row.monthIndex);
  }
  const term = input.loanTermMonths ?? 0;
  if (term > 0) candidates.push(Math.floor(term / 2));
  return candidates.length === 0 ? null : Math.min(...candidates);
}

/**
 * First row of the given schedule whose ending balance is at or below 80% of
 * Original Home Value (Requirements 11.1, 11.3). Null when the home value is
 * missing or the starting balance is already at or below 80%.
 */
export function pmiRequestRow(input: EngineInput, rows: Row[]): Row | null {
  const home = input.originalHomeValuePennies ?? 0;
  if (home <= 0) return null;
  const limit = BigInt(home) * 80n;
  if (BigInt(input.balancePennies) * 100n <= limit) return null;
  return rows.find((r) => BigInt(r.endBalancePennies) * 100n <= limit) ?? null;
}

/** Request date from already-built baseline rows. */
export function pmiRequestFromBaseline(
  input: EngineInput,
  baseline: Row[],
): { month: number; year: number } | null {
  const row = pmiRequestRow(input, baseline);
  return row ? { month: row.calendarMonth, year: row.calendarYear } : null;
}

/**
 * 1-based month index after which PMI stops being charged, or null when PMI
 * runs for the life of the schedule (Requirement 8.13).
 */
export function computePmiCutoff(input: EngineInput): number | null {
  const baseline = baselineRows(input);
  return baseline ? pmiCutoffFromBaseline(input, baseline) : null;
}

/**
 * Calendar month/year at which the baseline balance first reaches 80% of
 * Original Home Value, or null when the request date does not apply
 * (Requirement 11.1; returned only when the home value is supplied).
 */
export function computePmiRequestDate(
  input: EngineInput,
): { month: number; year: number } | null {
  const baseline = baselineRows(input);
  return baseline ? pmiRequestFromBaseline(input, baseline) : null;
}

/** Calendar date of the given cutoff month. */
export function cutoffDate(
  input: EngineInput,
  cutoff: number,
): { month: number; year: number } {
  return calendarFor(input, cutoff);
}

/** Returns rows with PMI charged through the cutoff month (all rows when null). */
export function applyPmi(
  rows: Row[],
  pmiPennies: number,
  cutoff: number | null,
): Row[] {
  return rows.map((r) => ({
    ...r,
    pmiPennies: cutoff === null || r.monthIndex <= cutoff ? pmiPennies : 0,
  }));
}
