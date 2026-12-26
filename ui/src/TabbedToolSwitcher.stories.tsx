import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { TabbedToolSwitcher } from "./TabbedToolSwitcher";

const TABS = [
  { id: "extra", label: "Extra Principal" },
  { id: "lump", label: "Lump Sum" },
];

function Demo({ initial }: { initial: string }) {
  const [active, setActive] = useState(initial);
  return (
    <TabbedToolSwitcher tabs={TABS} activeId={active} onSelect={setActive}>
      {(id) =>
        id === "extra" ? <p>Extra principal tool</p> : <p>Lump sum tool</p>
      }
    </TabbedToolSwitcher>
  );
}

const meta: Meta<typeof Demo> = {
  title: "Components/TabbedToolSwitcher",
  component: Demo,
  args: { initial: "extra" },
};
export default meta;
type Story = StoryObj<typeof Demo>;

export const ExtraPrincipalActive: Story = {};

export const LumpSumActive: Story = { args: { initial: "lump" } };

export const KeyboardNavigation: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("tab")).toHaveLength(2);
    await expect(canvas.getByText("Extra principal tool")).toBeInTheDocument();
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("tab", { name: "Lump Sum" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(canvas.getByText("Lump sum tool")).toBeInTheDocument();
    await expect(canvas.queryByText("Extra principal tool")).toBeNull();
    await userEvent.keyboard("{Home}");
    await expect(canvas.getByText("Extra principal tool")).toBeInTheDocument();
    await expect(canvas.queryByText("Lump sum tool")).toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByRole("tab", { name: "Extra Principal" }),
    ).toHaveFocus();
  },
};

export const Mobile360: Story = {
  parameters: { viewport: { defaultViewport: "mobile360" } },
};

export const Tablet768: Story = {
  parameters: { viewport: { defaultViewport: "tablet768" } },
};
