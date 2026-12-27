import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { PayoffChart } from "./PayoffChart";
import {
  buildFixtureSchedule,
  shortLoan,
  thirtyYearLoan,
  twentyYearLoan,
} from "./PayoffChart.fixtures";

const DOLLAR = 100;
const EXTRA = 250 * DOLLAR;

const twentyBaseline = buildFixtureSchedule(twentyYearLoan);
const twentyAccelerated = buildFixtureSchedule({
  ...twentyYearLoan,
  extraPennies: EXTRA,
});
const thirtyBaseline = buildFixtureSchedule(thirtyYearLoan);
const thirtyAccelerated = buildFixtureSchedule({
  ...thirtyYearLoan,
  extraPennies: 300 * DOLLAR,
});
const shortBaseline = buildFixtureSchedule(shortLoan);
const shortAccelerated = buildFixtureSchedule({
  ...shortLoan,
  lumpSumPennies: 10 * 1000 * DOLLAR,
});

const meta: Meta<typeof PayoffChart> = {
  title: "Components/PayoffChart",
  component: PayoffChart,
  args: { baseline: twentyBaseline, accelerated: twentyAccelerated },
  parameters: {
    // Axe cannot resolve a background colour behind SVG text, so it reports
    // chart tick labels as "needs review". The SVG is aria-hidden (the yearly
    // table carries the data) and its text uses the same token pairing as the
    // HTML title and legend, which axe does check.
    a11y: {
      config: {
        rules: [{ id: "color-contrast", selector: ":not(svg *)" }],
      },
    },
  },
};
export default meta;
type Story = StoryObj<typeof PayoffChart>;

/** Payoff dates live in the HTML legend; the SVG carries no text label (Req 3.15). */
async function expectPayoffLegend(canvasElement: HTMLElement) {
  const entries = Array.from(
    canvasElement.querySelectorAll(".meltdown-payoff-chart__legend li"),
  ).map((li) => li.textContent);
  await expect(entries[0]).toMatch(/^Baseline, paid off \w{3} \d{4}$/);
  await expect(entries[1]).toMatch(/^Accelerated, paid off \w{3} \d{4}$/);
  await expect(
    canvasElement.querySelector("svg.recharts-surface")?.textContent,
  ).not.toMatch(/paid off/i);
  await expect(
    canvasElement.querySelector(".meltdown-payoff-chart__marker--accelerated"),
  ).not.toBeNull();
}

async function expectChartParts(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Remaining balance")).toBeInTheDocument();
  await expectPayoffLegend(canvasElement);
}

export const BaselineVersusAccelerated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectChartParts(canvasElement);
    const table = canvas.getByRole("table");
    await expect(
      within(table).getByRole("columnheader", { name: "Baseline balance" }),
    ).toBeInTheDocument();
    await expect(
      within(table).getByRole("columnheader", { name: "Accelerated balance" }),
    ).toBeInTheDocument();
    // Twenty years from March 2026 touches 2026 through 2046, plus the header row.
    await expect(within(table).getAllByRole("row")).toHaveLength(22);
    await expect(
      within(table).getByText(
        "Remaining balance by year: baseline versus accelerated payoff",
      ),
    ).toBeInTheDocument();
  },
};

export const LumpSumPayoff: Story = {
  args: { baseline: shortBaseline, accelerated: shortAccelerated },
  play: async ({ canvasElement }) => {
    await expectChartParts(canvasElement);
  },
};

export const LongThirtyYear: Story = {
  args: { baseline: thirtyBaseline, accelerated: thirtyAccelerated },
  play: async ({ canvasElement }) => {
    await expectChartParts(canvasElement);
  },
};

export const CustomCaption: Story = {
  args: { caption: "Balance by year for the sample loan" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("Balance by year for the sample loan"),
    ).toBeInTheDocument();
  },
};

export const Mobile360: Story = {
  args: { baseline: thirtyBaseline, accelerated: thirtyAccelerated },
  parameters: { viewport: { defaultViewport: "mobile360" } },
};

export const Tablet768: Story = {
  args: { baseline: thirtyBaseline, accelerated: thirtyAccelerated },
  parameters: { viewport: { defaultViewport: "tablet768" } },
};
