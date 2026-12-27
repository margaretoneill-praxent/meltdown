import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildChartSeries,
  formatCompactMoney,
  formatMonthYear,
  selectYearTicks,
  yearOfMonthIndex,
} from "./payoffChartData";
import type { ChartRow } from "./PayoffChart";

function makeRows(
  startYear: number,
  startMonth: number,
  balances: number[],
): ChartRow[] {
  return balances.map((endBalancePennies, i) => {
    const index = startMonth - 1 + i;
    return {
      monthIndex: i + 1,
      calendarMonth: (index % 12) + 1,
      calendarYear: startYear + Math.floor(index / 12),
      endBalancePennies,
    };
  });
}

describe("formatCompactMoney abbreviates balance-axis ticks (Req 3.15)", () => {
  // Amounts are written in dollars and scaled to integer pennies.
  const PENNIES_PER_DOLLAR = 100;
  it.each([
    [0, "$0"],
    [950, "$950"],
    [999, "$999"],
    [1500, "$1.5K"],
    [1000, "$1K"],
    [240 * 1000, "$240K"],
    [999.95 * 1000, "$1M"],
    [1.2 * 1000 * 1000, "$1.2M"],
    [1000 * 1000, "$1M"],
    [12.5 * 1000 * 1000, "$12.5M"],
  ])("formats $%i dollars as %s", (dollars, expected) => {
    expect(formatCompactMoney(Math.round(dollars * PENNIES_PER_DOLLAR))).toBe(
      expected,
    );
  });

  it("never emits more than seven characters ($999.9K) for balances under $100M (Req 3.15)", () => {
    const maxDollars = 100 * 1000 * 1000 - 1;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: maxDollars }), (dollars) => {
        expect(
          formatCompactMoney(dollars * PENNIES_PER_DOLLAR).length,
        ).toBeLessThanOrEqual(7);
      }),
      { numRuns: 100 },
    );
  });
});

describe("formatMonthYear names the calendar month (Req 3.15)", () => {
  it("renders abbreviated month and year", () => {
    expect(formatMonthYear(3, 2028)).toBe("Mar 2028");
    expect(formatMonthYear(12, 2030)).toBe("Dec 2030");
  });
});

describe("buildChartSeries plots monthly points (Req 3.15, 3.6)", () => {
  const baseline = makeRows(2030, 11, [900, 800, 700, 600, 0]);
  const accelerated = makeRows(2030, 11, [500, 0]);
  const series = buildChartSeries(baseline, accelerated);

  it("emits one point per scheduled month rather than one per year", () => {
    expect(series.points).toHaveLength(5);
    expect(series.points.map((p) => [p.month, p.year])).toEqual([
      [11, 2030],
      [12, 2030],
      [1, 2031],
      [2, 2031],
      [3, 2031],
    ]);
  });

  it("ends the accelerated series at its payoff month with no later values", () => {
    expect(series.points.map((p) => p.accelerated)).toEqual([
      500,
      0,
      undefined,
      undefined,
      undefined,
    ]);
    expect(series.points.map((p) => p.baseline)).toEqual([
      900, 800, 700, 600, 0,
    ]);
  });

  it("reports a payoff marker for each series with its month and year (Req 3.15)", () => {
    expect(series.acceleratedPayoff).toEqual({
      x: series.points[1].x,
      balancePennies: 0,
      month: 12,
      year: 2030,
    });
    expect(series.baselinePayoff).toMatchObject({ month: 3, year: 2031 });
    expect(series.baselinePayoff?.x).toBe(series.points[4].x);
  });

  it("spans the first to last scheduled month", () => {
    expect(series.startX).toBe(series.points[0].x);
    expect(series.endX).toBe(series.points[4].x);
  });

  it("returns an empty series and no markers for empty schedules", () => {
    expect(buildChartSeries([], [])).toEqual({
      points: [],
      startX: 0,
      endX: 0,
      baselinePayoff: null,
      acceleratedPayoff: null,
    });
  });

  it("omits the marker when a series never reaches zero", () => {
    const partial = buildChartSeries(makeRows(2030, 1, [500, 400]), []);
    expect(partial.baselinePayoff).toBeNull();
    expect(partial.acceleratedPayoff).toBeNull();
  });

  it("maps a month index back to its calendar year", () => {
    expect(yearOfMonthIndex(series.points[2].x)).toBe(2031);
  });
});

describe("selectYearTicks chooses year ticks that cannot crowd (Req 3.15)", () => {
  const jan = (year: number) => year * 12;

  it("labels every year for a short schedule", () => {
    expect(selectYearTicks(jan(2026) + 2, jan(2029) + 5, 8)).toEqual([
      jan(2027),
      jan(2028),
      jan(2029),
    ]);
  });

  it("widens the step for a thirty-year schedule and aligns to the step", () => {
    const ticks = selectYearTicks(jan(2026), jan(2056) - 1, 7);
    expect(ticks.length).toBeLessThanOrEqual(7);
    expect(ticks.length).toBeGreaterThanOrEqual(4);
    expect(ticks.map(yearOfMonthIndex)).toEqual([
      2030, 2035, 2040, 2045, 2050, 2055,
    ]);
  });

  it("uses fewer ticks when fewer are allowed", () => {
    const ticks = selectYearTicks(jan(2026), jan(2056) - 1, 4);
    expect(ticks.length).toBeLessThanOrEqual(4);
  });

  it("falls back to the start month when the schedule has no January", () => {
    expect(selectYearTicks(jan(2026) + 2, jan(2026) + 8, 6)).toEqual([
      jan(2026) + 2,
    ]);
  });

  it("returns no ticks for an empty range", () => {
    expect(selectYearTicks(0, 0, 6)).toEqual([]);
  });

  it("stays within the range, ascending, and under the limit for any schedule (Req 3.15)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1990 * 12, max: 2100 * 12 }),
        fc.integer({ min: 1, max: 1200 }),
        fc.integer({ min: 2, max: 8 }),
        (start, length, max) => {
          const end = start + length;
          const ticks = selectYearTicks(start, end, max);
          expect(ticks.length).toBeLessThanOrEqual(Math.max(max, 1));
          for (const t of ticks) {
            expect(t).toBeGreaterThanOrEqual(start);
            expect(t).toBeLessThanOrEqual(end);
          }
          expect([...ticks].sort((a, b) => a - b)).toEqual(ticks);
        },
      ),
      { numRuns: 100 },
    );
  });
});
