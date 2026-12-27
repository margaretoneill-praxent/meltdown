/**
 * Brand token tests for the design-library rework (task 6.2).
 *
 * Covers the Brand Fonts (Req 3.11), the Error Color and mascot accent
 * (Req 3.1, 3.2), the border, radius, and focus-ring tokens (Req 3.3, 3.4),
 * and the global typography rules the app and Storybook inherit (Req 3.11).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  borderCustomProperties,
  breakpointBehavior,
  breakpointsPx,
  spacingAliases,
  contrastPairings,
  contrastRatio,
  fieldColorCustomProperties,
  fieldColors,
  fontCustomProperties,
  fontFamilies,
  palette,
  semanticColors,
  semanticCustomProperties,
  typeScale,
  typeScaleCustomProperties,
} from "./src/index";

const winterCss = readFileSync(
  new URL("./winter.css", import.meta.url),
  "utf8",
);
const fontsCss = readFileSync(new URL("./fonts.css", import.meta.url), "utf8");
const packageJson = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { exports: Record<string, string> };

function declarations(css: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const match of css.matchAll(/(--meltdown-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    props.set(match[1], match[2].trim());
  }
  return props;
}
const props = declarations(winterCss);

/** Declarations of every rule whose selector list contains `selector`. */
function ruleBody(selector: string): string {
  const css = winterCss.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies: string[] = [];
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(",").map((part) => part.trim());
    if (selectors.includes(selector)) bodies.push(match[2]);
  }
  return bodies.join("\n");
}

