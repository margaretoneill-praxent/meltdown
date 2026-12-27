import { act, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PayoffChart, toYearlyPoints, type ChartRow } from "./PayoffChart";
import * as chartData from "./payoffChartData";

// Pass-through spies: the real builders run, the spies only count calls.
vi.mock("./payoffChartData", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./payoffChartData")>();
  return {
    ...actual,
    buildChartSeries: vi.fn(actual.buildChartSeries),
    selectYearTicks: vi.fn(actual.selectYearTicks),
  };
});

// jsdom has no ResizeObserver; the chart measures its container with one.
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

// Baseline: Nov 2030 through Sep 2031. Accelerated pays off Jan 2031.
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
const source = readFileSync("src/PayoffChart.tsx", "utf8");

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
    expect(wrapper?.closest("[aria-hidden='true']")).not.toBeNull();
    expect(wrapper?.querySelector("svg.recharts-surface")).not.toBeNull();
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

  it("keeps the table in the accessibility tree without display:none", () => {
    expect(css).toMatch(
      /\.meltdown-payoff-chart__table[^{]*\{[^}]*position:\s*absolute/,
    );
    expect(css).not.toMatch(/display:\s*none/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe("PayoffChart axis title and legend sit outside the SVG (Req 3.15)", () => {
  it("shows the balance-axis title as unrotated HTML text above the plot", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const title = container.querySelector(".meltdown-payoff-chart__axis-title");
    expect(title).not.toBeNull();
    expect(title?.textContent).toBe("Remaining balance");
    expect(title?.closest("svg")).toBeNull();
    const visual = container.querySelector(".meltdown-payoff-chart__visual");
    expect(
      title!.compareDocumentPosition(visual!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/rotate\(/);
    expect(css).not.toMatch(/rotate|writing-mode/);
  });

  it("renders a legend below the plot with both series and solid swatches", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const legend = container.querySelector(".meltdown-payoff-chart__legend");
    expect(legend).not.toBeNull();
    expect(legend?.closest("svg")).toBeNull();
    expect(
      within(legend as HTMLElement).getByText("Baseline, paid off Sep 2031"),
    ).toBeTruthy();
    expect(
      within(legend as HTMLElement).getByText("Accelerated, paid off Jan 2031"),
    ).toBeTruthy();
    expect(
      legend?.querySelectorAll(".meltdown-payoff-chart__swatch"),
    ).toHaveLength(2);
    expect(css).toMatch(
      /\.meltdown-payoff-chart__swatch[^{]*\{[^}]*border-top:[^;]*solid/,
    );
  });

  it("centers the legend across the full card width so wide entries never overflow it (Req 3.15)", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const legend = container.querySelector<HTMLElement>(
      ".meltdown-payoff-chart__legend",
    );
    expect(legend?.style.getPropertyValue("--meltdown-payoff-plot-left")).toBe(
      "",
    );
    expect(css).not.toMatch(/plot-left|plot-right/);
    expect(css).toMatch(/justify-content:\s*center/);
  });
});

describe("PayoffChart draws straight solid lines (Req 3.12, 3.15)", () => {
  it("uses linear interpolation and no dash patterns", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    expect(source).toMatch(/type="linear"/);
    expect(source).not.toMatch(/type="monotone"/);
    expect(container.innerHTML).not.toMatch(/stroke-dasharray/i);
    expect(css).not.toMatch(/dashed|dotted/);
    const curves = container.querySelectorAll(".recharts-line-curve");
    expect(curves).toHaveLength(2);
    for (const curve of curves) {
      // A linear path contains only move/line commands, never Bezier curves.
      expect(curve.getAttribute("d")).toMatch(/^M[^A-Za-z]*(L[^A-Za-z]*)+$/);
    }
  });

  it("ends the accelerated line at payoff rather than running along zero", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const [baseLine, fastLine] = Array.from(
      container.querySelectorAll(".recharts-line-curve"),
    );
    const coords = (el: Element) =>
      (el.getAttribute("d") ?? "")
        .replace(/[ML]/g, " ")
        .trim()
        .split(/\s+/)
        .map((pair) => Number(pair.split(",")[0]));
    // Baseline spans 11 months, accelerated 3: its path stops far short.
    expect(coords(baseLine)).toHaveLength(11);
    expect(coords(fastLine)).toHaveLength(3);
  });

  it("marks the payoff points with dots and no in-plot text label (Req 3.15)", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    expect(
      container.querySelectorAll(".meltdown-payoff-chart__marker"),
    ).toHaveLength(2);
    expect(
      container.querySelector(".meltdown-payoff-chart__marker--accelerated"),
    ).not.toBeNull();
    const svg = container.querySelector("svg.recharts-surface");
    expect(svg?.textContent).not.toMatch(/paid off/i);
    expect(
      container.querySelector(".meltdown-payoff-chart__marker-label"),
    ).toBeNull();
    expect(source).not.toMatch(/MarkerLabel|marker-label/);
    expect(css).not.toMatch(/marker-label/);
  });

  it("puts each payoff month and year in its legend entry (Req 3.15)", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={accelerated} />,
    );
    const entries = Array.from(
      container.querySelectorAll(".meltdown-payoff-chart__legend li"),
    ).map((li) => li.textContent);
    expect(entries).toEqual([
      "Baseline, paid off Sep 2031",
      "Accelerated, paid off Jan 2031",
    ]);
  });

  it("keeps each legend entry together so it wraps as a unit (Req 3.15)", () => {
    expect(css).toMatch(
      /\.meltdown-payoff-chart__legend li\s*\{[^}]*white-space:\s*nowrap/,
    );
  });

  it("shows only the series name when a series never reaches zero (Req 3.15)", () => {
    const { container } = render(
      <PayoffChart baseline={baseline} accelerated={baseline.slice(0, 3)} />,
    );
    const entries = Array.from(
      container.querySelectorAll(".meltdown-payoff-chart__legend li"),
    ).map((li) => li.textContent);
    expect(entries).toEqual(["Baseline, paid off Sep 2031", "Accelerated"]);
  });

  it("styles chart text with Brand Font tokens and solid gridlines (Req 3.11, 3.12)", () => {
    expect(css).toMatch(/font-family:\s*var\(--meltdown-font-body\)/);
    expect(css).toMatch(/font-size:\s*var\(--meltdown-font-size-label\)/);
    for (const match of css.matchAll(/font-family:\s*([^;]+);/g)) {
      expect(match[1].startsWith("var(--meltdown-font-")).toBe(true);
    }
    expect(source).toMatch(
      /<CartesianGrid[^>]*stroke="var\(--meltdown-color-border\)"/,
    );
  });
});

