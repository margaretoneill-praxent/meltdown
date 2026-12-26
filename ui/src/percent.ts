const PERCENT_TEXT = /^(\d*)(?:\.(\d{0,4}))?%?$/;

/**
 * Parses digits with at most one decimal point and up to four decimals
 * (optional trailing `%`) into an integer scaled by ten thousand.
 * Returns null for empty, negative, malformed, or over-precise text.
 * (Req 6.2, 6.4, 6.5)
 */
export function parsePercent(text: string): number | null {
  const match = PERCENT_TEXT.exec(text.trim());
  if (!match) return null;
  const whole = match[1];
  const fraction = match[2] ?? "";
  if (whole === "" && fraction === "") return null;
  const scaled =
    BigInt(whole || "0") * 10000n + BigInt(fraction.padEnd(4, "0"));
  if (scaled > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(scaled);
}

/**
 * Renders a scaled-by-ten-thousand integer as a percent string, trimming
 * trailing zeros from the decimals. (Req 6.2, 6.4)
 */
export function formatPercent(scaled: number): string {
  const fraction = String(scaled % 10000)
    .padStart(4, "0")
    .replace(/0+$/, "");
  const whole = Math.floor(scaled / 10000);
  return `${whole}${fraction ? "." + fraction : ""}%`;
}
