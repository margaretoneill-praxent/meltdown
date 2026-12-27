import { useEffect, useId, useState } from "react";
import type { ChangeEvent } from "react";
import { ErrorList } from "@meltdown/ui";

export const MIN_TERM_MONTHS = 1;
export const MAX_TERM_MONTHS = 600;
const TERM_ERROR = `Enter a whole number of months between ${MIN_TERM_MONTHS} and ${MAX_TERM_MONTHS}.`;

export interface LoanTermFieldProps {
  label: string;
  value: number | null;
  onChange(months: number | null): void;
  describedBy?: string;
}

/** App-only digits-only integer field for Loan Term Months (1 to 600). */
export function LoanTermField({
  label,
  value,
  onChange,
  describedBy,
}: LoanTermFieldProps) {
  const id = useId();
  const errorsId = `${id}-errors`;
  const [text, setText] = useState(value === null ? "" : String(value));

  // Follow external changes (reset) without clobbering an invalid draft.
  useEffect(() => {
    setText((current) => {
      if (value === null) {
        const n = Number(current);
        return current === "" || !isValid(n) ? current : "";
      }
      return Number(current) === value ? current : String(value);
    });
  }, [value]);

  const invalid = text !== "" && !isValid(Number(text));

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const digits = event.target.value.replace(/\D/g, "");
    setText(digits);
    const n = Number(digits);
    onChange(digits !== "" && isValid(n) ? n : null);
  }

  return (
    // Reuses the approved MoneyInput field styles (Req 3.13, 3.14).
    <div
      className={`meltdown-money-input${invalid ? " meltdown-money-input--error" : ""}`}
    >
      <label className="meltdown-money-input__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="meltdown-money-input__field"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        aria-invalid={invalid ? "true" : "false"}
        aria-describedby={
          [describedBy, invalid ? errorsId : undefined]
            .filter(Boolean)
            .join(" ") || undefined
        }
        onChange={handleChange}
      />
      <ErrorList id={errorsId} messages={invalid ? [TERM_ERROR] : []} />
    </div>
  );
}

function isValid(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_TERM_MONTHS && n <= MAX_TERM_MONTHS;
}
