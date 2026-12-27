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

/** The label may wrap into tspans on narrow charts, so read its full text. */
async function expectPayoffLabel(canvasElement: HTMLElement) {
  const label = canvasElement.querySelector(
    ".meltdown-payoff-chart__marker-label",
  );
  await expect(label?.textContent).toMatch(/^Paid off \w{3} \d{4}$/);
}

async function expectChartParts(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Remaining balance")).toBeInTheDocument();
  await expect(canvas.getByText("Baseline")).toBeInTheDocument();
  await expect(canvas.getByText("Accelerated")).toBeInTheDocument();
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
    await expectPayoffLabel(canvasElement);
  },
};

export const LumpSumPayoff: Story = {
  args: { baseline: shortBaseline, accelerated: shortAccelerated },
  play: async ({ canvasElement }) => {
    await expectChartParts(canvasElement);
    await expectPayoffLabel(canvasElement);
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
