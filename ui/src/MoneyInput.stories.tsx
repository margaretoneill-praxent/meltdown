import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { MoneyInput } from "./MoneyInput";

const meta: Meta<typeof MoneyInput> = {
  title: "Components/MoneyInput",
  component: MoneyInput,
  args: { label: "Loan balance", onChange: () => {} },
};
export default meta;
type Story = StoryObj<typeof MoneyInput>;

export const Empty: Story = {};

export const Required: Story = {
  args: { required: true },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Loan balance/);
    await expect(input).toHaveAttribute("aria-required", "true");
    await expect(canvasElement.textContent).toContain("*");
  },
};

export const Filled: Story = {
  args: { value: 123450 },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByLabelText(/Loan balance/),
    ).toHaveValue("$1,234.50");
  },
};

export const ErrorState: Story = {
  args: { value: 100000, errors: ["Amount cannot be negative."] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText(/Loan balance/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      canvas.getByText("Amount cannot be negative."),
    ).toBeInTheDocument();
  },
};

export const TypingFormatsLive: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Loan balance/);
    await userEvent.click(input);
    const steps: [string, string][] = [
      ["1", "$1"],
      ["2", "$12"],
      ["3", "$123"],
      ["4", "$1,234"],
      ["5", "$12,345"],
      ["6", "$123,456"],
      ["7", "$1,234,567"],
      [".", "$1,234,567."],
      ["5", "$1,234,567.5"],
      ["a", "$1,234,567.5"],
    ];
    for (const [key, shown] of steps) {
      await userEvent.keyboard(key);
      await expect(input).toHaveValue(shown);
    }
    await userEvent.tab();
    await expect(input).toHaveValue("$1,234,567.50");
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByLabelText(/Loan balance/),
    ).toHaveFocus();
  },
};

export const FocusedWithError: Story = {
  args: { value: 100000, errors: ["Amount cannot be negative."] },
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByLabelText(/Loan balance/),
    ).toHaveFocus();
  },
};
