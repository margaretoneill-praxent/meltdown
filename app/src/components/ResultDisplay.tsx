import { lazy, Suspense } from "react";
import "./ResultDisplay.css";
import { formatMoney, YetiMascot } from "@meltdown/ui";
import type { EngineOkResult, Row } from "@meltdown/engine";
import type { ActiveTool } from "../calc/buildEngineInput";
import {
  formatFewerPayments,
  formatFewerPaymentsDuration,
  formatMonthYear,
} from "../calc/formatResults";

/**
 * Recharts is large and the chart only shows after Calculate, so it loads as
 * its own chunk on first use (Req 3.6, 1.1, 1.4).
 */
const PayoffChart = lazy(() =>
  import("@meltdown/ui/payoff-chart").then((m) => ({ default: m.PayoffChart })),
);

export interface ResultDisplayProps {
  /** Successful engine result, or null when there is nothing to show. */
  result: EngineOkResult | null;
  /** Baseline (no acceleration) schedule, compared against the result's schedule in the chart (Req 3.6). */
  baselineSchedule: Row[];
  tool: ActiveTool;
  /** The active tool's amount in pennies, used in the announced summary. */
  amountPennies: number;
  /** Monthly PMI the user entered; the PMI dates require it to be over zero (Req 11.2). */
  pmiPennies: number;
  showEmptyState: boolean;
}

/** One-sentence summary announced by the live region (Req 3.10). */
export function buildSummary(
  result: EngineOkResult,
  tool: ActiveTool,
  amountPennies: number,
): string {
  const payoff = formatMonthYear(result.payoffMonth, result.payoffYear);
  if (amountPennies <= 0) {
    return `With no extra payment you pay off in ${payoff}.`;
  }
  const lead =
    tool === "extra"
      ? `With ${formatMoney(amountPennies)} extra each month`
      : `With a ${formatMoney(amountPennies)} lump sum`;
  return `${lead} you save ${formatMoney(result.interestSavedPennies)} in interest and pay off in ${payoff}.`;
}

/**
 * App-only component (Req 3.10, 9.2, 9.3, 10.3, 11.1, 11.2). The polite live
 * region stays mounted in every state so screen readers announce text changes.
 */
export function ResultDisplay({
  result,
  baselineSchedule,
  tool,
  amountPennies,
  pmiPennies,
  showEmptyState,
}: ResultDisplayProps) {
  const fewerDuration = result
    ? formatFewerPaymentsDuration(result.fewerPayments)
    : null;
  const showPmiDates = result !== null && pmiPennies > 0;
  return (
    <div className="meltdown-result-display">
      <p
        className="meltdown-results-live"
        data-testid="results-live"
        aria-live="polite"
        aria-atomic="true"
      >
        {result ? buildSummary(result, tool, amountPennies) : ""}
      </p>
      {result ? (
        <section
          data-testid="results-area"
          className="meltdown-results"
          aria-labelledby="meltdown-results-heading"
        >
          <h2 id="meltdown-results-heading">Your results</h2>
          <dl className="meltdown-figures">
            <div>
              <dt>Interest saved</dt>
              <dd
                data-testid="interest-saved"
                className="meltdown-figure-highlight"
              >
                {formatMoney(result.interestSavedPennies)}
              </dd>
            </div>
            {result.pmiAvoidedPennies > 0 ? (
              <div>
                <dt>PMI avoided</dt>
                <dd
                  data-testid="pmi-avoided"
                  className="meltdown-figure-highlight"
                >
                  {formatMoney(result.pmiAvoidedPennies)}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Payments eliminated</dt>
              <dd
                data-testid="fewer-payments"
                className="meltdown-figure-count"
              >
                {formatFewerPayments(result.fewerPayments)}
              </dd>
              {fewerDuration ? (
                <dd
                  data-testid="fewer-payments-duration"
                  className="meltdown-figure-detail"
                >
                  {fewerDuration}
                </dd>
              ) : null}
            </div>
            <div>
              <dt>Payoff date</dt>
              <dd data-testid="payoff-date">
                Payoff: {formatMonthYear(result.payoffMonth, result.payoffYear)}
              </dd>
            </div>
          </dl>
          {showPmiDates && result.pmiRequestMonth && result.pmiRequestYear ? (
            <p data-testid="pmi-request-date">
              You can ask your servicer to cancel PMI starting{" "}
              {formatMonthYear(result.pmiRequestMonth, result.pmiRequestYear)}.
            </p>
          ) : null}
          {showPmiDates &&
          result.pmiAutoTerminationMonth &&
          result.pmiAutoTerminationYear ? (
            <p data-testid="pmi-auto-termination">
              PMI ends automatically after{" "}
              {formatMonthYear(
                result.pmiAutoTerminationMonth,
                result.pmiAutoTerminationYear,
              )}
              .
            </p>
          ) : null}
          <div data-testid="results-visuals-slot" className="meltdown-visuals">
            <YetiMascot size="lg" />
            <Suspense
              fallback={
                <div
                  data-testid="chart-fallback"
                  className="meltdown-chart-fallback"
                  aria-hidden="true"
                />
              }
            >
              <PayoffChart
                baseline={baselineSchedule}
                accelerated={result.schedule}
                caption="Remaining balance by year: baseline schedule versus accelerated payoff"
              />
            </Suspense>
          </div>
        </section>
      ) : showEmptyState ? (
        <p className="meltdown-empty-state">
          Enter your mortgage details above, then press Calculate to see how
          much you could save.
        </p>
      ) : null}
    </div>
  );
}
