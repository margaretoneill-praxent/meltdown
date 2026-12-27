/**
 * The payoff chart loads lazily so Recharts stays out of the first-load chunk
 * (Req 3.6, 1.1, 1.4; code review finding W3). This lives in its own file
 * because React caches a resolved lazy import per module registry: only the
 * first render in a file can show the fallback.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { buildSchedule } from "@meltdown/engine";
import { ResultDisplay } from "./ResultDisplay";

const input = {
  balancePennies: 120000,
  piPaymentPennies: 40000,
  rateTenThousandths: 120000,
  referenceMonth: 1,
  referenceYear: 2030,
};

function schedule(extraPrincipalPennies: number) {
  const r = buildSchedule({ ...input, extraPrincipalPennies });
  if (!r.ok) throw new Error("fixture must be payable");
  return r;
}

describe("ResultDisplay lazy chart (Req 3.6, 1.1, 1.4)", () => {
  it("renders the reserved-height fallback first, then the chart once the import resolves (Req 3.6, 1.4)", async () => {
    const baseline = schedule(0);
    render(
      <ResultDisplay
        result={schedule(10000)}
        baselineSchedule={baseline.schedule}
        tool="extra"
        amountPennies={10000}
        pmiPennies={0}
        pmiCutoffKnown={true}
        showEmptyState={false}
      />,
    );
    const slot = screen.getByTestId("results-visuals-slot");
    // Before the chunk arrives: figures and yeti are already there, the
    // chart is not, and the fallback is silent for screen readers.
    expect(screen.getByTestId("interest-saved")).toBeVisible();
    expect(within(slot).getByRole("img", { name: /yeti/i })).toBeVisible();
    const fallback = within(slot).getByTestId("chart-fallback");
    expect(fallback).toHaveClass("meltdown-chart-fallback");
    expect(fallback).toHaveAttribute("aria-hidden", "true");
    expect(fallback).toHaveTextContent("");
    expect(within(slot).queryByRole("table")).toBeNull();

    // After the lazy import resolves: the chart and its table replace it.
    const table = await within(slot).findByRole("table", {
      name: /baseline schedule versus accelerated/i,
    });
    expect(
      within(table).getByRole("columnheader", { name: "Baseline balance" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("rowheader", { name: "2030" }),
    ).toBeVisible();
    expect(screen.queryByTestId("chart-fallback")).toBeNull();
  });

  it("styles the fallback with a token-based min-height, no outline, and no text (Req 3.6, 3.14, 1.4)", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/ResultDisplay.css"),
      "utf8",
    );
    const blocks = [
      ...css.matchAll(/\.meltdown-chart-fallback\s*\{([^}]*)\}/g),
    ];
    expect(blocks.length).toBeGreaterThan(0);
    const body = blocks.map((b) => b[1]).join("\n");
    expect(body).toMatch(
      /min-height:\s*clamp\(\s*calc\(\s*var\(--meltdown-spacing-/,
    );
    expect(body).not.toMatch(/dashed|dotted/);
    expect(body).not.toMatch(/\d+px/);
    expect(body).not.toMatch(/content:/);
  });
});
