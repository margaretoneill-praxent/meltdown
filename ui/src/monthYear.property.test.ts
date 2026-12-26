import fc from "fast-check";
import { describe, it } from "vitest";
import {
  formatMonthYear,
  maskMonthYear,
  maskMonthYearLive,
  parseMonthYear,
} from "./monthYear";

/** Typed strings: digits, slashes, letters, spaces, and punctuation. */
const typedText = fc.stringMatching(/^[0-9/a-z .-]{0,14}$/);

/**
 * Property 16: Month/year mask round trip
 * **Validates: Requirements 7.1, 7.2, 7.6**
 */
describe("Property 16: month/year mask round trip (Req 7.1, 7.2, 7.6)", () => {
  it("formatting gives zero-padded MM/YYYY and parsing returns the same month and year (Req 7.1, 7.6)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1900, max: 2200 }),
        (month, year) => {
          const text = formatMonthYear({ month, year });
          const padded = `${String(month).padStart(2, "0")}/${year}`;
          return (
            /^\d{2}\/\d{4}$/.test(text) &&
            text === padded &&
            JSON.stringify(parseMonthYear(text)) ===
              JSON.stringify({ month, year })
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  it("the mask output is digits with at most one slash at position three (Req 7.2)", () => {
    fc.assert(
      fc.property(typedText, (raw) =>
        /^(\d{0,2}|\d{2}\/\d{0,4})$/.test(maskMonthYear(raw)),
      ),
      { numRuns: 100 },
    );
  });

  it("masking again changes nothing (Req 7.2)", () => {
    fc.assert(
      fc.property(typedText, (raw) => {
        const once = maskMonthYear(raw);
        return maskMonthYear(once) === once;
      }),
      { numRuns: 100 },
    );
  });

  it("a masked complete entry parses back to the digits typed (Req 7.2, 7.6)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1900, max: 2200 }),
        (month, year) => {
          const digits = `${String(month).padStart(2, "0")}${year}`;
          const parsed = parseMonthYear(maskMonthYear(digits));
          return parsed?.month === month && parsed.year === year;
        },
      ),
      { numRuns: 100 },
    );
  });

  it("the live mask agrees with the plain mask and keeps the caret in bounds (Req 7.2)", () => {
    const input = typedText.chain((raw) =>
      fc.tuple(fc.constant(raw), fc.integer({ min: 0, max: raw.length })),
    );
    fc.assert(
      fc.property(input, ([raw, caret]) => {
        const live = maskMonthYearLive(raw, caret);
        return (
          live.text === maskMonthYear(raw) &&
          live.caret >= 0 &&
          live.caret <= live.text.length
        );
      }),
      { numRuns: 100 },
    );
  });
});
