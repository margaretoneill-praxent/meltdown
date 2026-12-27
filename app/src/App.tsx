import "./App.css";
import { useCallback, useEffect, useState } from "react";
import { buildSchedule } from "@meltdown/engine";
import type { EngineOkResult, Row } from "@meltdown/engine";
import { Button, TabbedToolSwitcher, YetiMascot } from "@meltdown/ui";
import { buildEngineInput } from "./calc/buildEngineInput";
import type { ActiveTool } from "./calc/buildEngineInput";
import { DisclaimerFooter } from "./components/DisclaimerFooter";
import { ExtraPrincipalTool } from "./components/ExtraPrincipalTool";
import { LumpSumTool } from "./components/LumpSumTool";
import { ResultDisplay } from "./components/ResultDisplay";
import { SharedInputsPanel } from "./components/SharedInputsPanel";
import { initialState, useMortgageInputs } from "./state/mortgageInputs";
import type { MortgageInputs } from "./state/mortgageInputs";
import { clearInputs, loadInputs, saveInputs } from "./state/persistence";

const TABS = [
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
  | { kind: "invalid"; problems: string[] }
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

export function App() {
  // Load persisted inputs once, as the initial state (Req 1.2).
  // With nothing saved the seed is `initialState` itself, so the pristine-state
  // check below skips the write and storage stays empty (Req 2.6).
  const [seed] = useState(() => {
    const saved = loadInputs();
    return saved ? { ...initialState, ...saved } : initialState;
  });
  const { inputs, setField, reset } = useMortgageInputs(seed);

  // Persist every change to localStorage only (Req 1.3). The pristine initial
  // state is not written, so Clear/Reset leaves storage empty (Req 2.6).
  useEffect(() => {
    if (inputs !== initialState) saveInputs(inputs);
  }, [inputs]);

  const handleReset = useCallback(() => {
    reset();
    clearInputs();
  }, [reset]);

  const [activeTab, setActiveTab] = useState<ActiveTool>("extra");
  const [calculation, setCalculation] = useState<Calculation | null>(null);

  // Recalculate only on Calculate (Req 9.5); the engine call is pure.
  const handleCalculate = useCallback(() => {
    const built = buildEngineInput(inputs, activeTab, new Date());
    let outcome: Outcome;
    if (!built.ok) {
      outcome = { kind: "invalid", problems: built.problems };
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
  }, [inputs, activeTab]);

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
      <main className="meltdown-layout meltdown-layout--panel-tools">
        <SharedInputsPanel
          inputs={inputs}
          onChange={setField}
          onReset={handleReset}
        />
        <section
          data-testid="tool-region"
          className="meltdown-tools meltdown-panel"
          aria-label="Payoff tools"
        >
          <TabbedToolSwitcher
            tabs={TABS}
            activeId={activeTab}
            onSelect={(id) => setActiveTab(id as ActiveTool)}
          >
            {(id) =>
              id === "extra" ? (
                <ExtraPrincipalTool
                  value={inputs.extraPrincipalPennies}
                  onChange={(v) => setField("extraPrincipalPennies", v)}
                  warnings={warnings}
                />
              ) : (
                <LumpSumTool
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
            showEmptyState={current === null}
          />
        </section>
      </main>
      <DisclaimerFooter />
    </>
  );
}
