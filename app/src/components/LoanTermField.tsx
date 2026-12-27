import { useEffect, useState } from "react";
import { TextInput } from "@meltdown/ui";

export const MIN_TERM_MONTHS = 1;
export const MAX_TERM_MONTHS = 600;
const TERM_ERROR = `Enter a whole number of months between ${MIN_TERM_MONTHS} and ${MAX_TERM_MONTHS}.`;

export interface LoanTermFieldProps {
  label: string;
  value: number | null;
  onChange(months: number | null): void;
  describedBy?: string;
}

/** App-only digits-only integer field for Loan Term Months (1 to 600), built on the library TextInput. */
export function LoanTermField({
  label,
  value,
  onChange,
  describedBy,
}: LoanTermFieldProps) {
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

  function handleChange(next: string) {
    const digits = next.replace(/\D/g, "");
    setText(digits);
    const n = Number(digits);
    onChange(digits !== "" && isValid(n) ? n : null);
  }

  return (
    <TextInput
      label={label}
      value={text}
      onChange={handleChange}
      inputMode="numeric"
      describedBy={describedBy}
      errors={invalid ? [TERM_ERROR] : []}
    />
  );
}

function isValid(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_TERM_MONTHS && n <= MAX_TERM_MONTHS;
}
