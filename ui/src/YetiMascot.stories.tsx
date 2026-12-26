import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import referenceArt from "./assets/yeti-reference.png";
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
export const OnGlacierWhite: Story = {
  render: () => (
    <div
      style={{
        display: "flex",
        gap: 32,
        alignItems: "flex-end",
        padding: 24,
        background: "var(--meltdown-glacier-white)",
      }}
    >
      <YetiMascot size="sm" />
      <YetiMascot size="md" />
      <YetiMascot size="lg" />
    </div>
  ),
};

export const SideBySideWithReference: Story = {
  render: () => (
    <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
      <figure style={{ margin: 0 }}>
        <img src={referenceArt} alt="Reference yeti artwork" width={240} />
        <figcaption>Reference artwork</figcaption>
      </figure>
      <figure style={{ margin: 0, width: 240 }}>
        <YetiMascot size="lg" />
        <figcaption>YetiMascot (lg)</figcaption>
      </figure>
    </div>
  ),
};
