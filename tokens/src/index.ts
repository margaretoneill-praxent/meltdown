/**
 * Typed mirrors of the winter.css custom properties (Requirements 3.1-3.3,
 * 3.8, 3.9).
 *
 * winter.css remains the runtime source of truth consumed by the app and the
 * component library; these constants exist so tests and tooling can assert the
 * palette meets WCAG 2.1 AA and that the CSS file stays in sync with the
 * documented token values. tokens/tokens.test.ts fails if the two drift
 * apart, which is what lets the ESLint token-literal gate treat this file and
 * winter.css as the only sanctioned homes for raw literals.
 */

/** Core palette hex values as authored in winter.css (Requirement 3.1). */
export const palette = {
  glacierWhite: "#F0F4F8",
  frostBlue: "#A8C5DA",
  iceBlue: "#2F6E9B",
  midnightSlate: "#1C2B3A",
  arcticTeal: "#0F766E",
} as const;

export type PaletteColor = keyof typeof palette;
export type HexColor = (typeof palette)[PaletteColor] | "#B42318" | "#FFFFFF";

/** Custom-property names carrying each palette color in winter.css. */
export const paletteCustomProperties = {
  glacierWhite: "--meltdown-glacier-white",
  frostBlue: "--meltdown-frost-blue",
  iceBlue: "--meltdown-ice-blue",
  midnightSlate: "--meltdown-midnight-slate",
  arcticTeal: "--meltdown-arctic-teal",
} as const;

/**
 * Semantic colors beyond the five core colors (Requirement 3.1).
 *
 * - error: the Error Color for error text, icons, and error input borders.
 * - mascotAccent: pink for the yeti's tongue and cheeks. DECORATIVE ONLY: it
 *   appears inside the mascot SVG and is never a text color (1.9:1 on white).
 * - white: pure white, the field background.
 */
export const semanticColors = {
  error: "#B42318",
  mascotAccent: "#F4A6B8",
  white: "#FFFFFF",
} as const;

export const semanticCustomProperties = {
  error: "--meltdown-color-error",
  mascotAccent: "--meltdown-mascot-accent",
  white: "--meltdown-white",
} as const;

/** Form-field surface colors (Requirement 3.3). */
export const fieldColors = {
  background: semanticColors.white,
  border: palette.iceBlue,
} as const;

export const fieldColorCustomProperties = {
  background: "--meltdown-color-field",
  border: "--meltdown-color-field-border",
} as const;

/** Brand Font stacks (Requirement 3.11). */
export const fontFamilies = {
  heading: '"Fredoka Variable", system-ui, sans-serif',
  body: '"Inter Variable", system-ui, sans-serif',
} as const;

export const fontCustomProperties = {
  heading: "--meltdown-font-heading",
  body: "--meltdown-font-body",
} as const;

/** Type scale: size, weight, and line height per step (Requirement 3.11). */
export const typeScale = {
  body: { size: "1rem", weight: "400", lineHeight: "1.5" },
  label: { size: "0.9375rem", weight: "600", lineHeight: "1.4" },
  small: { size: "0.8125rem", weight: "400", lineHeight: "1.4" },
  h1: { size: "2.25rem", weight: "600", lineHeight: "1.15" },
  h2: { size: "1.75rem", weight: "600", lineHeight: "1.2" },
  h3: { size: "1.375rem", weight: "600", lineHeight: "1.25" },
  figure: {
    size: "clamp(1.5rem, 1rem + 3.4vw, 2rem)",
    weight: "600",
    lineHeight: "1.1",
  },
} as const;

export type TypeStep = keyof typeof typeScale;

export const typeScaleCustomProperties = Object.fromEntries(
  Object.keys(typeScale).map((step) => [
    step,
    {
      size: `--meltdown-font-size-${step}`,
      weight: `--meltdown-font-weight-${step}`,
      lineHeight: `--meltdown-line-height-${step}`,
    },
  ]),
) as Record<TypeStep, { size: string; weight: string; lineHeight: string }>;

/** Border, radius, and focus-ring tokens (Requirements 3.3, 3.4). */
export const borderCustomProperties = {
  borderWidth: { customProperty: "--meltdown-border-width", value: "1px" },
  borderWidthStrong: {
    customProperty: "--meltdown-border-width-strong",
    value: "2px",
  },
  radiusPebble: { customProperty: "--meltdown-radius-pebble", value: "4px" },
  radiusIgloo: { customProperty: "--meltdown-radius-igloo", value: "8px" },
  radiusSnowball: {
    customProperty: "--meltdown-radius-snowball",
    value: "9999px",
  },
  focusRingWidth: {
    customProperty: "--meltdown-focus-ring-width",
    value: "2px",
  },
  focusRingOffset: {
    customProperty: "--meltdown-focus-ring-offset",
    value: "2px",
  },
} as const;

