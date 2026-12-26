/**
 * Formats integer pennies as `$#,###.##` using integer math only.
 * (Req 5.2, 5.5, 8.1)
 */
export function formatMoney(pennies: number): string {
  const cents = pennies % 100;
  const dollars = (pennies - cents) / 100;
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${grouped}.${String(cents).padStart(2, "0")}`;
}

const MONEY_TEXT = /^\$?(\d{1,3}(,\d{3})+|\d*)(\.(\d{0,2}))?$/;

/**
 * Parses the formatted display or plain digits (at most one decimal point,
 * up to two decimals) into integer pennies. Returns null for empty,
 * unparseable, negative, or out-of-safe-range text.
 * (Req 5.2, 5.5, 8.1)
 */
export function parseMoney(text: string): number | null {
  const match = MONEY_TEXT.exec(text.trim());
  if (!match) return null;
  const whole = match[1].replace(/,/g, "");
  const fraction = match[4] ?? "";
  if (whole === "" && fraction === "") return null;
  const pennies =
    BigInt(whole || "0") * 100n + BigInt(fraction.padEnd(2, "0") || "0");
  if (pennies > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(pennies);
}
