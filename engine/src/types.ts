/**
 * Engine type definitions.
 *
 * All monetary amounts are integer pennies (Requirement 8.1) and all rates
 * are integers scaled by ten thousand relative to the percentage value
 * (e.g. 5.125 percent is 51250; Requirements 6.4, 8.x). The P&I payment is
 * derived by the app layer as total monthly payment minus escrow minus PMI
 * before the engine is invoked (Requirement 8.2).
 */

export interface EngineInput {
  /** Remaining principal, in pennies; must be > 0. */
  balancePennies: number;
  /**
   * Derived principal-and-interest payment, in pennies: the app layer
   * computes total monthly payment minus escrow minus PMI (Requirement 8.2).
   */
  piPaymentPennies: number;
  /** Annual rate scaled by ten thousand; 0 is valid (Requirement 8.18). */
  rateTenThousandths: number;
  /** Escrow cost in pennies; never reduces the balance (Requirement 8.6). */
  escrowPennies?: number;
  /** Monthly PMI in pennies; included until the PMI cutoff month (Requirement 8.7). */
  pmiPennies?: number;
  /** Original home value in pennies; enables the 78% and 80% cutoff rules. */
  originalHomeValuePennies?: number;
  /** Original loan term in months; used only for the HPA midpoint termination (Requirement 8.9). */
  loanTermMonths?: number;
  /** Recurring extra principal, in pennies, applied every month. */
  extraPrincipalPennies?: number;
  /** One-time lump sum, in pennies, applied at the next scheduled payment (Requirement 10.2). */
  lumpSumPennies?: number;
  /** Reference calendar month (1-12) seeding the payoff dates (Requirement 8.16). */
  referenceMonth: number;
  /** Reference calendar year seeding the payoff dates. */
  referenceYear: number;
}

export interface Row {
  /** 1-based index of the scheduled payment. */
  monthIndex: number;
  calendarMonth: number;
  calendarYear: number;
  startBalancePennies: number;
  interestPennies: number;
  principalPennies: number;
  /** PMI charged in this row's monthly outlay; zero after the cutoff month (Requirements 8.7-8.9, 8.13). */
  pmiPennies: number;
  /** Escrow charged in this row's monthly outlay; never reduces principal (Requirement 8.6). */
  escrowPennies: number;
  endBalancePennies: number;
}

export interface EngineOkResult {
  ok: true;
  schedule: Row[];
  monthsScheduled: number;
  interestSavedPennies: number;
  /** Total PMI payments eliminated relative to the baseline cutoff (0 when no PMI or no earlier cutoff). */
  pmiAvoidedPennies: number;
  fewerPayments: number;
  payoffMonth: number;
  payoffYear: number;
  /** Calendar month of automatic PMI termination (78% of home value or term midpoint), when applicable. */
  pmiAutoTerminationMonth?: number;
  pmiAutoTerminationYear?: number;
  /** Calendar month the balance reaches 80% of home value, when applicable (Requirement 11.1). */
  pmiRequestMonth?: number;
  pmiRequestYear?: number;
  /** Calendar month the accelerated balance first reaches 80% of home value (Requirement 11.3). */
  acceleratedPmiRequestMonth?: number;
  acceleratedPmiRequestYear?: number;
  /** 1-based row index of the accelerated request month (Requirement 11.3). */
  acceleratedPmiRequestIndex?: number;
  /** Accelerated-schedule PMI charged after the accelerated request month; 0 when not applicable (Requirement 11.5). */
  pmiAvoidableByRequestPennies: number;
}

export type EngineErrorResult = {
  ok: false;
  error: "INSUFFICIENT_PAYMENT" | "NO_PAYOFF";
};

export type EngineResult = EngineOkResult | EngineErrorResult;
