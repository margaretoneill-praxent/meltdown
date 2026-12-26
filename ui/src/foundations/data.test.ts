/**
 * Foundations data helpers (Req 3.1, 3.2, 4.7): the Storybook pages derive
 * every swatch, ratio, and badge from the tokens package.
 */
import { semanticColors } from "@meltdown/tokens/values";
import { describe, expect, it } from "vitest";
import { AA_TEXT_RATIO, colorSwatches, humanize, ratioBadge } from "./data";

describe("humanize (Req 4.7)", () => {
  it("turns token keys into display names", () => {
    expect(humanize("glacierWhite")).toBe("Glacier White");
    expect(humanize("mascotAccent")).toBe("Mascot Accent");
    expect(humanize("error")).toBe("Error");
  });
});

describe("ratioBadge (Req 3.2)", () => {
  it("passes at 4.5:1 and fails below it", () => {
    expect(AA_TEXT_RATIO).toBe(4.5);
    expect(ratioBadge(4.5)).toBe("AA pass");
    expect(ratioBadge(4.49)).toBe("AA fail");
  });
});

describe("colorSwatches (Req 3.1, 3.2, 4.7)", () => {
  const swatches = colorSwatches();

  it("lists the five core colors, the Error Color, and the decorative accent", () => {
    const keys = swatches.map((swatch) => swatch.key);
    expect(keys).toEqual([
      "glacierWhite",
      "frostBlue",
      "iceBlue",
      "midnightSlate",
      "arcticTeal",
      "error",
      "mascotAccent",
    ]);
  });

  it("carries name, custom property, hex, and both measured ratios", () => {
    const error = swatches.find((swatch) => swatch.key === "error");
    expect(error?.name).toBe("Error");
    expect(error?.customProperty).toBe("--meltdown-color-error");
    expect(error?.hex).toBe(semanticColors.error);
    expect(error?.onGlacierWhite?.ratio).toBeGreaterThanOrEqual(4.5);
    expect(error?.onGlacierWhite?.badge).toBe("AA pass");
  });

  it("marks only the mascot accent as decorative", () => {
    expect(
      swatches.filter((swatch) => swatch.decorative).map((s) => s.key),
    ).toEqual(["mascotAccent"]);
  });

  it("omits a ratio against the swatch's own color", () => {
    const glacier = swatches.find((swatch) => swatch.key === "glacierWhite");
    expect(glacier?.onGlacierWhite).toBeNull();
    expect(glacier?.onMidnightSlate?.ratio).toBeGreaterThan(10);
  });
});
