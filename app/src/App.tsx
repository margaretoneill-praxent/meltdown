import "./App.css";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { createInitialState, useMortgageInputs } from "./state/mortgageInputs";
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
  const handleReset = useCallback(() => {
    setResetCount((n) => n + 1);
    const fresh = createInitialState(now());
    pristine.current = fresh;
    resetTo(fresh);
    clearInputs();
  }, [resetTo, now]);

  const [activeTab, setActiveTab] = useState<ActiveTool>("extra");
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const [warningFocusRequest, setWarningFocusRequest] = useState(0);
  const toolRegion = useRef<HTMLElement>(null);

  // Recalculate only on Calculate (Req 9.5); the engine call is pure.
  const handleCalculate = useCallback(() => {
    const built = buildEngineInput(inputs, activeTab, now());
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
    // One request per press, so repeated failures refocus the warning (Req 9.4).
    if (outcome.kind !== "ok") setWarningFocusRequest((n) => n + 1);
  }, [inputs, activeTab, now]);

  // Move focus to the warning only when a Calculate press asks for it, never
  // on typing or tab switches (Req 9.4). The effect keys on the counter alone.
  useEffect(() => {
    if (warningFocusRequest === 0) return;
    toolRegion.current
      ?.querySelector<HTMLElement>("[data-warning-region]")
      ?.focus();
  }, [warningFocusRequest]);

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
          ref={toolRegion}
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
