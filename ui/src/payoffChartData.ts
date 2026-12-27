import type { ChartRow } from "./PayoffChart";

/**
 * Pure helpers behind the Payoff Chart: compact axis currency, monthly series,
 * payoff markers, and year tick selection (Req 3.6, 3.15).
 */

const PENNIES_PER_DOLLAR = 100;
const THOUSAND = 1000;
const MILLION = THOUSAND * THOUSAND;
const MONTHS_PER_YEAR = 12;
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function trimmed(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Compact currency for balance-axis ticks: `$950`, `$240K`, `$1.2M`. Values
 * that round up to the next unit (for example 999.95K) promote to it.
 */
export function formatCompactMoney(pennies: number): string {
  const dollars = pennies / PENNIES_PER_DOLLAR;
  if (Math.round(dollars) < THOUSAND) return `$${Math.round(dollars)}`;
  const thousands = roundToTenth(dollars / THOUSAND);
  if (thousands < THOUSAND) return `$${trimmed(thousands)}K`;
  return `$${trimmed(roundToTenth(dollars / MILLION))}M`;
}

/** Abbreviated month and four-digit year, for example `Mar 2028`. */
export function formatMonthYear(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** Absolute month index used as the chart's numeric time axis. */
export function monthIndexOf(row: ChartRow): number {
  return row.calendarYear * MONTHS_PER_YEAR + row.calendarMonth - 1;
}

export function yearOfMonthIndex(index: number): number {
  return Math.floor(index / MONTHS_PER_YEAR);
}

export interface ChartPoint {
  /** Absolute month index (year * 12 + month - 1). */
  x: number;
  month: number;
  year: number;
  /** Balance in pennies; undefined once the series has paid off. */
  baseline?: number;
  accelerated?: number;
}

export interface PayoffMarker {
  x: number;
  balancePennies: number;
  label: string;
}

export interface ChartSeries {
  points: ChartPoint[];
  startX: number;
  endX: number;
  baselinePayoff: PayoffMarker | null;
  acceleratedPayoff: PayoffMarker | null;
}

function payoffMarker(rows: ChartRow[]): PayoffMarker | null {
  const last = rows[rows.length - 1];
  if (!last || last.endBalancePennies !== 0) return null;
  return {
    x: monthIndexOf(last),
    balancePennies: 0,
    label: `Paid off ${formatMonthYear(last.calendarMonth, last.calendarYear)}`,
  };
}

/**
 * One point per scheduled month. Each series contributes values only for its
 * own scheduled months, so the accelerated line ends at its payoff month.
 */
export function buildChartSeries(
  baseline: ChartRow[],
  accelerated: ChartRow[],
): ChartSeries {
  const byX = new Map<number, ChartPoint>();
  const point = (row: ChartRow): ChartPoint => {
    const x = monthIndexOf(row);
    let existing = byX.get(x);
    if (!existing) {
      existing = { x, month: row.calendarMonth, year: row.calendarYear };
      byX.set(x, existing);
    }
    return existing;
  };
  for (const row of baseline) point(row).baseline = row.endBalancePennies;
  for (const row of accelerated) point(row).accelerated = row.endBalancePennies;
  const points = [...byX.values()].sort((a, b) => a.x - b.x);
  return {
    points,
    startX: points.length ? points[0].x : 0,
    endX: points.length ? points[points.length - 1].x : 0,
    baselinePayoff: payoffMarker(baseline),
    acceleratedPayoff: payoffMarker(accelerated),
  };
}

const YEAR_STEPS = [1, 2, 5, 10, 20, 50, 100];

/**
 * January ticks at the smallest year step (1, 2, 5, 10, ...) that fits within
 * `maxTicks`, aligned to multiples of the step. A range without any January
 * falls back to its first month so the axis still carries a year label.
 */
export function selectYearTicks(
  startX: number,
  endX: number,
  maxTicks: number,
): number[] {
  if (endX <= startX) return [];
  const firstYear = Math.ceil(startX / MONTHS_PER_YEAR);
  const lastYear = Math.floor(endX / MONTHS_PER_YEAR);
  for (const step of YEAR_STEPS) {
    const ticks: number[] = [];
    for (
      let year = Math.ceil(firstYear / step) * step;
      year <= lastYear;
      year += step
    ) {
      ticks.push(year * MONTHS_PER_YEAR);
    }
    if (ticks.length <= maxTicks) {
      return ticks.length > 0 || step > 1 ? ticks : [startX];
    }
  }
  return [startX];
}
