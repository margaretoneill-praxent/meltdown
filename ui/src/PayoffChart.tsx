import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "./money";
import {
  buildChartSeries,
  formatCompactMoney,
  formatMonthYear,
  selectYearTicks,
  yearOfMonthIndex,
  type ChartPoint,
  type PayoffMarker,
} from "./payoffChartData";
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
 * (Req 3.6). Feeds the accessible summary table.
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

/* Chart geometry in SVG user units. Recharts needs numbers, not CSS lengths. */
const FALLBACK_WIDTH = 640;
const NARROW_WIDTH = 480;
const HEIGHT_NARROW = 220;
const HEIGHT_WIDE = 280;
const Y_AXIS_WIDTH = 72;
const X_AXIS_HEIGHT = 28;
const MARGIN_RIGHT = 16;
const MARGIN_TOP = 12;
const X_PADDING_LEFT = 24;
const X_PADDING_RIGHT = 24;
const MIN_TICKS = 2;
const MAX_TICKS = 7;
const TICK_SPACING = 44;
const MARKER_RADIUS = 5;
const MARKER_LABEL_OFFSET = 10;
const LABEL_CHAR_WIDTH = 9;

/** Tracks an element's content width; 0 until measured (and in jsdom). */
function useMeasuredWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () =>
      setWidth(Math.floor(node.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

interface MarkerLabelProps {
  label: string;
  cx: number;
  cy: number;
  chartWidth: number;
  /** Pixels between this payoff dot and the baseline's payoff dot. */
  gapToBaseline: number;
}

/**
 * Payoff label beside the marker. Right of the dot is free space only while
 * the baseline curve is still far away, so the label goes right (one line,
 * else two) when the gap to the baseline's payoff dot can hold it, and wraps
 * to two lines on the left, under the accelerated curve, when the curves are
 * close. It never runs into the y-axis or off the chart (Req 3.15).
 */
function MarkerLabel({
  label,
  cx,
  cy,
  chartWidth,
  gapToBaseline,
}: MarkerLabelProps) {
  const rightEdge = chartWidth - MARGIN_RIGHT;
  const leftEdge = Y_AXIS_WIDTH + MARKER_LABEL_OFFSET;
  const oneLine = label.length * LABEL_CHAR_WIDTH;
  const splitAt = label.lastIndexOf(" ", label.lastIndexOf(" ") - 1);
  const twoLines = splitAt * LABEL_CHAR_WIDTH;
  const rightRoom =
    Math.min(rightEdge - cx, gapToBaseline) - MARKER_LABEL_OFFSET;
  if (oneLine <= rightRoom) {
    return (
      <text
        className="meltdown-payoff-chart__marker-label"
        x={cx + MARKER_LABEL_OFFSET}
        y={cy - MARKER_LABEL_OFFSET}
        textAnchor="start"
      >
        {label}
      </text>
    );
  }
  const right =
    twoLines <= rightRoom - MARKER_LABEL_OFFSET ||
    cx - MARKER_LABEL_OFFSET * 2 - twoLines < leftEdge;
  const x = right ? cx + MARKER_LABEL_OFFSET : cx - MARKER_LABEL_OFFSET * 2;
  return (
    <text
      className="meltdown-payoff-chart__marker-label"
      x={x}
      y={cy - MARKER_LABEL_OFFSET * 3}
      textAnchor={right ? "start" : "end"}
    >
      <tspan x={x}>{label.slice(0, splitAt)}</tspan>{" "}
      <tspan x={x} dy="1.2em">
        {label.slice(splitAt + 1)}
      </tspan>
    </text>
  );
}

interface MarkerDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: ChartPoint;
}

function markerDot(
  marker: PayoffMarker | null,
  series: "baseline" | "accelerated",
  chartWidth: number,
  showLabel: boolean,
  gapToBaseline: number,
) {
  return function MarkerDot({ cx, cy, index, payload }: MarkerDotProps) {
    if (
      !marker ||
      payload?.x !== marker.x ||
      cx === undefined ||
      cy === undefined
    ) {
      return <g key={index} />;
    }
    return (
      <g key={index}>
        <circle
          className={`meltdown-payoff-chart__marker meltdown-payoff-chart__marker--${series}`}
          cx={cx}
          cy={cy}
          r={MARKER_RADIUS}
        />
        {showLabel ? (
          <MarkerLabel
            label={marker.label}
            cx={cx}
            cy={cy}
            chartWidth={chartWidth}
            gapToBaseline={gapToBaseline}
          />
        ) : null}
      </g>
    );
  };
}

interface TooltipProps {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
}

function ChartTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const money = (pennies: number | undefined) =>
    pennies === undefined ? "Paid off" : formatMoney(pennies);
  return (
    <div className="meltdown-payoff-chart__tooltip">
      <p className="meltdown-payoff-chart__tooltip-title">
        {formatMonthYear(point.month, point.year)}
      </p>
      <p>Baseline: {money(point.baseline)}</p>
      <p>Accelerated: {money(point.accelerated)}</p>
    </div>
  );
}

