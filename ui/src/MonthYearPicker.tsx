import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ChangeEvent, FocusEvent, KeyboardEvent } from "react";
import { ErrorList } from "./ErrorList";
import {
  MAX_YEAR,
  MIN_YEAR,
  formatMonthYear,
  maskMonthYear,
  maskMonthYearLive,
  parseMonthYear,
} from "./monthYear";
import type { MonthYear } from "./monthYear";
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
}

const ERROR_MESSAGE = `Enter a month from 1 to 12 and a year from ${MIN_YEAR} to ${MAX_YEAR}, as MM/YYYY.`;
const COMPLETE_LENGTH = 7;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTHS_PER_ROW = 4;

/** Moves a (month, year) pair by `delta` months, or null when it leaves the supported years. */
function step(month: number, year: number, delta: number): MonthYear | null {
  const index = year * 12 + (month - 1) + delta;
  const next = { month: (index % 12) + 1, year: Math.floor(index / 12) };
  return next.year < MIN_YEAR || next.year > MAX_YEAR ? null : next;
}

const KEY_DELTAS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -MONTHS_PER_ROW,
  ArrowDown: MONTHS_PER_ROW,
};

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
}: MonthYearPickerProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const errorId = `${baseId}-errors`;
  const dialogId = `${baseId}-popover`;

  const [text, setText] = useState(() => (value ? formatMonthYear(value) : ""));
  const [blurred, setBlurred] = useState(false);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(MIN_YEAR);
  const [focusMonth, setFocusMonth] = useState(1);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const monthRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingCaret = useRef<number | null>(null);
  const pendingFocus = useRef(false);
  const refocusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [renderCount, rerender] = useReducer((n: number) => n + 1, 0);

  const month = value?.month;
  const year = value?.year;
  // `null` means the parent controls the field and has cleared it; `undefined` means uncontrolled.
  const cleared = value === null;
  useEffect(() => {
    if (month !== undefined && year !== undefined) {
      setText((current) => {
        const parsed = parseMonthYear(current);
        return parsed && parsed.month === month && parsed.year === year
          ? current
          : formatMonthYear({ month, year });
      });
    } else if (cleared) {
      // Clear a valid entry; keep an incomplete draft the user is still typing.
      setText((current) => (parseMonthYear(current) === null ? current : ""));
    }
  }, [month, year, cleared]);

  // Restore the caret after React writes the reformatted text.
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    inputRef.current?.setSelectionRange(
      pendingCaret.current,
      pendingCaret.current,
    );
    pendingCaret.current = null;
  }, [text, renderCount]);

  // Move focus onto the month button chosen by opening or by an arrow key.
  useEffect(() => {
    if (!open || !pendingFocus.current) return;
    pendingFocus.current = false;
    monthRefs.current[focusMonth - 1]?.focus();
  }, [open, focusMonth, viewYear]);

  function closePopover() {
    setOpen(false);
    inputRef.current?.focus();
  }

  // Click outside closes the popover and returns focus to the field (Req 7.4).
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
      // The browser moves focus to the clicked element after this handler; if
      // nothing focusable took it, return it to the field.
      refocusTimer.current = setTimeout(() => {
        const active = document.activeElement;
        if (!active || active === document.body) inputRef.current?.focus();
      }, 0);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => () => clearTimeout(refocusTimer.current), []);

  const parsed = parseMonthYear(text);
  const invalid =
    text !== "" &&
    parsed === null &&
    (blurred || text.length >= COMPLETE_LENGTH);
  const describedBy = invalid ? errorId : undefined;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const target = event.target;
    let raw = target.value;
    let caret = target.selectionStart ?? raw.length;
    const inputType = (event.nativeEvent as InputEvent).inputType;
    let result = maskMonthYearLive(raw, caret);
    // Deleting the slash changes nothing after masking, so delete the
    // neighboring digit instead of leaving the caret stuck.
    if (result.text === text && raw.length === text.length - 1) {
      if (inputType === "deleteContentBackward" && caret > 0) {
        raw = raw.slice(0, caret - 1) + raw.slice(caret);
        caret -= 1;
        result = maskMonthYearLive(raw, caret);
      } else if (inputType === "deleteContentForward") {
        raw = raw.slice(0, caret) + raw.slice(caret + 1);
        result = maskMonthYearLive(raw, caret);
      }
    }
    pendingCaret.current = result.caret;
    setText(result.text);
    setBlurred(false);
    setOpen(false);
    onChange(parseMonthYear(result.text));
    // An ignored key leaves the text unchanged; still re-render to restore the caret.
    rerender();
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget as Node | null;
    if (next && rootRef.current?.contains(next)) return;
    setBlurred(true);
  }

  function openPopover() {
    const anchor = parsed ?? {
      month: (now ?? new Date()).getMonth() + 1,
      year: (now ?? new Date()).getFullYear(),
    };
    setViewYear(Math.min(Math.max(anchor.year, MIN_YEAR), MAX_YEAR));
    setFocusMonth(anchor.month);
    pendingFocus.current = true;
    setOpen(true);
  }

  function pick(pickedMonth: number) {
    const picked = { month: pickedMonth, year: viewYear };
    setText(formatMonthYear(picked));
    setBlurred(false);
    onChange(picked);
    closePopover();
  }

  function handleGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta = KEY_DELTAS[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const next = step(focusMonth, viewYear, delta);
    if (!next) return;
    pendingFocus.current = true;
    setViewYear(next.year);
    setFocusMonth(next.month);
  }

  function handleRootKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closePopover();
    }
  }

  function changeYear(delta: number) {
    setViewYear((current) =>
      Math.min(Math.max(current + delta, MIN_YEAR), MAX_YEAR),
    );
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
          ref={inputRef}
          id={baseId}
          className="meltdown-month-year__input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="MM/YYYY"
          value={text}
          aria-invalid={invalid ? "true" : undefined}
          aria-describedby={describedBy}
          onChange={handleChange}
        />
        <button
          type="button"
          className="meltdown-month-year__calendar"
          aria-label="Choose month and year"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => (open ? setOpen(false) : openPopover())}
        >
          <CalendarIcon />
        </button>
        {open && (
          <div
            id={dialogId}
            className="meltdown-month-year__popover"
            role="dialog"
            aria-modal="false"
            aria-label={`${label}: choose month and year`}
          >
            <div className="meltdown-month-year__nav">
              <button
                type="button"
                className="meltdown-month-year__year-button"
                aria-label="Previous year"
                disabled={viewYear <= MIN_YEAR}
                onClick={() => changeYear(-1)}
              >
                <span aria-hidden="true">‹</span>
              </button>
              <span className="meltdown-month-year__year" aria-live="polite">
                {viewYear}
              </span>
              <button
                type="button"
                className="meltdown-month-year__year-button"
                aria-label="Next year"
                disabled={viewYear >= MAX_YEAR}
                onClick={() => changeYear(1)}
              >
                <span aria-hidden="true">›</span>
              </button>
            </div>
            <div
              className="meltdown-month-year__grid"
              role="group"
              aria-label={`Months of ${viewYear}`}
              onKeyDown={handleGridKeyDown}
            >
              {MONTH_NAMES.map((name, index) => {
                const number = index + 1;
                const selected =
                  parsed?.month === number && parsed.year === viewYear;
                return (
                  <button
                    key={name}
                    ref={(el) => {
                      monthRefs.current[index] = el;
                    }}
                    type="button"
                    className="meltdown-month-year__month"
                    aria-label={`${name} ${viewYear}`}
                    aria-pressed={selected}
                    tabIndex={number === focusMonth ? 0 : -1}
                    onClick={() => pick(number)}
                  >
                    {name.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <ErrorList id={errorId} messages={invalid ? [ERROR_MESSAGE] : []} />
    </div>
  );
}
