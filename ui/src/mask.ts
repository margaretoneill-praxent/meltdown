/**
 * Projects raw typed text onto digits plus at most one decimal point.
 * Every other character is dropped. A second or later decimal point is
 * removed, while the digits that follow it are kept.
 * (Req 5.1, 6.1)
 */
export function maskDecimalInput(raw: string): string {
  let seenPoint = false;
  let out = "";
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      out += ch;
    } else if (ch === "." && !seenPoint) {
      seenPoint = true;
      out += ch;
    }
  }
  return out;
}
