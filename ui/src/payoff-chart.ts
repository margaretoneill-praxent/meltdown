/**
 * Separate entry point for the payoff chart (`@meltdown/ui/payoff-chart`).
 * The chart pulls in Recharts, so it is kept out of the main `index.ts` barrel:
 * the app imports it lazily and Recharts lands in its own chunk (Req 3.6, 1.4).
 */
export { PayoffChart, toYearlyPoints } from "./PayoffChart";
export type { ChartRow, PayoffChartProps, YearlyPoint } from "./PayoffChart";
