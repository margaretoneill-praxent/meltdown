/**
 * Result derivation (Requirements 9.2, 9.3, 10.3): compares the accelerated
 * schedule against the baseline schedule.
 */

import type { EngineInput, Row } from "./types.js";

export interface DerivedResults {
  interestSavedPennies: number;
  pmiAvoidedPennies: number;
  fewerPayments: number;
  payoffMonth: number;
  payoffYear: number;
}

function sum(rows: Row[], pick: (r: Row) => number): number {
  return rows.reduce((total, r) => total + pick(r), 0);
}

export function deriveResults(
  baselineSchedule: Row[],
  acceleratedSchedule: Row[],
  input: EngineInput,
): DerivedResults {
  void input;
  const last = acceleratedSchedule[acceleratedSchedule.length - 1];
  return {
    interestSavedPennies:
      sum(baselineSchedule, (r) => r.interestPennies) -
      sum(acceleratedSchedule, (r) => r.interestPennies),
    pmiAvoidedPennies:
      sum(baselineSchedule, (r) => r.pmiPennies) -
      sum(acceleratedSchedule, (r) => r.pmiPennies),
    fewerPayments: baselineSchedule.length - acceleratedSchedule.length,
    payoffMonth: last.calendarMonth,
    payoffYear: last.calendarYear,
  };
}