// 30-year loan: 360 baseline months, accelerated pays off after 240.
const longBaseline = makeRows(
  2030,
  1,
  Array.from({ length: 360 }, (_, i) => (359 - i) * 1000),
);
const longAccelerated = makeRows(
  2030,
  1,
  Array.from({ length: 240 }, (_, i) => (239 - i) * 1500),
);

describe("PayoffChart draws only the payoff markers, not a dot per month (Req 3.6, 3.15, review W1)", () => {
  it("renders exactly one marker per line that reaches zero and no per-point dot elements", () => {
    const { container } = render(
      <PayoffChart baseline={longBaseline} accelerated={longAccelerated} />,
    );
    expect(container.querySelectorAll(".recharts-line-dots")).toHaveLength(0);
    expect(container.querySelectorAll(".recharts-line-dots > g")).toHaveLength(
      0,
    );
    expect(
      container.querySelectorAll("svg.recharts-surface circle"),
    ).toHaveLength(2);
    expect(
      container.querySelectorAll(".meltdown-payoff-chart__marker--baseline"),
    ).toHaveLength(1);
    expect(
      container.querySelectorAll(".meltdown-payoff-chart__marker--accelerated"),
    ).toHaveLength(1);
  });

  it("draws one marker for a line that reaches zero and none for a line that does not", () => {
    const { container } = render(
      <PayoffChart
        baseline={longBaseline}
        accelerated={longBaseline.slice(0, 50)}
      />,
    );
    expect(
      container.querySelectorAll(".meltdown-payoff-chart__marker"),
    ).toHaveLength(1);
    expect(
      container.querySelectorAll(".meltdown-payoff-chart__marker--accelerated"),
    ).toHaveLength(0);
  });

  it("draws the markers with a ReferenceDot and no per-point renderer", () => {
    expect(source).toMatch(/ReferenceDot/);
    expect(source).not.toMatch(/markerDot|MarkerDot/);
    expect(source).toMatch(/dot=\{false\}/);
  });
});

describe("PayoffChart memoizes its derived data (Req 3.6, 3.15, review W1)", () => {
  it("builds the series once across re-renders with the same schedules", () => {
    const build = vi.mocked(chartData.buildChartSeries);
    build.mockClear();
    const { rerender } = render(
      <PayoffChart baseline={longBaseline} accelerated={longAccelerated} />,
    );
    rerender(
      <PayoffChart baseline={longBaseline} accelerated={longAccelerated} />,
    );
    rerender(
      <PayoffChart
        baseline={longBaseline}
        accelerated={longAccelerated}
        caption="Another caption"
      />,
    );
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("rebuilds the series when the schedules change", () => {
    const build = vi.mocked(chartData.buildChartSeries);
    build.mockClear();
    const { rerender } = render(
      <PayoffChart baseline={longBaseline} accelerated={longAccelerated} />,
    );
    rerender(<PayoffChart baseline={longBaseline} accelerated={baseline} />);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it("keeps the series when only the measured width changes, and reselects ticks", () => {
    const build = vi.mocked(chartData.buildChartSeries);
    const ticks = vi.mocked(chartData.selectYearTicks);
    let notify: () => void = () => {};
    const OriginalObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        notify = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    let width = 800;
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({ width }) as DOMRect);
    try {
      build.mockClear();
      ticks.mockClear();
      render(
        <PayoffChart baseline={longBaseline} accelerated={longAccelerated} />,
      );
      expect(build).toHaveBeenCalledTimes(1);
      const ticksAfterMount = ticks.mock.calls.length;
      width = 360;
      act(() => notify());
      expect(build).toHaveBeenCalledTimes(1);
      expect(ticks.mock.calls.length).toBeGreaterThan(ticksAfterMount);
      const afterResize = ticks.mock.calls.length;
      act(() => notify());
      expect(ticks.mock.calls.length).toBe(afterResize);
    } finally {
      rect.mockRestore();
      globalThis.ResizeObserver = OriginalObserver;
    }
  });
});
