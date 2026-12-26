import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { ErrorList } from "./ErrorList";

const meta: Meta<typeof ErrorList> = {
  title: "Components/ErrorList",
  component: ErrorList,
};
export default meta;
type Story = StoryObj<typeof ErrorList>;

export const Empty: Story = {
  args: { messages: [] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("list")).toBeNull();
  },
};

export const SingleMessage: Story = {
  args: { messages: ["Please correct the required inputs."] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole("listitem")).toHaveLength(
      1,
    );
  },
};

export const MultipleMessages: Story = {
  args: {
    messages: ["Enter a valid dollar amount.", "Amount cannot be negative."],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole("listitem")).toHaveLength(
      2,
    );
  },
};
