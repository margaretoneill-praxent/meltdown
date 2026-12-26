/**
 * Public API of the @meltdown/engine package.
 *
 * The engine is a pure function of its inputs (Requirement 8.16): callers
 * pass one EngineInput and receive one EngineResult. Exact money math
 * helpers are re-exported so the engine's property tests can exercise the
 * rounding reference model directly.
 */

export { buildSchedule, MAX_SCHEDULED_PAYMENTS } from "./schedule.js";
export { computePmiCutoff, computePmiRequestDate } from "./pmi.js";
export { deriveResults, type DerivedResults } from "./results.js";
export { roundHalfUp, monthlyInterestPennies } from "./math.js";
export type {
  EngineInput,
  EngineResult,
  EngineOkResult,
  EngineErrorResult,
  Row,
} from "./types.js";
