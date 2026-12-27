import { useId } from "react";
import { formatPercentLive } from "./liveFormat";
import { formatPercent, parsePercent } from "./percent";
import { ErrorList } from "./ErrorList";
import { useMaskedInput } from "./useMaskedInput";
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
const UNPARSEABLE_MESSAGE = "Enter a valid percentage.";

function displayFor(value: number | null | undefined): string {
  return value == null ? "" : formatPercent(value);
}

function validationMessages(
  text: string,
  parsed: number | null,
  max: number,
): string[] {
  if (text === "") return [];
  if (parsed === null) return [UNPARSEABLE_MESSAGE];
  if (parsed > max)
    return [`Enter a rate between 0% and ${formatPercent(max)}.`];
  return [];
}

/** Percentage input: formatted as you type with a trailing `%`, trims trailing zeros on blur, emits a ten-thousandths integer. (Req 6.1-6.5) */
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
  const { text, inputProps } = useMaskedInput<number>({
    value,
    syncKey: `${value}|${max}`,
    format: formatPercentLive,
    toText: displayFor,
    matches: (current, external) => {
      const parsed = parsePercent(current);
      // A null value keeps an invalid or over-max draft the user is still editing.
      const draft = external === null && (parsed === null || parsed > max);
      return parsed === external || (draft && current !== "");
    },
    onTextChange: (next) => {
      const scaled = parsePercent(next);
      onChange(scaled !== null && scaled <= max ? scaled : null);
    },
    normalize: (current) => {
      const scaled = parsePercent(current);
      return scaled === null ? current : formatPercent(scaled);
    },
  });
  const inputRef = inputProps.ref;

  const parsed = parsePercent(text);
  const messages = [...validationMessages(text, parsed, max), ...errors];
  const invalid = messages.length > 0;

  /** Keeps the selection from extending past the trailing `%`. */
  function keepBeforePercent() {
    const input = inputRef.current;
    if (!input || !input.value.endsWith("%")) return;
    const limit = input.value.length - 1;
    const end = input.selectionEnd ?? limit;
    if (end <= limit) return;
    const start = Math.min(input.selectionStart ?? limit, limit);
    input.setSelectionRange(start, limit);
  }

  return (
    <div
      className={`meltdown-percent-input${invalid ? " meltdown-percent-input--error" : ""}`}
    >
      <label className="meltdown-percent-input__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="meltdown-percent-input__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        {...inputProps}
        id={inputId}
        className="meltdown-percent-input__field"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : "false"}
        aria-describedby={invalid ? errorsId : undefined}
        onFocus={() => {
          inputProps.onFocus();
          keepBeforePercent();
        }}
        onSelect={keepBeforePercent}
        onClick={keepBeforePercent}
        onKeyUp={keepBeforePercent}
      />
      <ErrorList id={errorsId} messages={messages} />
    </div>
  );
}
