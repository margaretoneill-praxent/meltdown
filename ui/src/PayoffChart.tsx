import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "./money";
import "./PayoffChart.css";

/**
 * Minimal structural subset of the engine's `Row` type. `@meltdown/engine` is
 * not a declared dependency of this workspace, so the shape is defined locally;
 * engine rows are assignable to it.
 */
export interface ChartRow {
  monthIndex: number;
  calendarMonth: number;
  calendarYear: number;
  endBalancePennies: number;
}

export interface PayoffChartProps {
  baseline: ChartRow[];
  accelerated: ChartRow[];
  caption?: string;
}

export interface YearlyPoint {
  year: number;
  baselinePennies: number;
  acceleratedPennies: number;
}

function lastBalanceByYear(rows: ChartRow[]): Map<number, number> {
  const byYear = new Map<number, number>();
  for (const row of rows) byYear.set(row.calendarYear, row.endBalancePennies);
  return byYear;
}

/**
 * Downsamples both schedules to the end-of-year balance for every calendar
 * year either schedule touches. A schedule that has paid off reports zero
 * (Req 3.6).
 */
export function toYearlyPoints(
  baseline: ChartRow[],
  accelerated: ChartRow[],
): YearlyPoint[] {
  const base = lastBalanceByYear(baseline);
  const fast = lastBalanceByYear(accelerated);
  const years = [...new Set([...base.keys(), ...fast.keys()])].sort(
    (a, b) => a - b,
  );
  return years.map((year) => ({
    year,
    baselinePennies: base.get(year) ?? 0,
    acceleratedPennies: fast.get(year) ?? 0,
  }));
}

const DEFAULT_CAPTION =
  "Remaining balance by year: baseline versus accelerated payoff";

/**
 * Line chart of baseline and accelerated balances plus a visually hidden
 * summary table carrying the same yearly data for screen readers (Req 3.6).
 */
export function PayoffChart({
  baseline,
  accelerated,
  caption = DEFAULT_CAPTION,
}: PayoffChartProps) {
  const points = toYearlyPoints(baseline, accelerated);
  const data = points.map((p) => ({
    year: p.year,
    Baseline: p.baselinePennies / 100,
    Accelerated: p.acceleratedPennies / 100,
  }));
  return (
    <figure className="meltdown-payoff-chart">
      <div className="meltdown-payoff-chart__visual" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 16, bottom: 8, left: 16 }}
          >
            <CartesianGrid
              stroke="var(--meltdown-color-border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="year"
              stroke="var(--meltdown-color-text)"
              height={48}
              label={{
                value: "Year",
                position: "insideBottom",
                offset: 0,
                fill: "var(--meltdown-color-text)",
              }}
            />
            <YAxis
              stroke="var(--meltdown-color-text)"
              tickFormatter={(v: number) =>
                formatMoney(Math.round(v * 100)).replace(/\.00$/, "")
              }
              width={80}
              label={{
                value: "Remaining balance",
                angle: -90,
                position: "insideLeft",
                fill: "var(--meltdown-color-text)",
              }}
            />
            <Legend verticalAlign="bottom" />
            <Line
              type="monotone"
              dataKey="Baseline"
              stroke="var(--meltdown-chart-baseline)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="Accelerated"
              stroke="var(--meltdown-chart-accelerated)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="meltdown-payoff-chart__table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Baseline balance</th>
            <th scope="col">Accelerated balance</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.year}>
              <th scope="row">{p.year}</th>
              <td>{formatMoney(p.baselinePennies)}</td>
              <td>{formatMoney(p.acceleratedPennies)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
