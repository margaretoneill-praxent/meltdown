import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatPercent, parsePercent } from "./percent";

// **Validates: Requirements 6.2, 6.4, 6.5**
describe("Property 3: percent scale round trip (Req 6.2, 6.4, 6.5)", () => {
  it("parse(format(n)) === n for 0..30% scaled integers", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 300000 }), (n) => {
        expect(parsePercent(formatPercent(n))).toBe(n);
      }),
      { numRuns: 200 },
    );
  });

  it("decimal strings with up to four decimals scale by ten thousand (Req 6.4, 6.5)", () => {
    const decimal = fc
      .record({
        whole: fc.integer({ min: 0, max: 30 }),
        fraction: fc.stringMatching(/^[0-9]{0,4}$/),
        suffix: fc.constantFrom("", "%"),
      })
      .map(({ whole, fraction, suffix }) => ({
        text: `${whole}${fraction ? "." + fraction : ""}${suffix}`,
        expected: whole * 10000 + Number(fraction.padEnd(4, "0")),
      }));
    fc.assert(
      fc.property(decimal, ({ text, expected }) => {
        expect(parsePercent(text)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
