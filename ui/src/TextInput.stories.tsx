import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { TextInput } from "./TextInput";

const meta: Meta<typeof TextInput> = {
  title: "Components/TextInput",
  component: TextInput,
  args: { label: "Loan name (optional)", value: "", onChange: () => {} },
};
export default meta;
type Story = StoryObj<typeof TextInput>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { value: "Main house" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByLabelText(/Loan name/)).toHaveValue(
      "Main house",
    );
  },
};

export const Required: Story = {
  args: { label: "Loan name", required: true },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText(/Loan name/);
    await expect(input).toHaveAttribute("aria-required", "true");
    await expect(canvasElement.textContent).toContain("*");
  },
};

export const WithHelpText: Story = {
  render: (args) => (
    <div>
      <p id="text-input-help">Use a nickname such as &apos;Main house&apos;.</p>
      <TextInput {...args} describedBy="text-input-help" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByLabelText(/Loan name/),
    ).toHaveAttribute("aria-describedby", "text-input-help");
  },
};

export const ErrorState: Story = {
  args: {
    value: "12345",
    errors: [
      "Don't enter account numbers. Use a nickname such as 'Main house'.",
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText(/Loan name/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(canvas.getByText(/Don't enter account numbers/)).toBeVisible();
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByLabelText(/Loan name/),
    ).toHaveFocus();
  },
};
