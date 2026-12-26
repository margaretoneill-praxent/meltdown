import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { YetiMascot } from "./YetiMascot";

const meta: Meta<typeof YetiMascot> = {
  title: "Components/YetiMascot",
  component: YetiMascot,
};
export default meta;
type Story = StoryObj<typeof YetiMascot>;

export const Medium: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", {
        name: "Meltdown the happy yeti",
      }),
    ).toBeInTheDocument();
  },
};

export const Small: Story = { args: { size: "sm" } };

export const Large: Story = { args: { size: "lg" } };

export const CustomTitle: Story = {
  args: { title: "Friendly yeti" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", { name: "Friendly yeti" }),
    ).toBeVisible();
  },
};
