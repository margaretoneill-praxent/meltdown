/**
 * Schedule construction (Requirements 8.1-8.18, 10.2).
 *
 * Builds the baseline schedule (no extra principal, no lump sum) and the
 * accelerated schedule, layers PMI onto both using the baseline-derived
 * cutoff, and derives savings against the baseline.
 */

import { amortize, MAX_SCHEDULED_PAYMENTS } from "./amortize.js";
import {
  applyPmi,
  cutoffDate,
  pmiCutoffFromBaseline,
  pmiRequestFromBaseline,
  pmiRequestRow,
} from "./pmi.js";
import { deriveResults } from "./results.js";
import type { EngineInput, EngineOkResult, EngineResult } from "./types.js";

export { MAX_SCHEDULED_PAYMENTS };

export function buildSchedule(input: EngineInput): EngineResult {
  const base = amortize(input, 0, 0);
  if (!base.ok) return base;
  const accel = amortize(
    input,
    input.extraPrincipalPennies ?? 0,
    input.lumpSumPennies ?? 0,
  );
  if (!accel.ok) return accel;

  const pmi = input.pmiPennies ?? 0;
  const cutoff = pmiCutoffFromBaseline(input, base.rows);
  const baselineRows = applyPmi(base.rows, pmi, cutoff);
  const schedule = applyPmi(accel.rows, pmi, cutoff);
  const derived = deriveResults(baselineRows, schedule, input);

  const result: EngineOkResult = {
    ok: true,
    schedule,
    monthsScheduled: schedule.length,
    ...derived,
    pmiAvoidableByRequestPennies: 0,
  };
  if (pmi > 0) {
    const accelRequest = pmiRequestRow(input, accel.rows);
    if (accelRequest) {
      result.acceleratedPmiRequestMonth = accelRequest.calendarMonth;
      result.acceleratedPmiRequestYear = accelRequest.calendarYear;
      result.acceleratedPmiRequestIndex = accelRequest.monthIndex;
      result.pmiAvoidableByRequestPennies = schedule
        .filter((r) => r.monthIndex > accelRequest.monthIndex)
        .reduce((total, r) => total + r.pmiPennies, 0);
    }
    if (cutoff !== null && cutoff <= base.rows.length) {
      const d = cutoffDate(input, cutoff);
      result.pmiAutoTerminationMonth = d.month;
      result.pmiAutoTerminationYear = d.year;
    }
    const request = pmiRequestFromBaseline(input, base.rows);
    if (request) {
      result.pmiRequestMonth = request.month;
      result.pmiRequestYear = request.year;
    }
  }
  return result;
}
