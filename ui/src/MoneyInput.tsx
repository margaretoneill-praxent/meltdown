import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ChangeEvent } from "react";
import { formatMoneyLive } from "./liveFormat";
import { formatMoney, parseMoney } from "./money";
import { ErrorList } from "./ErrorList";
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

const UNPARSEABLE_MESSAGE =
  "Enter a valid dollar amount with at most two decimal places.";

function displayFor(value: number | null | undefined): string {
  return value == null ? "" : formatMoney(value);
}

/** Currency input: formatted as you type, normalized to `$#,###.##` on blur, emits pennies. (Req 5.1-5.5) */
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
  // Only reacts when the `value` prop itself changes, so uncontrolled use keeps its text.
  const previousValue = useRef(value);
  useEffect(() => {
    if (previousValue.current === value) return;
    previousValue.current = value;
    setText((current) =>
      parseMoney(current) === (value ?? null) ? current : displayFor(value),
    );
  }, [value]);

  const parsed = parseMoney(text);
  const unparseable = text !== "" && parsed === null;
  const messages = unparseable ? [UNPARSEABLE_MESSAGE, ...errors] : errors;
  const invalid = messages.length > 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const target = event.target;
    let raw = target.value;
    let caret = target.selectionStart ?? raw.length;
    const inputType = (event.nativeEvent as InputEvent).inputType;
    let result = formatMoneyLive(raw, caret);
    // Deleting a comma changes nothing after reformatting, so delete the
    // neighboring digit instead of leaving the caret stuck.
    if (result.text === text && raw.length === text.length - 1) {
      if (inputType === "deleteContentBackward" && caret > 0) {
        raw = raw.slice(0, caret - 1) + raw.slice(caret);
        caret -= 1;
        result = formatMoneyLive(raw, caret);
      } else if (inputType === "deleteContentForward") {
        raw = raw.slice(0, caret) + raw.slice(caret + 1);
        result = formatMoneyLive(raw, caret);
      }
    }
    pendingCaret.current = result.caret;
    setText(result.text);
    onChange(parseMoney(result.text));
    // An ignored key leaves the text unchanged; still re-render to restore the caret.
    rerender();
  }

  function handleBlur() {
    setText((current) => {
      const pennies = parseMoney(current);
      return pennies === null ? current : formatMoney(pennies);
    });
  }

  return (
    <div
      className={`meltdown-money-input${invalid ? " meltdown-money-input--error" : ""}`}
    >
      <label className="meltdown-money-input__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="meltdown-money-input__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        ref={inputRef}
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
        onBlur={handleBlur}
      />
      <ErrorList id={errorsId} messages={messages} />
    </div>
  );
}
