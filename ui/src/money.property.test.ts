import fc from "fast-check";
import { describe, it } from "vitest";
import { formatMoney, parseMoney } from "./money";

/**
 * Property 2: Money format round trip
 * **Validates: Requirements 5.2, 5.5, 8.1**
 */
describe("Property 2: money format round trip (Req 5.2, 5.5, 8.1)", () => {
  const pennies = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER });

  it("parseMoney(formatMoney(n)) === n for every non-negative safe integer (Req 5.5, 8.1)", () => {
    fc.assert(
      fc.property(pennies, (n) => parseMoney(formatMoney(n)) === n),
      { numRuns: 200 },
    );
  });

  it("formatMoney(n) has the $#,###.## shape (Req 5.2)", () => {
    fc.assert(
      fc.property(pennies, (n) =>
        /^\$\d{1,3}(,\d{3})*\.\d{2}$/.test(formatMoney(n)),
      ),
      { numRuns: 200 },
    );
  });
});