/** WCAG 2.1 relative luminance for a #rrggbb color. */
export function relativeLuminance(hex: string): number {
  const digits = hex.replace("#", "");
  const linear = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(digits.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG 2.1 contrast ratio between two #rrggbb colors. */
export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** Spacing scale names, CSS values, and pixel magnitudes (Requirement 3.3). */
export const spacing = {
  flake: "4px",
  icicle: "8px",
  snowdrift: "12px",
  snowbank: "16px",
  glacier: "24px",
  icefield: "32px",
  floe: "48px",
  tundra: "64px",
} as const;

export type SpacingStep = keyof typeof spacing;

export const spacingPx = {
  flake: 4,
  icicle: 8,
  snowdrift: 12,
  snowbank: 16,
  glacier: 24,
  icefield: 32,
  floe: 48,
  tundra: 64,
} as const;

/** Responsive breakpoint tokens (Requirements 3.8, 3.9). */
export const breakpoints = {
  sm: "480px",
  md: "768px",
  lg: "1024px",
} as const;

export type Breakpoint = keyof typeof breakpoints;

export const breakpointsPx = {
  sm: 480,
  md: 768,
  lg: 1024,
} as const;

/** Padding scale aliases carried in winter.css (Requirement 3.3). */
export const paddingCustomProperties = [
  "--meltdown-padding-flake",
  "--meltdown-padding-icicle",
  "--meltdown-padding-snowdrift",
  "--meltdown-padding-snowbank",
  "--meltdown-padding-glacier",
  "--meltdown-padding-icefield",
  "--meltdown-padding-floe",
  "--meltdown-padding-tundra",
  "--meltdown-padding-panel",
  "--meltdown-padding-control",
] as const;

/** Padding and gap aliases and the spacing step each resolves to. */
export const spacingAliases = {
  "--meltdown-padding-flake": "flake",
  "--meltdown-padding-icicle": "icicle",
  "--meltdown-padding-snowdrift": "snowdrift",
  "--meltdown-padding-snowbank": "snowbank",
  "--meltdown-padding-glacier": "glacier",
  "--meltdown-padding-icefield": "icefield",
  "--meltdown-padding-floe": "floe",
  "--meltdown-padding-tundra": "tundra",
  "--meltdown-padding-panel": "snowbank",
  "--meltdown-padding-control": "flake",
  "--meltdown-snow-gap": "snowdrift",
  "--meltdown-gap-field": "snowbank",
  "--meltdown-gap-section": "glacier",
} as const satisfies Record<string, SpacingStep>;

/** What the layout does at each breakpoint token (Requirements 3.8, 3.9). */
export const breakpointBehavior = {
  sm: "No layout change yet. Reserved for phone-landscape refinements.",
  md: "Inputs and tools split into two columns, with the Shared Inputs Panel beside the tools and results.",
  lg: "No layout change yet. Content stays capped at the maximum layout width.",
} as const satisfies Record<Breakpoint, string>;

/**
 * Documented WCAG 2.1 AA text/background pairings (Requirement 3.2).
 *
 * These are the combinations the app and component library may use wherever
 * text or meaningful controls appear; each must reach at least 4.5:1 and the
 * contrast unit test asserts exactly that.
 */
export interface ContrastPairing {
  /** Human-readable description of where the pairing is used. */
  name: string;
  foreground: HexColor;
  background: HexColor;
}

export const contrastPairings: ContrastPairing[] = [
  {
    name: "Midnight Slate body text on Glacier White page background",
    foreground: palette.midnightSlate,
    background: palette.glacierWhite,
  },
  {
    name: "Midnight Slate text on Frost Blue accent surfaces",
    foreground: palette.midnightSlate,
    background: palette.frostBlue,
  },
  {
    name: "Glacier White text on Ice Blue primary interactive controls",
    foreground: palette.glacierWhite,
    background: palette.iceBlue,
  },
  {
    name: "Glacier White text on Midnight Slate inverse surfaces",
    foreground: palette.glacierWhite,
    background: palette.midnightSlate,
  },
  {
    name: "Glacier White text on Arctic Teal payoff highlight",
    foreground: palette.glacierWhite,
    background: palette.arcticTeal,
  },
  {
    name: "Ice Blue link text on Glacier White page background",
    foreground: palette.iceBlue,
    background: palette.glacierWhite,
  },
  {
    name: "Error Color text on Glacier White page background",
    foreground: semanticColors.error,
    background: palette.glacierWhite,
  },
  {
    name: "Error Color text on white surface (form fields)",
    foreground: semanticColors.error,
    background: semanticColors.white,
  },
];
