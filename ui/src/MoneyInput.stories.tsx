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

export const MaskAndFormat: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Loan balance/);
    await userEvent.type(input, "abc1234.5x");
    await expect(input).toHaveValue("1234.5");
    await userEvent.tab();
    await expect(input).toHaveValue("$1,234.50");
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
