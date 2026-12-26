import { describe, expect, it } from "vitest";
import { maskDecimalInput } from "./mask";

describe("maskDecimalInput examples (Req 5.1, 6.1)", () => {
  it("keeps digits and a single decimal point", () => {
    expect(maskDecimalInput("123.45")).toBe("123.45");
    expect(maskDecimalInput("")).toBe("");
    expect(maskDecimalInput(".5")).toBe(".5");
  });

  it("drops minus, commas, dollar and percent signs, and letters", () => {
    expect(maskDecimalInput("-$1,234.50")).toBe("1234.50");
    expect(maskDecimalInput("5.125%")).toBe("5.125");
    expect(maskDecimalInput("abc12x")).toBe("12");
  });

  it("removes a second decimal point but keeps the digits after it", () => {
    expect(maskDecimalInput("1.2.3")).toBe("1.23");
    expect(maskDecimalInput("..5")).toBe(".5");
  });
});
