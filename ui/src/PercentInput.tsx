import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { maskDecimalInput } from "./mask";
import { formatPercent, parsePercent } from "./percent";
import "./PercentInput.css";

export interface PercentInputProps {
  label: string;
  required?: boolean;
  /** Current value scaled by ten thousand (5.125% is 51250); used for initial and external value. */
  value?: number | null;
  /** Emits the scaled integer, or null when empty or invalid. */
  onChange(scaled: number | null): void;
  /** Extra error messages supplied by the consumer. */
  errors?: string[];
  id?: string;
  /** Largest allowed scaled value; defaults to 300000 (30%). */
  max?: number;
}

const DEFAULT_MAX = 300000;
const PRECISION_MESSAGE = "Use at most four decimal places.";
const UNPARSEABLE_MESSAGE = "Enter a valid percentage.";

function displayFor(value: number | null | undefined): string {
  return value == null ? "" : formatPercent(value);
}

function validationMessages(text: string, parsed: number | null, max: number): string[] {
  if (text === "") return [];
  if (parsed === null) {
    const decimals = text.split(".")[1]?.length ?? 0;
    return [decimals > 4 ? PRECISION_MESSAGE : UNPARSEABLE_MESSAGE];
  }
  if (parsed > max) return [`Enter a rate between 0% and ${formatPercent(max)}.`];
  return [];
}

/** Percentage input: masked while typing, shows `%` when blurred, emits a ten-thousandths integer. (Req 6.1-6.5) */
export function PercentInput({
  label,
  required = false,
  value,
  onChange,
  errors = [],
  id,
  max = DEFAULT_MAX,
}: PercentInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorsId = `${inputId}-errors`;
  const [text, setText] = useState(() => displayFor(value));
  const focused = useRef(false);

  // Sync external value changes (e.g. Clear/Reset) while the user is not editing.
  // An undefined value means the consumer does not control the field.
  useEffect(() => {
    if (focused.current || value === undefined) return;
    setText((current) => {
      const parsed = parsePercent(current);
      const next = value ?? null;
      const invalidDraft = next === null && current !== "" && parsed === null;
      const overMaxDraft = next === null && parsed !== null && parsed > max;
      return parsed === next || invalidDraft || overMaxDraft ? current : displayFor(value);
    });
  }, [value, max]);

  const parsed = parsePercent(text);
  const messages = [...validationMessages(text, parsed, max), ...errors];
  const invalid = messages.length > 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const masked = maskDecimalInput(event.target.value);
    const scaled = parsePercent(masked);
    setText(masked);
    onChange(scaled !== null && scaled <= max ? scaled : null);
  }

  function handleFocus() {
    focused.current = true;
    setText((current) => current.replace(/%$/, ""));
  }

  function handleBlur() {
    focused.current = false;
    setText((current) => {
      const scaled = parsePercent(current);
      return scaled === null ? current : formatPercent(scaled);
    });
  }

  return (
    <div className={`meltdown-percent-input${invalid ? " meltdown-percent-input--error" : ""}`}>
      <label className="meltdown-percent-input__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="meltdown-percent-input__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        className="meltdown-percent-input__field"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        required={required}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : "false"}
        aria-describedby={invalid ? errorsId : undefined}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
      />
      {invalid && (
        <ul id={errorsId} role="list" className="meltdown-percent-input__errors">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
