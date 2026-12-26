import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { CalculateButton } from "./CalculateButton";

const meta: Meta<typeof CalculateButton> = {
  title: "Components/CalculateButton",
  component: CalculateButton,
  args: { onClick: fn() },
};
export default meta;
type Story = StoryObj<typeof CalculateButton>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "Calculate",
    });
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveAttribute("aria-disabled");
    await userEvent.click(button);
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(2);
    await expect(button).toBeEnabled();
  },
};

export const CustomLabel: Story = {
  args: { children: "Recalculate" },
};
