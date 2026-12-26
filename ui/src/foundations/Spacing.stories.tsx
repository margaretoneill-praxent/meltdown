import { useLayoutEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import {
  spacing,
  spacingAliases,
  spacingPx,
  type SpacingStep,
} from "@meltdown/tokens/values";
import "./foundations.css";

const steps = Object.keys(spacing) as SpacingStep[];

/** Bar sized by a real token; the pixel value is read back from the layout. */
function TokenBar({
  customProperty,
  alias,
}: {
  customProperty: string;
  alias?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (ref.current)
      setPx(Math.round(ref.current.getBoundingClientRect().width));
  }, []);
  return (
    <>
      <span className="meltdown-figures" data-testid="resolved-px">
        {px === null ? "" : `${px}px`}
      </span>
      <div
        ref={ref}
        className={`spacing-row__bar${alias ? " spacing-row__bar--alias" : ""}`}
        style={{ width: `var(${customProperty})` }}
      />
    </>
  );
}

function Spacing() {
  return (
    <div className="foundations">
      <p className="foundations__intro">
        One spacing scale, named for winter. Padding and gap aliases point at
        the same steps, so components never write pixel values.
      </p>
      <section className="foundations__section" aria-labelledby="scale">
        <h2 id="scale">Spacing scale</h2>
        {steps.map((step) => (
          <div
            key={step}
            className="spacing-row"
            data-testid={`spacing-${step}`}
          >
            <code>--meltdown-spacing-{step}</code>
            <TokenBar customProperty={`--meltdown-spacing-${step}`} />
          </div>
        ))}
      </section>
      <section className="foundations__section" aria-labelledby="aliases">
        <h2 id="aliases">Padding and gap aliases</h2>
        {Object.entries(spacingAliases).map(([alias, step]) => (
          <div
            key={alias}
            className="spacing-row"
            data-testid={`alias-${alias}`}
          >
            <code>{alias}</code>
            <TokenBar customProperty={alias} alias />
            <p className="foundations__note">
              Alias of <code>{step}</code> ({spacingPx[step]}px)
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}

const meta: Meta = {
  title: "Foundations/Spacing",
  component: Spacing,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj;

export const Scale: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const step of steps) {
      const row = within(canvas.getByTestId(`spacing-${step}`));
      await expect(row.getByTestId("resolved-px")).toHaveTextContent(
        `${spacingPx[step]}px`,
      );
    }
    for (const [alias, step] of Object.entries(spacingAliases)) {
      const row = within(canvas.getByTestId(`alias-${alias}`));
      await expect(row.getByTestId("resolved-px")).toHaveTextContent(
        `${spacingPx[step]}px`,
      );
    }
  },
};
