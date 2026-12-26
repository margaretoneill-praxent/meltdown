import { useEffect, useId, useState } from "react";
import "./MonthYearPicker.css";

export type MonthYear = { month: number; year: number };

export interface MonthYearPickerProps {
  label: string;
  value?: MonthYear | null;
  onChange(val: MonthYear | null): void;
  id?: string;
}

const MIN_YEAR = 1900;
const MAX_YEAR = 2200;
const TYPED_PATTERN = /^(\d{1,2})\/(\d{4})$/;
const NATIVE_PATTERN = /^(\d{4})-(\d{2})$/;
const ERROR_MESSAGE = `Enter a month from 1 to 12 and a year from ${MIN_YEAR} to ${MAX_YEAR}, as mm/yyyy.`;

function inRange(month: number, year: number): boolean {
  return month >= 1 && month <= 12 && year >= MIN_YEAR && year <= MAX_YEAR;
}

/** Parses `mm/yyyy` or `m/yyyy`; returns null when malformed or out of range. */
export function parseMonthYear(text: string): MonthYear | null {
  const match = TYPED_PATTERN.exec(text.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  return inRange(month, year) ? { month, year } : null;
}

function formatTyped({ month, year }: MonthYear): string {
  return `${String(month).padStart(2, "0")}/${year}`;
}

function formatNative({ month, year }: MonthYear): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseNative(text: string): MonthYear | null {
  const match = NATIVE_PATTERN.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return inRange(month, year) ? { month, year } : null;
}

export function MonthYearPicker({
  label,
  value,
  onChange,
  id,
}: MonthYearPickerProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const nativeId = `${baseId}-native`;
  const typedId = `${baseId}-typed`;
  const errorId = `${baseId}-errors`;

  const [typed, setTyped] = useState(value ? formatTyped(value) : "");
  const [invalid, setInvalid] = useState(false);

  const month = value?.month;
  const year = value?.year;
  // `null` means the parent controls the field and has cleared it; `undefined` means uncontrolled.
  const cleared = value === null;
  useEffect(() => {
    if (month !== undefined && year !== undefined) {
      setTyped((current) => {
        const parsed = parseMonthYear(current);
        return parsed && parsed.month === month && parsed.year === year
          ? current
          : formatTyped({ month, year });
      });
      setInvalid(false);
    } else if (cleared) {
      // Clear a valid entry; keep an invalid draft the user is still correcting.
      setTyped((current) => (parseMonthYear(current) === null ? current : ""));
    }
  }, [month, year, cleared]);

  const parsed = parseMonthYear(typed);
  const nativeValue = parsed ? formatNative(parsed) : "";

  function handleTyped(text: string) {
    setTyped(text);
    const result = parseMonthYear(text);
    setInvalid(text.trim() !== "" && result === null);
    onChange(result);
  }

  function handleNative(text: string) {
    const result = parseNative(text);
    setTyped(result ? formatTyped(result) : "");
    setInvalid(text !== "" && result === null);
    onChange(result);
  }

  const describedBy = invalid ? errorId : undefined;

  return (
    <div className="meltdown-month-year">
      <label className="meltdown-month-year__label" htmlFor={nativeId}>
        {label}
      </label>
      <div className="meltdown-month-year__controls">
        <input
          id={nativeId}
          className="meltdown-month-year__input"
          type="month"
          min={`${MIN_YEAR}-01`}
          max={`${MAX_YEAR}-12`}
          value={nativeValue}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(e) => handleNative(e.target.value)}
        />
        <div className="meltdown-month-year__field">
          <label className="meltdown-month-year__hint" htmlFor={typedId}>
            {`${label}, or type mm/yyyy`}
          </label>
          <input
            id={typedId}
            className="meltdown-month-year__input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="mm/yyyy"
            value={typed}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(e) => handleTyped(e.target.value)}
          />
        </div>
      </div>
      {invalid && (
        <ul role="list" id={errorId} className="meltdown-month-year__errors">
          <li>{ERROR_MESSAGE}</li>
        </ul>
      )}
    </div>
  );
}
