import fc from "fast-check";
import { describe, it } from "vitest";
import {
  countSignificantBefore,
  formatMoneyLive,
  maskDecimalKept,
} from "./liveFormat";
import { parseMoney } from "./money";

/** Typed strings: digits, decimal points, letters, signs, commas, dollar signs. */
const typedText = fc.stringMatching(/^[0-9.,$a-z-]{0,14}$/);

/** Digit/point-only expected pennies computed independently of the formatter. */
function expectedPennies(raw: string): number | null {
  const kept = maskDecimalKept(raw, 2)
    .map((k) => k.ch)
    .join("");
  if (kept === "" || kept === ".") return null;
  const [whole = "", fraction = ""] = kept.split(".");
  return Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
}

/**
 * Property 14: Live money formatting
 * **Validates: Requirements 5.1, 5.5**
 */
describe("Property 14: live money formatting (Req 5.1, 5.5)", () => {
  const input = typedText.chain((raw) =>
    fc.tuple(fc.constant(raw), fc.integer({ min: 0, max: raw.length })),
  );

  it("output starts with $, groups commas, has at most 2 decimals (Req 5.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const { text } = formatMoneyLive(raw, caret);
        return text === "" || /^\$(\d{1,3}(,\d{3})*|)(\.\d{0,2})?$/.test(text);
      }),
      { numRuns: 200 },
    );
  });

  it("parses back to the same pennies as the masked digits (Req 5.5)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const { text } = formatMoneyLive(raw, caret);
        return parseMoney(text) === expectedPennies(raw);
      }),
      { numRuns: 200 },
    );
  });

  it("is unchanged when formatted again (Req 5.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const first = formatMoneyLive(raw, caret);
        const second = formatMoneyLive(first.text, first.caret);
        return second.text === first.text && second.caret === first.caret;
      }),
      { numRuns: 200 },
    );
  });

  it("keeps the count of digits and decimal points left of the caret (Req 5.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const kept = maskDecimalKept(raw, 2);
        const expected = kept.filter((k) => k.index < caret).length;
        const result = formatMoneyLive(raw, caret);
        return countSignificantBefore(result.text, result.caret) === expected;
      }),
      { numRuns: 200 },
    );
  });
});
