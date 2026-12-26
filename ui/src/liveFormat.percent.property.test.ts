import fc from "fast-check";
import { describe, it } from "vitest";
import {
  countSignificantBefore,
  formatPercentLive,
  maskDecimalKept,
} from "./liveFormat";
import { parsePercent } from "./percent";

/** Typed strings: digits, decimal points, letters, signs, percent signs. */
const typedText = fc.stringMatching(/^[0-9.%a-z-]{0,14}$/);

/** Scaled value computed independently of the formatter. */
function expectedScaled(raw: string): number | null {
  const kept = maskDecimalKept(raw, 4)
    .map((k) => k.ch)
    .join("");
  if (kept === "" || kept === ".") return null;
  const [whole = "", fraction = ""] = kept.split(".");
  return Number(whole || "0") * 10000 + Number(fraction.padEnd(4, "0"));
}

/**
 * Property 15: Live percent formatting
 * **Validates: Requirements 6.1, 6.4**
 */
describe("Property 15: live percent formatting (Req 6.1, 6.4)", () => {
  const input = typedText.chain((raw) =>
    fc.tuple(fc.constant(raw), fc.integer({ min: 0, max: raw.length })),
  );

  it("output is empty or ends in % with at most 4 decimals (Req 6.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const { text } = formatPercentLive(raw, caret);
        return text === "" || /^\d*(\.\d{0,4})?%$/.test(text);
      }),
      { numRuns: 200 },
    );
  });

  it("parses back to the same scaled value as the masked digits (Req 6.4)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const { text } = formatPercentLive(raw, caret);
        return parsePercent(text) === expectedScaled(raw);
      }),
      { numRuns: 200 },
    );
  });

  it("is unchanged when formatted again (Req 6.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const first = formatPercentLive(raw, caret);
        const second = formatPercentLive(first.text, first.caret);
        return second.text === first.text && second.caret === first.caret;
      }),
      { numRuns: 200 },
    );
  });

  it("never puts the caret after the % (Req 6.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const { text, caret: restored } = formatPercentLive(raw, caret);
        return text === "" ? restored === 0 : restored <= text.length - 1;
      }),
      { numRuns: 200 },
    );
  });

  it("keeps the count of digits and decimal points left of the caret (Req 6.1)", () => {
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const kept = maskDecimalKept(raw, 4);
        const expected = kept.filter((k) => k.index < caret).length;
        const result = formatPercentLive(raw, caret);
        return countSignificantBefore(result.text, result.caret) === expected;
      }),
      { numRuns: 200 },
    );
  });
});
