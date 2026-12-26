import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { MonthYearPicker } from "./MonthYearPicker";

const meta: Meta<typeof MonthYearPicker> = {
  title: "Components/MonthYearPicker",
  component: MonthYearPicker,
  args: { label: "Reference month", onChange: () => {} },
};
export default meta;
type Story = StoryObj<typeof MonthYearPicker>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { value: { month: 3, year: 2027 } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByPlaceholderText("mm/yyyy"),
    ).toHaveValue("03/2027");
  },
};

export const TypedEntry: Story = {
  play: async ({ canvasElement }) => {
    const typed = within(canvasElement).getByPlaceholderText("mm/yyyy");
    await userEvent.type(typed, "03/2027");
    await expect(typed).toHaveValue("03/2027");
    await expect(typed).not.toHaveAttribute("aria-invalid");
    await expect(
      canvasElement.querySelector('input[type="month"]'),
    ).toHaveValue("2027-03");
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const InvalidEntry: Story = {
  play: async ({ canvasElement }) => {
    const typed = within(canvasElement).getByPlaceholderText("mm/yyyy");
    await userEvent.type(typed, "13/2027");
    await expect(typed).toHaveAttribute("aria-invalid", "true");
    await expect(within(canvasElement).getByRole("list")).toBeInTheDocument();
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const ErrorState: Story = {
  play: async ({ canvasElement }) => {
    const typed = within(canvasElement).getByPlaceholderText("mm/yyyy");
    await userEvent.type(typed, "13/2027");
    await expect(typed).toHaveAttribute("aria-invalid", "true");
    await expect(within(canvasElement).getByRole("list")).toBeInTheDocument();
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await userEvent.tab();
    await expect(
      within(canvasElement).getByPlaceholderText("mm/yyyy"),
    ).toHaveFocus();
  },
};
