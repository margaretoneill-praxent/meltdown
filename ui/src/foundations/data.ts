/**
 * Pure data helpers for the Foundations stories (Requirements 3.1, 3.2, 4.7).
 * Everything is read from the tokens package so the pages stay in sync with
 * winter.css; nothing here is hard-coded.
 */
import {
  contrastRatio,
  palette,
  paletteCustomProperties,
  semanticColors,
  semanticCustomProperties,
} from "@meltdown/tokens/values";

/** WCAG 2.1 AA minimum contrast for normal-size text. */
export const AA_TEXT_RATIO = 4.5;

export type RatioBadge = "AA pass" | "AA fail";

export interface RatioResult {
  ratio: number;
  badge: RatioBadge;
}

export interface ColorSwatch {
  key: string;
  name: string;
  customProperty: string;
  hex: string;
  group: "core" | "semantic";
  decorative: boolean;
  onGlacierWhite: RatioResult | null;
  onMidnightSlate: RatioResult | null;
}

/** "glacierWhite" becomes "Glacier White". */
export function humanize(key: string): string {
  const spaced = key.replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function ratioBadge(ratio: number): RatioBadge {
  return ratio >= AA_TEXT_RATIO ? "AA pass" : "AA fail";
}

function measure(hex: string, against: string): RatioResult | null {
  if (hex.toLowerCase() === against.toLowerCase()) return null;
  const ratio = contrastRatio(hex, against);
  return { ratio, badge: ratioBadge(ratio) };
}

/** Core palette, then the Error Color and the decorative mascot accent. */
export function colorSwatches(): ColorSwatch[] {
  const make = (
    key: string,
    customProperty: string,
    hex: string,
    group: ColorSwatch["group"],
    decorative = false,
  ): ColorSwatch => ({
    key,
    name: humanize(key),
    customProperty,
    hex,
    group,
    decorative,
    onGlacierWhite: measure(hex, palette.glacierWhite),
    onMidnightSlate: measure(hex, palette.midnightSlate),
  });
  const core = (Object.keys(palette) as (keyof typeof palette)[]).map((key) =>
    make(key, paletteCustomProperties[key], palette[key], "core"),
  );
  return [
    ...core,
    make(
      "error",
      semanticCustomProperties.error,
      semanticColors.error,
      "semantic",
    ),
    make(
      "mascotAccent",
      semanticCustomProperties.mascotAccent,
      semanticColors.mascotAccent,
      "semantic",
      true,
    ),
  ];
}
