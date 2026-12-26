import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ChangeEvent } from "react";
import { formatPercentLive } from "./liveFormat";
import { formatPercent, parsePercent } from "./percent";
import { ErrorList } from "./ErrorList";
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
  const [text, setText] = useState(() => displayFor(value));
  const focused = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [renderCount, rerender] = useReducer((n: number) => n + 1, 0);

  // Restore the caret after React writes the reformatted text.
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    inputRef.current?.setSelectionRange(
      pendingCaret.current,
      pendingCaret.current,
    );
    pendingCaret.current = null;
  }, [text, renderCount]);

  // Sync external value changes (e.g. Clear/Reset) while the user is not editing.
  // An undefined value means the consumer does not control the field.
  useEffect(() => {
    if (focused.current || value === undefined) return;
    setText((current) => {
      const parsed = parsePercent(current);
      const next = value ?? null;
      const invalidDraft = next === null && current !== "" && parsed === null;
      const overMaxDraft = next === null && parsed !== null && parsed > max;
      return parsed === next || invalidDraft || overMaxDraft
        ? current
        : displayFor(value);
    });
  }, [value, max]);

  const parsed = parsePercent(text);
  const messages = [...validationMessages(text, parsed, max), ...errors];
  const invalid = messages.length > 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const target = event.target;
    let raw = target.value;
    let caret = target.selectionStart ?? raw.length;
    const inputType = (event.nativeEvent as InputEvent).inputType;
    // Backspace over the trailing % removes the last digit instead.
    if (
      inputType === "deleteContentBackward" &&
      text.endsWith("%") &&
      raw === text.slice(0, -1)
    ) {
      raw = raw.slice(0, -1);
      caret = raw.length;
    }
    const result = formatPercentLive(raw, caret);
    const scaled = parsePercent(result.text);
    pendingCaret.current = result.caret;
    setText(result.text);
    onChange(scaled !== null && scaled <= max ? scaled : null);
    // An ignored key leaves the text unchanged; still re-render to restore the caret.
    rerender();
  }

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

  function handleFocus() {
    focused.current = true;
    keepBeforePercent();
  }

  function handleBlur() {
    focused.current = false;
    setText((current) => {
      const scaled = parsePercent(current);
      return scaled === null ? current : formatPercent(scaled);
    });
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
        ref={inputRef}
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
        onSelect={keepBeforePercent}
        onClick={keepBeforePercent}
        onKeyUp={keepBeforePercent}
        onBlur={handleBlur}
      />
      <ErrorList id={errorsId} messages={messages} />
    </div>
  );
}
