import { useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { ErrorList } from "./ErrorList";
import { joinDescribedBy } from "./describedBy";
import { MonthYearPopover } from "./MonthYearPopover";
import {
  MAX_YEAR,
  MIN_YEAR,
  formatMonthYear,
  maskMonthYear,
  maskMonthYearLive,
  parseMonthYear,
} from "./monthYear";
import type { MonthYear } from "./monthYear";
import { useMaskedInput } from "./useMaskedInput";
import "./MonthYearPicker.css";

export type { MonthYear };
export { formatMonthYear, maskMonthYear, parseMonthYear };

export interface MonthYearPickerProps {
  label: string;
  value?: MonthYear | null;
  onChange(val: MonthYear | null): void;
  id?: string;
  /** The date the popover opens on when the field is empty or invalid; defaults to the current date. */
  now?: Date;
  /** Ids of help text elements that describe the text field; listed before the error list. */
  describedBy?: string;
}

const ERROR_MESSAGE = `Enter a month from 1 to 12 and a year from ${MIN_YEAR} to ${MAX_YEAR}, as MM/YYYY.`;
const COMPLETE_LENGTH = 7;

function CalendarIcon() {
  return (
    <svg
      className="meltdown-month-year__icon"
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="2.5"
        y="4"
        width="15"
        height="13"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <line
        x1="2.5"
        y1="8"
        x2="17.5"
        y2="8"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <line
        x1="6.5"
        y1="2"
        x2="6.5"
        y2="5.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="13.5"
        y1="2"
        x2="13.5"
        y2="5.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * One masked `MM/YYYY` field with a calendar button that opens a month-grid
 * popover (plain React and ARIA, no dependency). (Req 7.1 to 7.6)
 */
export function MonthYearPicker({
  label,
  value,
  onChange,
  id,
  now,
  describedBy,
}: MonthYearPickerProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const errorId = `${baseId}-errors`;
  const dialogId = `${baseId}-popover`;

  const [blurred, setBlurred] = useState(false);
  // The month the popover opened on; null while it is closed.
  const [anchor, setAnchor] = useState<MonthYear | null>(null);
  const open = anchor !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const refocusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { text, setText, inputProps } = useMaskedInput<MonthYear>({
    value,
    syncKey: value ? `${value.month}/${value.year}` : value,
    format: maskMonthYearLive,
    toText: (external) => (external ? formatMonthYear(external) : ""),
    matches: (current, external) => {
      const parsed = parseMonthYear(current);
      return external === null
        ? parsed === null
        : parsed?.month === external.month && parsed.year === external.year;
    },
    onTextChange: (next) => {
      setBlurred(false);
      setAnchor(null);
      onChange(parseMonthYear(next));
    },
  });
  const inputRef = inputProps.ref;

  function closePopover() {
    setAnchor(null);
    inputRef.current?.focus();
  }

  // Click outside closes the popover and returns focus to the field (Req 7.4).
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;
      setAnchor(null);
      // The browser moves focus to the clicked element after this handler; if
      // nothing focusable took it, return it to the field.
      refocusTimer.current = setTimeout(() => {
        const active = document.activeElement;
        if (!active || active === document.body) inputRef.current?.focus();
      }, 0);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, inputRef]);

  useEffect(() => () => clearTimeout(refocusTimer.current), []);

  const parsed = parseMonthYear(text);
  const invalid =
    text !== "" &&
    parsed === null &&
    (blurred || text.length >= COMPLETE_LENGTH);

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget as Node | null;
    if (next && rootRef.current?.contains(next)) return;
    // Focus moved to another element: close without pulling focus back. A null
    // relatedTarget (Safari and Chromium can report it mid-click on a month
    // button) is not treated as leaving; click-outside covers the mouse. (Req 7.4)
    if (next) setAnchor(null);
    setBlurred(true);
  }

  function openPopover() {
    const today = now ?? new Date();
    setAnchor(
      parsed ?? { month: today.getMonth() + 1, year: today.getFullYear() },
    );
  }

  function pick(picked: MonthYear) {
    setText(formatMonthYear(picked));
    setBlurred(false);
    onChange(picked);
    closePopover();
  }

  function handleRootKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closePopover();
    }
  }

  return (
    <div
      ref={rootRef}
      className="meltdown-month-year"
      onKeyDown={handleRootKeyDown}
      onBlur={handleBlur}
    >
      <label className="meltdown-month-year__label" htmlFor={baseId}>
        {label}
      </label>
      <div className="meltdown-month-year__field">
        <input
          {...inputProps}
          id={baseId}
          className="meltdown-month-year__input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="MM/YYYY"
          aria-invalid={invalid ? "true" : undefined}
          aria-describedby={joinDescribedBy(
            describedBy,
            invalid ? errorId : undefined,
          )}
        />
        <button
          type="button"
          className="meltdown-month-year__calendar"
          aria-label="Choose month and year"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => (open ? setAnchor(null) : openPopover())}
        >
          <CalendarIcon />
        </button>
        {anchor && (
          <MonthYearPopover
            id={dialogId}
            label={label}
            anchor={anchor}
            selected={parsed}
            onPick={pick}
          />
        )}
      </div>
      <ErrorList id={errorId} messages={invalid ? [ERROR_MESSAGE] : []} />
    </div>
  );
}
