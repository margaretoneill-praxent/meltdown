import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import {
  breakpointBehavior,
  breakpoints,
  breakpointsPx,
  type Breakpoint,
} from "@meltdown/tokens/values";
import "./foundations.css";

const names = Object.keys(breakpoints) as Breakpoint[];
const widest = Math.max(...Object.values(breakpointsPx));

function Breakpoints() {
  return (
    <div className="foundations">
      <p className="foundations__intro">
        The layout is mobile-first CSS with no JavaScript breakpoint detection.
        It is a single column from 360px up and widens at the md breakpoint.
      </p>
      <section className="foundations__section" aria-labelledby="tokens">
        <h2 id="tokens">Breakpoint tokens</h2>
        <table className="foundations__table">
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Custom property</th>
              <th scope="col">Min width</th>
              <th scope="col">What changes</th>
            </tr>
          </thead>
          <tbody>
            {names.map((name) => (
              <tr key={name} data-testid={`breakpoint-${name}`}>
                <th scope="row">{name}</th>
                <td>
                  <code>--meltdown-breakpoint-{name}</code>
                </td>
                <td className="meltdown-figures">{breakpoints[name]}</td>
                <td>{breakpointBehavior[name]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="foundations__section" aria-labelledby="ruler">
        <h2 id="ruler">Widths to scale</h2>
        <div className="bp-ruler">
          {names.map((name) => (
            <div
              key={name}
              className="bp-ruler__bar"
              style={{ width: `${(breakpointsPx[name] / widest) * 100}%` }}
            >
              {name} {breakpoints[name]}
            </div>
          ))}
        </div>
      </section>
      <section className="foundations__section" aria-labelledby="layouts">
        <h2 id="layouts">Layout below and above md</h2>
        <div className="bp-diagrams">
          <div>
            <h3>Below {breakpoints.md}</h3>
            <div className="bp-diagram" data-testid="layout-stacked">
              <div className="bp-diagram__block">Shared Inputs Panel</div>
              <div className="bp-diagram__block">Tools and results</div>
            </div>
          </div>
          <div>
            <h3>{breakpoints.md} and up</h3>
            <div
              className="bp-diagram bp-diagram--split"
              data-testid="layout-split"
            >
              <div className="bp-diagram__block">Shared Inputs Panel</div>
              <div className="bp-diagram__block">Tools and results</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const meta: Meta = {
  title: "Foundations/Breakpoints",
  component: Breakpoints,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj;

export const Responsive: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of names) {
      const row = within(canvas.getByTestId(`breakpoint-${name}`));
      await expect(row.getByText(breakpoints[name])).toBeInTheDocument();
      await expect(row.getByText(breakpointBehavior[name])).toBeInTheDocument();
    }
    await expect(canvas.getByTestId("layout-split")).toBeInTheDocument();
  },
};