/**
 * Line chart of monthly baseline and accelerated balances plus a visually
 * hidden summary table carrying the same yearly data for screen readers
 * (Req 3.6, 3.15). The axis title and legend are HTML so they can never
 * overlap SVG tick labels and can be centered on the plot area.
 */
export function PayoffChart({
  baseline,
  accelerated,
  caption = DEFAULT_CAPTION,
}: PayoffChartProps) {
  const [visualRef, measured] = useMeasuredWidth<HTMLDivElement>();
  const width = measured > 0 ? measured : FALLBACK_WIDTH;
  const narrow = width < NARROW_WIDTH;
  const chartHeight = narrow ? HEIGHT_NARROW : HEIGHT_WIDE;
  const series = buildChartSeries(baseline, accelerated);
  const yearly = toYearlyPoints(baseline, accelerated);
  // Allow one year label per TICK_SPACING of plot width so labels never touch.
  const plotWidth =
    width - Y_AXIS_WIDTH - MARGIN_RIGHT - X_PADDING_LEFT - X_PADDING_RIGHT;
  const maxTicks = Math.min(
    MAX_TICKS,
    Math.max(MIN_TICKS, Math.floor(plotWidth / TICK_SPACING)),
  );
  const ticks = selectYearTicks(series.startX, series.endX, maxTicks);
  const xTicks = ticks.length > 0 ? ticks : [series.startX];
  const plotLeft = Y_AXIS_WIDTH + X_PADDING_LEFT;
  const plotRight = width - MARGIN_RIGHT - X_PADDING_RIGHT;
  const pxPerMonth =
    (plotRight - plotLeft) / Math.max(series.endX - series.startX, 1);
  const gapToBaseline =
    series.baselinePayoff && series.acceleratedPayoff
      ? (series.baselinePayoff.x - series.acceleratedPayoff.x) * pxPerMonth
      : Infinity;
  const legendStyle = {
    "--meltdown-payoff-plot-left": `${Y_AXIS_WIDTH}px`,
    "--meltdown-payoff-plot-right": `${MARGIN_RIGHT}px`,
  } as CSSProperties;
  return (
    <figure className="meltdown-payoff-chart meltdown-figures">
      <div aria-hidden="true">
        <p className="meltdown-payoff-chart__axis-title">Remaining balance</p>
        <div
          className="meltdown-payoff-chart__visual"
          ref={visualRef}
          style={{ height: chartHeight }}
        >
          <div className="meltdown-payoff-chart__canvas">
            <LineChart
              width={width}
              height={chartHeight}
              data={series.points}
              margin={{
                top: MARGIN_TOP,
                right: MARGIN_RIGHT,
                bottom: 0,
                left: 0,
              }}
            >
              <CartesianGrid
                stroke="var(--meltdown-color-border)"
                vertical={false}
              />
              <XAxis
                dataKey="x"
                type="number"
                domain={[series.startX, series.endX]}
                ticks={xTicks}
                interval={0}
                tickFormatter={(x: number) => String(yearOfMonthIndex(x))}
                padding={{ left: X_PADDING_LEFT, right: X_PADDING_RIGHT }}
                height={X_AXIS_HEIGHT}
                tickMargin={8}
                stroke="var(--meltdown-color-text)"
              />
              <YAxis
                type="number"
                domain={[0, "auto"]}
                tickCount={5}
                width={Y_AXIS_WIDTH}
                tickMargin={8}
                tickFormatter={formatCompactMoney}
                stroke="var(--meltdown-color-text)"
              />
              <Tooltip
                content={<ChartTooltip />}
                cursor={{ stroke: "var(--meltdown-color-border)" }}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="baseline"
                name="Baseline"
                stroke="var(--meltdown-chart-baseline)"
                strokeWidth={2}
                dot={markerDot(
                  series.baselinePayoff,
                  "baseline",
                  width,
                  false,
                  0,
                )}
                activeDot={false}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="accelerated"
                name="Accelerated"
                stroke="var(--meltdown-chart-accelerated)"
                strokeWidth={2}
                dot={markerDot(
                  series.acceleratedPayoff,
                  "accelerated",
                  width,
                  true,
                  gapToBaseline,
                )}
                activeDot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </div>
        </div>
        <ul className="meltdown-payoff-chart__legend" style={legendStyle}>
          <li>
            <span className="meltdown-payoff-chart__swatch meltdown-payoff-chart__swatch--baseline" />
            Baseline
          </li>
          <li>
            <span className="meltdown-payoff-chart__swatch meltdown-payoff-chart__swatch--accelerated" />
            Accelerated
          </li>
        </ul>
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
          {yearly.map((p) => (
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
