import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import {
  contrastPairings,
  contrastRatio,
  fieldColors,
  semanticColors,
} from "@meltdown/tokens/values";
import {
  AA_TEXT_RATIO,
  colorSwatches,
  ratioBadge,
  type ColorSwatch,
  type RatioResult,
} from "./data";
import "./foundations.css";

const swatches = colorSwatches();

function Badge({ badge }: { badge: RatioResult["badge"] }) {
  const tone = badge === "AA pass" ? "pass" : "fail";
  return <span className={`badge badge--${tone}`}>{badge}</span>;
}

function RatioLine({
  label,
  result,
}: {
  label: string;
  result: RatioResult | null;
}) {
  return (
    <li>
      <span>{label}</span>
      {result ? (
        <span>
          <span className="meltdown-figures">{result.ratio.toFixed(2)}:1</span>{" "}
          <Badge badge={result.badge} />
        </span>
      ) : (
        <span>same color</span>
      )}
    </li>
  );
}

function Swatch({ swatch }: { swatch: ColorSwatch }) {
  const textOn =
    swatch.onGlacierWhite && swatch.onGlacierWhite.ratio >= AA_TEXT_RATIO;
  return (
    <li className="foundations__card" data-testid={`swatch-${swatch.key}`}>
      <div
        className="swatch__chip"
        style={{
          background: `var(${swatch.customProperty})`,
          color: textOn
            ? "var(--meltdown-glacier-white)"
            : "var(--meltdown-midnight-slate)",
        }}
      >
        <span>Aa</span>
        <span className="meltdown-figures">{swatch.hex}</span>
      </div>
      <h3>{swatch.name}</h3>
      <code>{swatch.customProperty}</code>
      {swatch.decorative ? (
        <>
          <span className="badge badge--neutral">
            Decorative only, never text
          </span>
          <p className="foundations__note">
            Used for the yeti&apos;s tongue and cheeks inside the SVG.
          </p>
        </>
      ) : (
        <ul className="swatch__ratios" aria-label={`${swatch.name} contrast`}>
          <RatioLine label="On Glacier White" result={swatch.onGlacierWhite} />
          <RatioLine
            label="On Midnight Slate"
            result={swatch.onMidnightSlate}
          />
        </ul>
      )}
    </li>
  );
}

function Colors() {
  const core = swatches.filter((swatch) => swatch.group === "core");
  const semantic = swatches.filter((swatch) => swatch.group === "semantic");
  return (
    <div className="foundations">
      <p className="foundations__intro">
        Five core winter colors plus two semantic colors. Ratios are measured
        from the token values; text needs at least {AA_TEXT_RATIO}:1 (WCAG 2.1
        AA).
      </p>
      <section className="foundations__section" aria-labelledby="core-colors">
        <h2 id="core-colors">Core palette</h2>
        <ul className="foundations__grid">
          {core.map((swatch) => (
            <Swatch key={swatch.key} swatch={swatch} />
          ))}
        </ul>
      </section>
      <section
        className="foundations__section"
        aria-labelledby="semantic-colors"
      >
        <h2 id="semantic-colors">Semantic colors</h2>
        <ul className="foundations__grid">
          {semantic.map((swatch) => (
            <Swatch key={swatch.key} swatch={swatch} />
          ))}
        </ul>
      </section>
      <section className="foundations__section" aria-labelledby="pairings">
        <h2 id="pairings">Approved text pairings</h2>
        <table className="foundations__table">
          <thead>
            <tr>
              <th scope="col">Pairing</th>
              <th scope="col">Ratio</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {contrastPairings.map((pairing) => {
              const ratio = contrastRatio(
                pairing.foreground,
                pairing.background,
              );
              return (
                <tr key={pairing.name}>
                  <td>{pairing.name}</td>
                  <td className="meltdown-figures">{ratio.toFixed(2)}:1</td>
                  <td>
                    <Badge badge={ratioBadge(ratio)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="foundations__section" aria-labelledby="non-text">
        <h2 id="non-text">Form field borders (non-text, 3:1 minimum)</h2>
        <table className="foundations__table">
          <tbody>
            <tr>
              <td>Field border on field background</td>
              <td className="meltdown-figures">
                {contrastRatio(
                  fieldColors.border,
                  fieldColors.background,
                ).toFixed(2)}
                :1
              </td>
            </tr>
            <tr>
              <td>Error border on field background</td>
              <td className="meltdown-figures">
                {contrastRatio(
                  semanticColors.error,
                  fieldColors.background,
                ).toFixed(2)}
                :1
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

const meta: Meta = {
  title: "Foundations/Colors",
  component: Colors,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj;

export const Palette: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const swatch of swatches) {
      await expect(
        canvas.getByTestId(`swatch-${swatch.key}`),
      ).toBeInTheDocument();
    }
    await expect(canvas.getAllByTestId(/^swatch-/)).toHaveLength(7);
    const error = within(canvas.getByTestId("swatch-error"));
    await expect(
      error.getByText("On Glacier White").closest("li"),
    ).toHaveTextContent("AA pass");
    await expect(
      within(canvas.getByTestId("swatch-mascotAccent")).getByText(
        "Decorative only, never text",
      ),
    ).toBeInTheDocument();
  },
};
