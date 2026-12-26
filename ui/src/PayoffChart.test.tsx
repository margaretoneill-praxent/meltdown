import { render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PayoffChart, toYearlyPoints, type ChartRow } from "./PayoffChart";

// jsdom has no ResizeObserver; Recharts' ResponsiveContainer requires one.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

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

// Baseline: Nov 2030 through Feb 2032. Accelerated pays off Jan 2031.
const baseline = makeRows(
  2030,
  11,
  [
    900000, 800000, 700000, 600000, 500000, 400000, 300000, 200000, 100000,
    50000, 0,
  ],
);
const accelerated = makeRows(2030, 11, [700000, 400000, 0]);

const css = readFileSync("src/PayoffChart.css", "utf8");

describe("toYearlyPoints keeps the last balance of each calendar year (Req 3.6)", () => {
  it("emits one point per year and zero once a series has paid off", () => {
    expect(toYearlyPoints(baseline, accelerated)).toEqual([
      { year: 2030, baselinePennies: 800000, acceleratedPennies: 400000 },
      { year: 2031, baselinePennies: 0, acceleratedPennies: 0 },
    ]);
  });

  it("returns no points for empty schedules", () => {
    expect(toYearlyPoints([], [])).toEqual([]);
  });
});

describe("PayoffChart renders chart and summary table (Req 3.6, 4.2)", () => {
  it("hides the visual chart from assistive technology", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const wrapper = container.querySelector(".meltdown-payoff-chart__visual");
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(
      wrapper?.querySelector(".recharts-responsive-container"),
    ).not.toBeNull();
  });

  it("renders an accessible table with a caption and yearly rows", () => {
    render(<PayoffChart baseline={baseline} accelerated={accelerated} />);
    const table = screen.getByRole("table", { name: /remaining balance/i });
    expect(
      within(table).getByText(/remaining balance/i, { selector: "caption" }),
    ).toBeInTheDocument();
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    expect(headers).toEqual([
      "Year",
      "Baseline balance",
      "Accelerated balance",
    ]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(
      within(rows[0])
        .getAllByRole("rowheader")
        .concat(within(rows[0]).getAllByRole("cell"))
        .map((c) => c.textContent),
    ).toEqual(["2030", "$8,000.00", "$4,000.00"]);
    expect(
      within(rows[1])
        .getAllByRole("rowheader")
        .concat(within(rows[1]).getAllByRole("cell"))
        .map((c) => c.textContent),
    ).toEqual(["2031", "$0.00", "$0.00"]);
  });

  it("uses a custom caption when provided", () => {
    render(
      <PayoffChart
        baseline={baseline}
        accelerated={accelerated}
        caption="Custom caption"
      />,
    );
    expect(
      screen.getByRole("table", { name: "Custom caption" }),
    ).toBeInTheDocument();
  });

  it("places the legend below the plot so it cannot overlap the y-axis ticks at 360px (Req 3.8)", () => {
    const source = readFileSync("src/PayoffChart.tsx", "utf8");
    expect(source).toMatch(/<Legend[^>]*verticalAlign="bottom"/);
    expect(source).not.toMatch(/<Legend[^>]*verticalAlign="top"/);
  });
  it("keeps the table in the accessibility tree without display:none", () => {
    expect(css).toMatch(
      /\.meltdown-payoff-chart__table[^{]*\{[^}]*position:\s*absolute/,
    );
    expect(css).not.toMatch(/display:\s*none/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
