import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { maskDecimalInput } from "./mask";
import { formatMoney, parseMoney } from "./money";
import "./MoneyInput.css";

export interface MoneyInputProps {
  label: string;
  required?: boolean;
  /** Current value in integer pennies; used for the initial and external value. */
  value?: number | null;
  onChange(pennies: number | null): void;
  /** Extra error messages supplied by the consumer. */
  errors?: string[];
  id?: string;
}

const UNPARSEABLE_MESSAGE = "Enter a valid dollar amount with at most two decimal places.";

function displayFor(value: number | null | undefined): string {
  return value == null ? "" : formatMoney(value);
}

/** Currency input: masked while typing, `$#,###.##` when blurred, emits pennies. (Req 5.1-5.5) */
export function MoneyInput({
  label,
  required = false,
  value,
  onChange,
  errors = [],
  id,
}: MoneyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorsId = `${inputId}-errors`;
  const [text, setText] = useState(() => displayFor(value));
  const [focused, setFocused] = useState(false);

  // Sync external value changes (e.g. Clear/Reset) while the user is not editing.
  // Only reacts when the `value` prop itself changes, so uncontrolled use keeps its text.
  const previousValue = useRef(value);
  useEffect(() => {
    if (previousValue.current === value) return;
    previousValue.current = value;
    setText((current) => (parseMoney(current) === (value ?? null) ? current : displayFor(value)));
  }, [value]);

  const parsed = parseMoney(text);
  const unparseable = text !== "" && parsed === null;
  const messages = unparseable ? [UNPARSEABLE_MESSAGE, ...errors] : errors;
  const invalid = messages.length > 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const masked = maskDecimalInput(event.target.value);
    setText(masked);
    onChange(parseMoney(masked));
  }

  function handleFocus() {
    setFocused(true);
    // Drop the dollar sign and commas for editing.
    setText((current) => (parseMoney(current) === null ? current : current.replace(/[$,]/g, "")));
  }

  function handleBlur() {
    setFocused(false);
    setText((current) => {
      const pennies = parseMoney(current);
      return pennies === null ? current : formatMoney(pennies);
    });
  }

  return (
    <div className={`meltdown-money-input${invalid ? " meltdown-money-input--error" : ""}`}>
      <label className="meltdown-money-input__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="meltdown-money-input__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        className="meltdown-money-input__field"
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
        <ul id={errorsId} role="list" className="meltdown-money-input__errors">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
