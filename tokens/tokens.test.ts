/**
 * Design-token unit tests (Requirements 3.1-3.4, 3.8, 3.9).
 *
 * These tests are the mechanical backing for the winter design system: the
 * palette contrast pairings must meet WCAG 2.1 AA, winter.css must define the
 * custom properties the app and component library consume, and the CSS file
 * must stay in sync with the typed constants in src/index.ts so the ESLint
 * token-literal gate can treat those two files as the only sanctioned homes
 * for raw literals.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  breakpoints,
  breakpointsPx,
  contrastPairings,
  paddingCustomProperties,
  palette,
  paletteCustomProperties,
  spacing,
  spacingPx,
} from "./src/index";

const winterCss = readFileSync(
  new URL("./winter.css", import.meta.url),
  "utf8",
);

/** Parse winter.css into a map of custom property name -> raw value. */
function customProperties(css: string): Map<string, string> {
  const props = new Map<string, string>();
  const pattern = /(--meltdown-[a-z0-9-]+)\s*:\s*([^;]+);/g;
  let match = pattern.exec(css);
  while (match !== null) {
    props.set(match[1], match[2].trim());
    match = pattern.exec(css);
  }
  return props;
}

const props = customProperties(winterCss);

/** WCAG 2.1 relative luminance for a #rrggbb color. */
function relativeLuminance(hex: string): number {
  const digits = hex.replace("#", "");
  const channels = [0, 2, 4].map(
    (offset) => Number.parseInt(digits.slice(offset, offset + 2), 16) / 255,
  );
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG 2.1 contrast ratio between two #rrggbb colors. */
function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("winter palette core colors (Req 3.1, 3.3)", () => {
  it("defines five core palette colors in winter.css matching the typed constants", () => {
    expect(Object.keys(palette)).toHaveLength(5);
    for (const [color, hex] of Object.entries(palette)) {
      const customProperty =
        paletteCustomProperties[color as keyof typeof paletteCustomProperties];
      expect(props.get(customProperty)).toBe(hex.toLowerCase());
    }
  });
});

describe("WCAG 2.1 AA contrast pairings (Req 3.2)", () => {
  it.each(
    contrastPairings.map((pairing) => [
      pairing.name,
      pairing.foreground,
      pairing.background,
    ]),
  )("%s reaches at least 4.5:1", (_name, foreground, background) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("spacing and padding token scales (Req 3.3, 3.4)", () => {
  it("defines every spacing step as a winter-named custom property matching the typed constants", () => {
    for (const [step, value] of Object.entries(spacing)) {
      const expected = value.toLowerCase();
      const actual = props.get(`--meltdown-spacing-${step}`);
      expect(actual, `--meltdown-spacing-${step}`).toBe(expected);
      expect(spacingPx[step as keyof typeof spacingPx]).toBe(
        Number.parseInt(expected, 10),
      );
    }
  });

  it("defines every padding alias as a custom property resolving to a declared token", () => {
    for (const customProperty of paddingCustomProperties) {
      const value = props.get(customProperty);
      expect(value, customProperty).toBeDefined();
      const reference = /^var\((--meltdown-[a-z0-9-]+)\)$/.exec(value ?? "");
      expect(
        reference,
        `${customProperty} must reference a declared token`,
      ).not.toBeNull();
      expect(props.has(reference![1])).toBe(true);
    }
  });

  it("references only declared custom properties inside winter.css", () => {
    const references = [
      ...winterCss.matchAll(/var\((--meltdown-[a-z0-9-]+)\)/g),
    ].map((match) => match[1]);
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) {
      expect(props.has(reference), reference).toBe(true);
    }
  });
});

describe("responsive breakpoint tokens (Req 3.8, 3.9)", () => {
  it("defines sm/md/lg breakpoint custom properties matching the typed constants", () => {
    for (const [name, value] of Object.entries(breakpoints)) {
      expect(props.get(`--meltdown-breakpoint-${name}`)).toBe(value);
      expect(breakpointsPx[name as keyof typeof breakpointsPx]).toBe(
        Number.parseInt(value, 10),
      );
    }
  });

  it("keeps the mobile-first media-query width equal to the md breakpoint token", () => {
    const queries = [
      ...winterCss.matchAll(/@media\s*\(\s*min-width\s*:\s*(\d+)px\s*\)/g),
    ];
    expect(queries.length).toBeGreaterThan(0);
    for (const query of queries) {
      expect(Number.parseInt(query[1], 10)).toBe(breakpointsPx.md);
    }
  });

  it("places the panel/tools side-by-side layout only inside the md min-width query (Req 3.8, 3.9)", () => {
    const base = winterCss.replace(
      /@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g,
      "",
    );
    expect(base).not.toMatch(/\.meltdown-layout--panel-tools\s*\{/);
    const md = new RegExp(
      `@media\\s*\\(\\s*min-width\\s*:\\s*${breakpointsPx.md}px\\s*\\)\\s*\\{[^@]*?\\.meltdown-layout--panel-tools\\s*\\{[^}]*grid-template-columns`,
      "s",
    );
    expect(winterCss).toMatch(md);
  });
  it("authors a single-column base layout with a multi-column md expansion", () => {
    expect(winterCss).toMatch(
      /\.meltdown-layout\s*\{[^}]*grid-template-columns\s*:\s*1fr/s,
    );
    expect(winterCss).toMatch(
      /\.meltdown-layout--split\s*\{[^}]*grid-template-columns/s,
    );
  });
});
