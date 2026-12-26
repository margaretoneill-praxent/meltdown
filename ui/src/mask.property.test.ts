import fc from "fast-check";
import { describe, it } from "vitest";
import { maskDecimalInput } from "./mask";

// **Validates: Requirements 5.1, 6.1**
describe("Property 1: mask projection and idempotence (Req 5.1, 6.1)", () => {
  it("output contains only digits and at most one decimal point (Req 5.1, 6.1)", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (raw) => {
        return /^[0-9]*\.?[0-9]*$/.test(maskDecimalInput(raw));
      }),
      { numRuns: 200 },
    );
  });

  it("re-masking the projection changes nothing (Req 5.1, 6.1)", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (raw) => {
        const once = maskDecimalInput(raw);
        return maskDecimalInput(once) === once;
      }),
      { numRuns: 200 },
    );
  });
});
