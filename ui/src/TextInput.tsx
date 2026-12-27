import { useId } from "react";
import { ErrorList } from "./ErrorList";
import { joinDescribedBy } from "./describedBy";
import "./inputField.css";

export interface TextInputProps {
  label: string;
  value: string;
  onChange(text: string): void;
  required?: boolean;
  /** Ids of help text elements that describe this field; listed before the error list. */
  describedBy?: string;
  /** Error messages supplied by the consumer. */
  errors?: string[];
  id?: string;
  inputMode?: "text" | "numeric";
  maxLength?: number;
  placeholder?: string;
}

/** Plain text field with the approved field look, required marker and ErrorList (Req 4.2, 3.13). */
export function TextInput({
  label,
  value,
  onChange,
  required = false,
  describedBy,
  errors = [],
  id,
  inputMode = "text",
  maxLength,
  placeholder,
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorsId = `${inputId}-errors`;
  const invalid = errors.length > 0;

  return (
    <div
      className={`meltdown-text-input${invalid ? " meltdown-text-input--error" : ""}`}
    >
      <label className="meltdown-text-input__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="meltdown-text-input__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        className="meltdown-text-input__field"
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        required={required}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : "false"}
        aria-describedby={joinDescribedBy(
          describedBy,
          invalid ? errorsId : undefined,
        )}
        onChange={(event) => onChange(event.target.value)}
      />
      <ErrorList id={errorsId} messages={errors} />
    </div>
  );
}
