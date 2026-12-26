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
    await expect(
      within(canvasElement).getByLabelText(/Annual interest rate/),
    ).toHaveAttribute("aria-required", "true");
  },
};

export const Filled: Story = {
  args: { value: 51250 },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByLabelText(/Annual interest rate/),
    ).toHaveValue("5.125%");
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
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const ErrorState: Story = {
  args: { value: 350000, errors: ["Enter a rate from 0% to 30%."] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText(/Annual interest rate/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      canvas.getByText("Enter a rate from 0% to 30%."),
    ).toBeInTheDocument();
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByLabelText(/Annual interest rate/),
    ).toHaveFocus();
  },
};

export const TypingFormatsLive: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(
      /Annual interest rate/,
    ) as HTMLInputElement;
    await userEvent.click(input);
    const steps: Array<[string, string]> = [
      ["6", "6%"],
      [".", "6.%"],
      ["1", "6.1%"],
      ["2", "6.12%"],
      ["5", "6.125%"],
      ["0", "6.1250%"],
      ["9", "6.1250%"],
    ];
    for (const [key, expected] of steps) {
      await userEvent.keyboard(key);
      await expect(input).toHaveValue(expected);
    }
    await expect(input.selectionStart).toBe(6);
    await userEvent.tab();
    await expect(input).toHaveValue("6.125%");
  },
};
