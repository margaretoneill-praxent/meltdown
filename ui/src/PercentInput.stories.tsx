import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { PercentInput } from "./PercentInput";

const meta: Meta<typeof PercentInput> = {
  title: "Components/PercentInput",
  component: PercentInput,
  args: { label: "Annual interest rate", onChange: () => {} },
};
export default meta;
type Story = StoryObj<typeof PercentInput>;

export const Empty: Story = {};

export const Required: Story = {
  args: { required: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByLabelText(/Annual interest rate/)).toHaveAttribute(
      "aria-required",
      "true",
    );
  },
};

export const Filled: Story = {
  args: { value: 51250 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByLabelText(/Annual interest rate/)).toHaveValue(
      "5.125%",
    );
  },
};

export const ZeroRate: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Annual interest rate/);
    await userEvent.type(input, "0");
    await expect(input).toHaveAttribute("aria-invalid", "false");
    await userEvent.tab();
    await expect(input).toHaveValue("0%");
    await expect(within(canvasElement).queryByRole("list")).toBeNull();
  },
};

export const OverMaximumError: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Annual interest rate/);
    await userEvent.type(input, "31");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(within(canvasElement).getByRole("list")).toBeInTheDocument();
  },
};
