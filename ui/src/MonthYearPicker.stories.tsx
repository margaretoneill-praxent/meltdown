import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { MonthYearPicker } from "./MonthYearPicker";

const meta: Meta<typeof MonthYearPicker> = {
  title: "Components/MonthYearPicker",
  component: MonthYearPicker,
  args: {
    label: "Reference month",
    onChange: () => {},
    now: new Date(2026, 4, 15),
  },
  // Leave room below the field so the open popover is not clipped in review.
  decorators: [
    (Story) => (
      <div style={{ minHeight: "22rem", maxWidth: "24rem" }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof MonthYearPicker>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { value: { month: 3, year: 2027 } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByLabelText("Reference month"),
    ).toHaveValue("03/2027");
  },
};

export const TypingFormatsLive: Story = {
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByLabelText("Reference month");
    await userEvent.click(field);
    await userEvent.keyboard("0");
    await expect(field).toHaveValue("0");
    await userEvent.keyboard("3");
    await expect(field).toHaveValue("03/");
    await userEvent.keyboard("2027");
    await expect(field).toHaveValue("03/2027");
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const PickerOpen: Story = {
  args: { value: { month: 3, year: 2027 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Choose month and year" }),
    );
    await expect(canvas.getByRole("dialog")).toBeInTheDocument();
    await expect(
      canvas.getByRole("button", { name: "March 2027" }),
    ).toHaveFocus();
  },
};

export const ErrorState: Story = {
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByLabelText("Reference month");
    await userEvent.type(field, "13/2027");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(within(canvasElement).getByRole("list")).toBeInTheDocument();
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByLabelText("Reference month"),
    ).toHaveFocus();
  },
};
