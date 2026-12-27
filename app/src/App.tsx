import "./App.css";
import { useEffect, useRef, useState } from "react";
import { buildSchedule } from "@meltdown/engine";
import type { EngineOkResult, Row } from "@meltdown/engine";
import { Button, TabbedToolSwitcher, YetiMascot } from "@meltdown/ui";
import { buildEngineInput } from "./calc/buildEngineInput";
import type { ActiveTool, FieldProblems } from "./calc/buildEngineInput";
import { DisclaimerFooter } from "./components/DisclaimerFooter";
import { ExtraPrincipalTool } from "./components/ExtraPrincipalTool";
import { LumpSumTool } from "./components/LumpSumTool";
import { ResultDisplay } from "./components/ResultDisplay";
import { SharedInputsPanel } from "./components/SharedInputsPanel";
import { createInitialState, useMortgageInputs } from "./state/mortgageInputs";
import type { MortgageInputs } from "./state/mortgageInputs";
import { clearInputs, loadInputs, saveInputs } from "./state/persistence";

const TABS: { id: ActiveTool; label: string }[] = [
  { id: "extra", label: "Extra Principal" },
  { id: "lump", label: "Lump Sum" },
];

const ENGINE_ERRORS = {
  INSUFFICIENT_PAYMENT:
    "Your monthly principal and interest payment doesn't cover the monthly interest, so the loan would never pay down. Check your payment, escrow, PMI, and rate.",
  NO_PAYOFF:
    "This loan can't be paid off within 100 years at this payment. Check your payment and rate.",
};

type Outcome =
  | { kind: "invalid"; problems: string[]; fieldProblems: FieldProblems }
  | { kind: "engine-error"; message: string }
  | { kind: "ok"; result: EngineOkResult; baselineSchedule: Row[] };

/**
 * The outcome is tied to the exact inputs object and tab it was computed from.
 * Any input or tab change makes it stale, so stale numbers never show (Req 2.8).
 */
interface Calculation {
  inputs: MortgageInputs;
  tool: ActiveTool;
  outcome: Outcome;
}

/**
 * The Calculate-time errors still in force: each shows only while its field's
 * value (for Total monthly payment, also escrow and PMI, which feed the same
 * check) is what it was when Calculate ran (Req 9.6).
 */
function liveFieldErrors(
  calculation: Calculation | null,
  inputs: MortgageInputs,
): FieldProblems {
  if (calculation?.outcome.kind !== "invalid") return {};
  const { fieldProblems } = calculation.outcome;
  const then = calculation.inputs;
  const errors: FieldProblems = {};
  if (then.balancePennies === inputs.balancePennies) {
    errors.balance = fieldProblems.balance;
  }
  if (then.ratePercentScaled === inputs.ratePercentScaled) {
    errors.rate = fieldProblems.rate;
  }
  if (
    then.totalPaymentPennies === inputs.totalPaymentPennies &&
    then.escrowPennies === inputs.escrowPennies &&
    then.pmiPennies === inputs.pmiPennies
  ) {
    errors.totalPayment = fieldProblems.totalPayment;
  }
  return errors;
}

export interface AppProps {
  /** Clock for the Start Month prefill and fallback; tests inject a fixed date. */
  now?: () => Date;
}

const systemNow = () => new Date();

