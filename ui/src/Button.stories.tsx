import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { Button } from "./Button";

const meta: Meta<typeof Button> = {
  title: "Components/Button",
  component: Button,
  args: { label: "Save", onClick: fn() },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", { name: "Save" });
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveAttribute("aria-disabled");
    await userEvent.click(button);
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(2);
    button.blur();
  },
};

export const DifferentLabels: Story = {
  render: (args) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--meltdown-spacing-snowbank)",
      }}
    >
      <div>
        <Button {...args} label="OK" />
      </div>
      <div>
        <Button {...args} label="Calculate" />
      </div>
      <div>
        <Button
          {...args}
          label="Recalculate my payoff with these new numbers"
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("button")).toHaveLength(3);
    await expect(
      canvas.getByRole("button", { name: "Calculate" }),
    ).toBeEnabled();
  },
};

export const KeyboardFocus: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByRole("button", { name: "Save" }),
    ).toHaveFocus();
  },
};
