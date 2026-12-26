import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import {
  fontCustomProperties,
  fontFamilies,
  typeScale,
  typeScaleCustomProperties,
  type TypeStep,
} from "@meltdown/tokens/values";
import "./foundations.css";

const steps = Object.keys(typeScale) as TypeStep[];
const headingSteps = new Set<TypeStep>(["h1", "h2", "h3", "figure"]);
const sampleText: Record<TypeStep, string> = {
  body: "Pay a little extra each month and watch the balance melt.",
  label: "Total monthly payment (principal, interest, escrow, PMI)",
  small: "Estimates only. Verify with your lender or servicer.",
  h1: "Meltdown",
  h2: "Extra principal",
  h3: "Your results",
  figure: "$12,345.67",
};

function ErrorIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <rect x="7" y="3.5" width="2" height="5.5" fill="var(--meltdown-white)" />
      <rect x="7" y="10.5" width="2" height="2" fill="var(--meltdown-white)" />
    </svg>
  );
}

function FontCards() {
  return (
    <ul className="foundations__grid">
      <li className="foundations__card" data-testid="font-heading">
        <h3>Fredoka</h3>
        <code>{fontCustomProperties.heading}</code>
        <p className="foundations__note">Title and headings</p>
        <p className="font-card__alphabet font-card__alphabet--heading">
          Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm
        </p>
        <code>{fontFamilies.heading}</code>
      </li>
      <li className="foundations__card" data-testid="font-body">
        <h3 className="meltdown-heading">Inter</h3>
        <code>{fontCustomProperties.body}</code>
        <p className="foundations__note">
          Body text, labels, inputs, errors, and all figures
        </p>
        <p className="font-card__alphabet font-card__alphabet--body meltdown-figures">
          Aa Bb Cc 0 1 2 3 4 5 6 7 8 9 $,.%
        </p>
        <code>{fontFamilies.body}</code>
      </li>
    </ul>
  );
}

function TypeScaleTable() {
  return (
    <table className="foundations__table">
      <thead>
        <tr>
          <th scope="col">Step</th>
          <th scope="col">Sample</th>
          <th scope="col">Size / weight / line height</th>
        </tr>
      </thead>
      <tbody>
        {steps.map((step) => {
          const names = typeScaleCustomProperties[step];
          const heading = headingSteps.has(step);
          return (
            <tr key={step} data-testid={`scale-${step}`}>
              <th scope="row">{step}</th>
              <td>
                <p
                  className={`type-sample meltdown-figures${heading ? " meltdown-heading" : ""}`}
                  style={{
                    fontSize: `var(${names.size})`,
                    fontWeight: `var(${names.weight})`,
                    lineHeight: `var(${names.lineHeight})`,
                  }}
                >
                  {sampleText[step]}
                </p>
              </td>
              <td>
                <code>
                  {typeScale[step].size} / {typeScale[step].weight} /{" "}
                  {typeScale[step].lineHeight}
                </code>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Specimen() {
  return (
    <div className="specimen" data-testid="specimen">
      <h1>Meltdown</h1>
      <h2>Your mortgage</h2>
      <div className="specimen__field">
        <label className="specimen__label" htmlFor="specimen-payment">
          Total monthly payment (principal, interest, escrow, PMI)
        </label>
        <input
          id="specimen-payment"
          className="specimen__input meltdown-figures"
          defaultValue="$2,450.00"
          inputMode="decimal"
        />
      </div>
      <div className="specimen__field">
        <label className="specimen__label" htmlFor="specimen-rate">
          Annual interest rate
        </label>
        <input
          id="specimen-rate"
          className="specimen__input meltdown-figures"
          defaultValue="35%"
          aria-invalid="true"
          aria-describedby="specimen-rate-error"
        />
        <p id="specimen-rate-error" className="specimen__error">
          <ErrorIcon />
          Enter a rate between 0% and 30%.
        </p>
      </div>
      <dl className="specimen__results meltdown-figures">
        <div className="specimen__result">
          <dt>Interest saved</dt>
          <dd>$12,345.67</dd>
        </div>
        <div className="specimen__result">
          <dt>Payments eliminated</dt>
          <dd>34 fewer payments</dd>
        </div>
      </dl>
    </div>
  );
}

function Typography() {
  return (
    <div className="foundations">
      <p className="foundations__intro">
        Fredoka for the title and headings, Inter for everything else. Both
        fonts are served from the app&apos;s own origin.
      </p>
      <section className="foundations__section" aria-labelledby="fonts">
        <h2 id="fonts">Brand Fonts</h2>
        <FontCards />
      </section>
      <section className="foundations__section" aria-labelledby="scale">
        <h2 id="scale">Type scale</h2>
        <TypeScaleTable />
      </section>
      <section
        className="foundations__section"
        aria-labelledby="specimen-heading"
      >
        <h2 id="specimen-heading">Specimen</h2>
        <Specimen />
      </section>
    </div>
  );
}

const meta: Meta = {
  title: "Foundations/Typography",
  component: Typography,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj;

export const Specimens: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("font-heading")).toBeInTheDocument();
    await expect(canvas.getByTestId("font-body")).toBeInTheDocument();
    for (const step of steps) {
      await expect(canvas.getByTestId(`scale-${step}`)).toBeInTheDocument();
    }
    const specimen = within(canvas.getByTestId("specimen"));
    const title = specimen.getByRole("heading", { level: 1, name: "Meltdown" });
    await expect(getComputedStyle(title).fontFamily).toContain("Fredoka");
    await expect(
      specimen.getByLabelText(
        "Total monthly payment (principal, interest, escrow, PMI)",
      ),
    ).toBeInTheDocument();
    await expect(
      specimen.getByText("Enter a rate between 0% and 30%."),
    ).toBeInTheDocument();
    const figure = specimen.getByText("$12,345.67");
    await expect(getComputedStyle(figure).fontVariantNumeric).toContain(
      "tabular-nums",
    );
    await expect(getComputedStyle(figure).fontFamily).toContain("Inter");
    await expect(specimen.getByText("34 fewer payments")).toBeInTheDocument();
  },
};
