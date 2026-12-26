/**
 * As-you-type formatting with caret preservation. The caret is tracked by
 * counting significant characters (digits and the decimal point) to its left,
 * so it survives any change in prefix, comma, or suffix characters.
 * (Req 5.1, 5.2, 6.1)
 */

export interface LiveFormatResult {
  text: string;
  caret: number;
}

/** A character that survived masking, with its index in the raw text. */
export interface KeptChar {
  ch: string;
  index: number;
}

/**
 * Keeps digits and at most one decimal point, drops digits beyond
 * `maxDecimals` after the point, and drops leading zeros of the integer part
 * that are followed by another integer digit. Remembers each survivor's
 * original index so the caret can be mapped.
 */
export function maskDecimalKept(raw: string, maxDecimals: number): KeptChar[] {
  const kept: KeptChar[] = [];
  let seenPoint = false;
  let decimals = 0;
  let index = 0;
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      if (!seenPoint) kept.push({ ch, index });
      else if (decimals < maxDecimals) {
        decimals += 1;
        kept.push({ ch, index });
      }
    } else if (ch === "." && !seenPoint) {
      seenPoint = true;
      kept.push({ ch, index });
    }
    index += ch.length;
  }
  // Strip leading zeros of the integer part, keeping the last integer digit.
  let integerLength = kept.findIndex((k) => k.ch === ".");
  if (integerLength === -1) integerLength = kept.length;
  let strip = 0;
  while (strip < integerLength - 1 && kept[strip].ch === "0") strip += 1;
  return kept.slice(strip);
}

function isSignificant(ch: string): boolean {
  return (ch >= "0" && ch <= "9") || ch === ".";
}

/** Number of digits and decimal points to the left of `caret` in `text`. */
export function countSignificantBefore(text: string, caret: number): number {
  let count = 0;
  for (let i = 0; i < caret && i < text.length; i += 1) {
    if (isSignificant(text[i])) count += 1;
  }
  return count;
}

/** Index just after the `count`th significant character of `text`. */
export function restoreCaret(text: string, count: number): number {
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (isSignificant(text[i])) {
      if (seen === count) return i;
      seen += 1;
      if (seen === count) return i + 1;
    }
  }
  return text.length;
}

/** Inserts comma thousands separators into a string of integer digits. */
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formats raw typed or pasted money text as `$#,###.##` while typing,
 * showing a trailing decimal point and partial decimals, and maps the caret.
 * (Req 5.1, 5.2)
 */
export function formatMoneyLive(
  raw: string,
  caret: number = raw.length,
): LiveFormatResult {
  const kept = maskDecimalKept(raw, 2);
  if (kept.length === 0) return { text: "", caret: 0 };
  const count = kept.filter((k) => k.index < caret).length;
  const chars = kept.map((k) => k.ch).join("");
  const pointAt = chars.indexOf(".");
  const integer = pointAt === -1 ? chars : chars.slice(0, pointAt);
  const rest = pointAt === -1 ? "" : chars.slice(pointAt);
  const text = `$${groupThousands(integer)}${rest}`;
  return { text, caret: restoreCaret(text, count) };
}

/**
 * Formats raw typed or pasted percent text as `#.####%` while typing: digits
 * and one decimal point, at most four decimals, with the `%` always shown.
 * Typed `%` characters are ignored. The caret is mapped by significant
 * character count and never placed after the `%`. (Req 6.1, 6.4)
 */
export function formatPercentLive(
  raw: string,
  caret: number = raw.length,
): LiveFormatResult {
  const kept = maskDecimalKept(raw, 4);
  if (kept.length === 0) return { text: "", caret: 0 };
  const count = kept.filter((k) => k.index < caret).length;
  const chars = kept.map((k) => k.ch).join("");
  return {
    text: `${chars}%`,
    caret: Math.min(restoreCaret(chars, count), chars.length),
  };
}