export function App({ now = systemNow }: AppProps = {}) {
  // The untouched state: empty inputs with the Start Month prefilled to the
  // current month (Req 2.9). The ref lets the effect below tell it apart from
  // edited state by identity.
  // Load persisted inputs once, as the initial state (Req 1.2). With nothing
  // saved the seed is the pristine object itself, so the check below skips the
  // write and storage stays empty (Req 2.6).
  const [boot] = useState(() => {
    const fresh = createInitialState(now());
    const saved = loadInputs();
    return { fresh, seed: saved ? { ...fresh, ...saved } : fresh };
  });
  const pristine = useRef(boot.fresh);
  const { inputs, setField, resetTo } = useMortgageInputs(boot.seed);

  // Persist every change to localStorage only (Req 1.3). The pristine state is
  // not written, so a fresh load and Clear/Reset leave storage empty (Req 2.6).
  useEffect(() => {
    if (inputs !== pristine.current) saveInputs(inputs);
  }, [inputs]);

  // Reset empties everything but restores the Start Month to the current
  // month (Req 2.6, 2.9).
  // Bumping the key remounts the tool fields, so an unparseable draft (whose
  // value is already null) is cleared too (Req 2.6).
  const [resetCount, setResetCount] = useState(0);
  const handleReset = () => {
    setResetCount((n) => n + 1);
    const fresh = createInitialState(now());
    pristine.current = fresh;
    resetTo(fresh);
    clearInputs();
    setCalculation(null);
  };

  const [activeTab, setActiveTab] = useState<ActiveTool>("extra");
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const mainRegion = useRef<HTMLElement>(null);

  // Recalculate only on Calculate (Req 9.5); the engine call is pure.
  const handleCalculate = () => {
    const built = buildEngineInput(inputs, activeTab, now());
    let outcome: Outcome;
    if (!built.ok) {
      outcome = {
        kind: "invalid",
        problems: built.problems,
        fieldProblems: built.fieldProblems,
      };
    } else {
      const result = buildSchedule(built.input);
      if (!result.ok) {
        outcome = {
          kind: "engine-error",
          message: ENGINE_ERRORS[result.error],
        };
      } else {
        const baseline = buildSchedule({
          ...built.input,
          extraPrincipalPennies: 0,
          lumpSumPennies: 0,
        });
        outcome = {
          kind: "ok",
          result,
          baselineSchedule: baseline.ok ? baseline.schedule : [],
        };
      }
    }
    setCalculation({ inputs, tool: activeTab, outcome });
    // One request per press, so repeated failures refocus the first field in
    // error (Req 9.4).
    if (outcome.kind !== "ok") setFocusRequest((n) => n + 1);
  };

  // Move focus to the first field in error, in page order (inputs panel, then
  // the active tool), only when a Calculate press asks for it, never on typing
  // or tab switches (Req 9.4). With no field in error (an engine error) focus
  // stays where it is. The effect keys on the counter alone.
  useEffect(() => {
    if (focusRequest === 0) return;
    mainRegion.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [focusRequest]);

  const current =
    calculation &&
    calculation.inputs === inputs &&
    calculation.tool === activeTab
      ? calculation.outcome
      : null;
  const warnings =
    current?.kind === "invalid"
      ? ["Please correct the required inputs.", ...current.problems]
      : current?.kind === "engine-error"
        ? [current.message]
        : [];

  return (
    <>
      <header className="meltdown-header">
        <YetiMascot size="sm" />
        <h1>Meltdown</h1>
      </header>
      <main
        ref={mainRegion}
        className="meltdown-layout meltdown-layout--panel-tools"
      >
        <SharedInputsPanel
          inputs={inputs}
          onChange={setField}
          onReset={handleReset}
          fieldErrors={liveFieldErrors(calculation, inputs)}
        />
        <section
          data-testid="tool-region"
          className="meltdown-tools meltdown-panel"
          aria-label="Payoff tools"
        >
          <TabbedToolSwitcher
            tabs={TABS}
            activeId={activeTab}
            onSelect={(id) => setActiveTab(id)}
          >
            {(id) =>
              id === "extra" ? (
                <ExtraPrincipalTool
                  key={resetCount}
                  value={inputs.extraPrincipalPennies}
                  onChange={(v) => setField("extraPrincipalPennies", v)}
                  warnings={warnings}
                />
              ) : (
                <LumpSumTool
                  key={resetCount}
                  value={inputs.lumpSumPennies}
                  onChange={(v) => setField("lumpSumPennies", v)}
                  warnings={warnings}
                />
              )
            }
          </TabbedToolSwitcher>
          <Button label="Calculate" onClick={handleCalculate} />
          <ResultDisplay
            result={current?.kind === "ok" ? current.result : null}
            baselineSchedule={
              current?.kind === "ok" ? current.baselineSchedule : []
            }
            tool={activeTab}
            amountPennies={
              (activeTab === "extra"
                ? inputs.extraPrincipalPennies
                : inputs.lumpSumPennies) ?? 0
            }
            pmiPennies={inputs.pmiPennies ?? 0}
            pmiCutoffKnown={
              inputs.originalHomeValuePennies != null ||
              inputs.loanTermMonths != null
            }
            showEmptyState={current === null}
          />
        </section>
      </main>
      <DisclaimerFooter />
    </>
  );
}