describe("Brand Fonts (Req 3.11)", () => {
  it("fonts.css imports both self-hosted Fontsource variable packages and no remote URL", () => {
    expect(fontsCss).toContain("@fontsource-variable/fredoka");
    expect(fontsCss).toContain("@fontsource-variable/inter");
    expect(fontsCss).not.toMatch(/https?:\/\//);
    expect(winterCss).not.toMatch(/https?:\/\//);
  });

  it("defines heading and body font tokens with system sans-serif fallbacks (Req 3.11)", () => {
    expect(props.get(fontCustomProperties.heading)).toBe(
      '"Fredoka Variable", system-ui, sans-serif',
    );
    expect(props.get(fontCustomProperties.body)).toBe(
      '"Inter Variable", system-ui, sans-serif',
    );
    expect(fontFamilies.heading).toContain("Fredoka Variable");
    expect(fontFamilies.body).toContain("Inter Variable");
  });

  it("defines size, weight, and line-height tokens for every type-scale step (Req 3.11)", () => {
    const steps = Object.keys(typeScale);
    expect(steps).toEqual([
      "body",
      "label",
      "small",
      "h1",
      "h2",
      "h3",
      "figure",
    ]);
    for (const step of steps as (keyof typeof typeScale)[]) {
      const names = typeScaleCustomProperties[step];
      expect(props.get(names.size), names.size).toBe(typeScale[step].size);
      expect(props.get(names.weight), names.weight).toBe(
        typeScale[step].weight,
      );
      expect(props.get(names.lineHeight), names.lineHeight).toBe(
        typeScale[step].lineHeight,
      );
    }
  });

  it("the figure size is a fluid clamp() whose maximum is the approved 2rem, with no media query (Req 3.16)", () => {
    const size = props.get(typeScaleCustomProperties.figure.size) ?? "";
    const match = size.match(/^clamp\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/);
    expect(match, size).not.toBeNull();
    const [, min, preferred, max] = match!.map((part) => part?.trim());
    expect(max).toBe("2rem");
    expect(preferred).toMatch(/vw/);
    expect(parseFloat(min)).toBeLessThan(parseFloat(max));
    expect(typeScale.figure.size).toBe(size);
    // Reaches the approved size at the small breakpoint (480px) and above.
    const preferredPx = (px: number) => {
      const [, base, slope] = preferred.match(
        /^([\d.]+)rem\s*\+\s*([\d.]+)vw$/,
      )!;
      return parseFloat(base) * 16 + (parseFloat(slope) * px) / 100;
    };
    expect(preferredPx(breakpointsPx.sm)).toBeGreaterThanOrEqual(32);
    expect(preferredPx(360)).toBeLessThan(32);
  });

  it("applies the body font to body and the heading font to h1-h3 and .meltdown-heading (Req 3.11)", () => {
    expect(ruleBody("body")).toContain("var(--meltdown-font-body)");
    for (const selector of ["h1", "h2", "h3", ".meltdown-heading"]) {
      expect(ruleBody(selector), selector).toContain(
        "font-family: var(--meltdown-font-heading)",
      );
    }
  });

  it("provides a .meltdown-figures utility with tabular numerals (Req 3.11)", () => {
    expect(ruleBody(".meltdown-figures")).toContain(
      "font-variant-numeric: tabular-nums",
    );
  });

  it("makes form controls inherit the font (Req 3.11)", () => {
    for (const selector of ["input", "button", "select"]) {
      expect(ruleBody(selector), selector).toContain("font: inherit");
    }
  });

  it("exports fonts.css from the tokens package (Req 3.11)", () => {
    expect(packageJson.exports["./fonts.css"]).toBe("./fonts.css");
  });
});

describe("Error Color and mascot accent (Req 3.1, 3.2)", () => {
  const page = palette.glacierWhite;
  const white = semanticColors.white;

  it("defines the semantic colors as custom properties matching the typed constants (Req 3.1)", () => {
    for (const [name, hex] of Object.entries(semanticColors)) {
      const customProperty =
        semanticCustomProperties[name as keyof typeof semanticCustomProperties];
      expect(props.get(customProperty), customProperty).toBe(hex.toLowerCase());
    }
  });

  it("keeps exactly the five core colors (Req 3.1)", () => {
    expect(Object.keys(palette)).toEqual([
      "glacierWhite",
      "frostBlue",
      "iceBlue",
      "midnightSlate",
      "arcticTeal",
    ]);
  });

  it("Error Color text reaches 4.5:1 on Glacier White and on white (Req 3.2)", () => {
    expect(contrastRatio(semanticColors.error, page)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrastRatio(semanticColors.error, white)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it("error border reaches 3:1 against the field background (Req 3.2, non-text contrast)", () => {
    expect(
      contrastRatio(semanticColors.error, fieldColors.background),
    ).toBeGreaterThanOrEqual(3);
  });

  it("field border color reaches 3:1 against the field background (Req 3.2, non-text contrast)", () => {
    expect(
      contrastRatio(fieldColors.border, fieldColors.background),
    ).toBeGreaterThanOrEqual(3);
  });

  it("documents the Error Color pairings in the shared contrast list (Req 3.2)", () => {
    const names = contrastPairings.map((pairing) => pairing.name);
    expect(names.some((name) => /Error Color.*Glacier White/.test(name))).toBe(
      true,
    );
    expect(names.some((name) => /Error Color.*white surface/i.test(name))).toBe(
      true,
    );
  });

  it("records the mascot accent as decorative, never a text color (Req 3.1)", () => {
    expect(winterCss).toMatch(/mascot-accent[^;]*;\s*\/\*[^*]*decorative/i);
    for (const pairing of contrastPairings) {
      expect(pairing.foreground).not.toBe(semanticColors.mascotAccent);
    }
  });

  it("exposes field background and field border tokens (Req 3.3)", () => {
    for (const customProperty of Object.values(fieldColorCustomProperties)) {
      expect(props.has(customProperty), customProperty).toBe(true);
    }
  });
});

describe("border, radius, and focus-ring tokens (Req 3.3, 3.4)", () => {
  it("defines every border, radius, and focus token matching the typed constants", () => {
    for (const [name, { customProperty, value }] of Object.entries(
      borderCustomProperties,
    )) {
      expect(props.get(customProperty), name).toBe(value);
    }
    expect(Object.keys(borderCustomProperties).sort()).toEqual(
      [
        "borderWidth",
        "borderWidthStrong",
        "focusRingOffset",
        "focusRingWidth",
        "radiusIgloo",
        "radiusPebble",
        "radiusSnowball",
      ].sort(),
    );
  });

  it("sets border width 1px, strong width 2px, focus ring 2px with a 2px offset (Req 3.3)", () => {
    expect(props.get("--meltdown-border-width")).toBe("1px");
    expect(props.get("--meltdown-border-width-strong")).toBe("2px");
    expect(props.get("--meltdown-focus-ring-width")).toBe("2px");
    expect(props.get("--meltdown-focus-ring-offset")).toBe("2px");
  });

  it("draws the shared focus ring as one solid outline built from tokens (Req 3.12)", () => {
    const body = ruleBody(".meltdown-focusable:focus-visible");
    expect(body).toContain("var(--meltdown-focus-ring-width) solid");
    expect(body).toContain("var(--meltdown-focus-ring-offset)");
  });
});

describe("spacing aliases and breakpoint documentation (Req 3.3, 4.7)", () => {
  it("maps every padding and gap alias to the spacing step winter.css resolves it to", () => {
    expect(Object.keys(spacingAliases).length).toBeGreaterThanOrEqual(13);
    for (const [alias, step] of Object.entries(spacingAliases)) {
      expect(props.get(alias), alias).toBe(`var(--meltdown-spacing-${step})`);
    }
  });

  it("describes what changes at each breakpoint token (Req 3.8, 3.9, 4.7)", () => {
    expect(Object.keys(breakpointBehavior).sort()).toEqual(
      Object.keys(breakpointsPx).sort(),
    );
    expect(breakpointBehavior.md).toMatch(/two columns/i);
  });
});
