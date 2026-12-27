import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { MAX_YEAR, MIN_YEAR } from "./monthYear";
import type { MonthYear } from "./monthYear";

export interface MonthYearPopoverProps {
  id: string;
  label: string;
  /** Month and year the popover opens on; read once when it mounts. */
  anchor: MonthYear;
  /** The currently entered month and year, shown as pressed. */
  selected: MonthYear | null;
  onPick(picked: MonthYear): void;
}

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

/**
 * The month-grid dialog for MonthYearPicker: year header with previous and
 * next arrows, twelve month buttons, and arrow-key navigation. Mount it while
 * open; focus moves to the anchor month on mount. (Req 7.3, 7.4, 7.6)
 */
export function MonthYearPopover({
  id,
  label,
  anchor,
  selected,
  onPick,
}: MonthYearPopoverProps) {
  const [viewYear, setViewYear] = useState(() =>
    Math.min(Math.max(anchor.year, MIN_YEAR), MAX_YEAR),
  );
  const [focusMonth, setFocusMonth] = useState(anchor.month);
  const monthRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingFocus = useRef(true);

  // Move focus onto the month button chosen by opening or by an arrow key.
  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    monthRefs.current[focusMonth - 1]?.focus();
  }, [focusMonth, viewYear]);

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

  function changeYear(delta: number) {
    setViewYear((current) =>
      Math.min(Math.max(current + delta, MIN_YEAR), MAX_YEAR),
    );
  }

  return (
    <div
      id={id}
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
          const isSelected =
            selected?.month === number && selected.year === viewYear;
          return (
            <button
              key={name}
              ref={(el) => {
                monthRefs.current[index] = el;
              }}
              type="button"
              className="meltdown-month-year__month"
              aria-label={`${name} ${viewYear}`}
              aria-pressed={isSelected}
              tabIndex={number === focusMonth ? 0 : -1}
              onClick={() => onPick({ month: number, year: viewYear })}
            >
              {name.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
