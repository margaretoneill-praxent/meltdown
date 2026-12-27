/**
 * Story fixtures must model real payoffs so the legend shows a payoff date
 * for each series (Req 3.15).
 */
import { describe, expect, it } from "vitest";
import {
  buildFixtureSchedule,
  shortLoan,
  thirtyYearLoan,
  twentyYearLoan,
} from "./PayoffChart.fixtures";

describe("fixture schedules end at a zero balance (Req 3.15)", () => {
  for (const [name, loan] of [
    ["twenty-year", twentyYearLoan],
    ["thirty-year", thirtyYearLoan],
    ["short", shortLoan],
  ] as const) {
    it(`${name} baseline pays off in its final scheduled month`, () => {
      const rows = buildFixtureSchedule(loan);
      expect(rows).toHaveLength(loan.termMonths);
      expect(rows[rows.length - 1].endBalancePennies).toBe(0);
    });
  }
});
