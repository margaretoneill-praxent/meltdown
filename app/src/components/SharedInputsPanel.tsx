import { useId, useState } from "react";
import {
  Button,
  ErrorList,
  MoneyInput,
  MonthYearPicker,
  PercentInput,
} from "@meltdown/ui";
import type { MortgageInputs, SetField } from "../state/mortgageInputs";
import { hasAccountNumberLikeDigits } from "../state/persistence";
import { LoanTermField } from "./LoanTermField";
import "./SharedInputsPanel.css";

export interface SharedInputsPanelProps {
  inputs: MortgageInputs;
  onChange: SetField;
  /** Empties all inputs and storage; the panel remounts its fields (Req 2.6). */
  onReset?: () => void;
}

const ACCOUNT_NUMBER_ERROR =
  "Don't enter account numbers. Use a nickname such as 'Main house'.";

/**
 * App-only component (design.md "App-only components"). Controlled by state
 * held in `App`, outside the tabbed tools (Req 2.1, 2.2, 2.5, 2.10).
 */
export function SharedInputsPanel({
  inputs,
  onChange,
  onReset,
}: SharedInputsPanelProps) {
  // Bumping the key remounts fields so invalid drafts (whose value is already
  // null) are cleared too (Req 2.6).
  const [resetKey, setResetKey] = useState(0);
  const headingId = useId();
  const pmiHelpId = useId();
  const startHelpId = useId();
  const nameErrorId = `${headingId}-name-errors`;
  const nameInvalid = hasAccountNumberLikeDigits(inputs.loanName);

  return (
    <section
      className="meltdown-shared-inputs meltdown-panel"
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="meltdown-shared-inputs__heading">
        Your mortgage
      </h2>

      <fieldset
        key={`${resetKey}-loan`}
        className="meltdown-shared-inputs__group"
      >
        <legend className="meltdown-shared-inputs__legend">Loan</legend>
        {/* Reuses the approved MoneyInput field styles so every text field matches (Req 3.13, 3.14). */}
        <div
          className={`meltdown-money-input${nameInvalid ? " meltdown-money-input--error" : ""}`}
        >
          <label
            className="meltdown-money-input__label"
            htmlFor={`${headingId}-name`}
          >
            Loan name (optional)
          </label>
          <input
            id={`${headingId}-name`}
            className="meltdown-money-input__field"
            type="text"
            autoComplete="off"
            value={inputs.loanName}
            aria-invalid={nameInvalid ? "true" : "false"}
            aria-describedby={nameInvalid ? nameErrorId : undefined}
            onChange={(e) => onChange("loanName", e.target.value)}
          />
          <ErrorList
            id={nameErrorId}
            messages={nameInvalid ? [ACCOUNT_NUMBER_ERROR] : []}
          />
        </div>
        <MoneyInput
          label="Current loan balance"
          required
          value={inputs.balancePennies}
          onChange={(v) => onChange("balancePennies", v)}
        />
        <PercentInput
          label="Annual interest rate"
          required
          value={inputs.ratePercentScaled}
          onChange={(v) => onChange("ratePercentScaled", v)}
        />
      </fieldset>

      <fieldset
        key={`${resetKey}-payment`}
        className="meltdown-shared-inputs__group"
      >
        <legend className="meltdown-shared-inputs__legend">
          Monthly payment
        </legend>
        <MoneyInput
          label="Total monthly payment (principal, interest, escrow, PMI)"
          required
          value={inputs.totalPaymentPennies}
          onChange={(v) => onChange("totalPaymentPennies", v)}
        />
        <MoneyInput
          label="Monthly escrow (taxes and insurance), optional, included in total payment"
          value={inputs.escrowPennies}
          onChange={(v) => onChange("escrowPennies", v)}
        />
        <MoneyInput
          label="Monthly PMI (mortgage insurance), optional, included in total payment"
          value={inputs.pmiPennies}
          onChange={(v) => onChange("pmiPennies", v)}
        />
      </fieldset>

      <fieldset
        key={`${resetKey}-pmi`}
        className="meltdown-shared-inputs__group"
      >
        <legend className="meltdown-shared-inputs__legend">
          PMI details (optional)
        </legend>
        <p id={pmiHelpId} className="meltdown-shared-inputs__help">
          Original home value and loan term are only used for PMI.
        </p>
        <MoneyInput
          label="Original home value (optional)"
          value={inputs.originalHomeValuePennies}
          onChange={(v) => onChange("originalHomeValuePennies", v)}
          describedBy={pmiHelpId}
        />
        <LoanTermField
          label="Loan term in months (optional)"
          value={inputs.loanTermMonths}
          onChange={(v) => onChange("loanTermMonths", v)}
          describedBy={pmiHelpId}
        />
      </fieldset>

      <fieldset
        key={`${resetKey}-date`}
        className="meltdown-shared-inputs__group"
      >
        <legend className="meltdown-shared-inputs__legend">Start date</legend>
        <p id={startHelpId} className="meltdown-shared-inputs__help">
          The month your extra principal or lump sum starts. Payoff dates are
          counted from this month.
        </p>
        <MonthYearPicker
          label="Start month for the new payment"
          value={inputs.startMonth}
          onChange={(v) => onChange("startMonth", v)}
          describedBy={startHelpId}
        />
      </fieldset>
      <div className="meltdown-shared-inputs__actions">
        <Button
          label="Clear all inputs"
          onClick={() => {
            setResetKey((k) => k + 1);
            onReset?.();
          }}
        />
      </div>
    </section>
  );
}
