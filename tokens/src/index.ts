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
export type HexColor = (typeof palette)[PaletteColor];

/** Custom-property names carrying each palette color in winter.css. */
export const paletteCustomProperties = {
  glacierWhite: "--meltdown-glacier-white",
  frostBlue: "--meltdown-frost-blue",
  iceBlue: "--meltdown-ice-blue",
  midnightSlate: "--meltdown-midnight-slate",
  arcticTeal: "--meltdown-arctic-teal",
} as const;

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
];
