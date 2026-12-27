import { useId } from "react";
import { formatMoneyLive } from "./liveFormat";
import { formatMoney, parseMoney } from "./money";
import { ErrorList } from "./ErrorList";
import { joinDescribedBy } from "./describedBy";
import { useMaskedInput } from "./useMaskedInput";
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
  /** Ids of help text elements that describe this field; listed before the error list. */
  describedBy?: string;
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
  describedBy,
}: MoneyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorsId = `${inputId}-errors`;
  const { text, inputProps } = useMaskedInput<number>({
    value,
    format: formatMoneyLive,
    toText: displayFor,
    matches: (current, external) => parseMoney(current) === external,
    onTextChange: (next) => onChange(parseMoney(next)),
    normalize: (current) => {
      const pennies = parseMoney(current);
      return pennies === null ? current : formatMoney(pennies);
    },
  });

  const unparseable = text !== "" && parseMoney(text) === null;
  const messages = unparseable ? [UNPARSEABLE_MESSAGE, ...errors] : errors;
  const invalid = messages.length > 0;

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
        {...inputProps}
        id={inputId}
        className="meltdown-money-input__field"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : "false"}
        aria-describedby={joinDescribedBy(
          describedBy,
          invalid ? errorsId : undefined,
        )}
      />
      <ErrorList id={errorsId} messages={messages} />
    </div>
  );
}
