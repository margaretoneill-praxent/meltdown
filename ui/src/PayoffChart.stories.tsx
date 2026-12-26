import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { PayoffChart } from "./PayoffChart";
import type { ChartRow } from "./PayoffChart";

function schedule(
  startYear: number,
  months: number,
  startPennies: number,
): ChartRow[] {
  const step = Math.floor(startPennies / months);
  return Array.from({ length: months }, (_, i) => ({
    monthIndex: i + 1,
    calendarMonth: ((i + 0) % 12) + 1,
    calendarYear: startYear + Math.floor(i / 12),
    endBalancePennies: i === months - 1 ? 0 : startPennies - step * (i + 1),
  }));
}

const baseline = schedule(2026, 60, 30000000);
const accelerated = schedule(2026, 36, 30000000);

const meta: Meta<typeof PayoffChart> = {
  title: "Components/PayoffChart",
  component: PayoffChart,
  args: { baseline, accelerated },
};
export default meta;
type Story = StoryObj<typeof PayoffChart>;

export const BaselineVersusAccelerated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = canvas.getByRole("table");
    await expect(table).toBeInTheDocument();
    await expect(
      within(table).getByRole("columnheader", { name: "Baseline balance" }),
    ).toBeInTheDocument();
    await expect(
      within(table).getByRole("columnheader", { name: "Accelerated balance" }),
    ).toBeInTheDocument();
    // Five calendar years of data plus the header row.
    await expect(within(table).getAllByRole("row")).toHaveLength(6);
    await expect(
      within(table).getByText(
        "Remaining balance by year: baseline versus accelerated payoff",
      ),
    ).toBeInTheDocument();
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
  parameters: { viewport: { defaultViewport: "mobile360" } },
};

export const Tablet768: Story = {
  parameters: { viewport: { defaultViewport: "tablet768" } },
};
