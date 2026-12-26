import { describe, expect, it } from "vitest";
import { formatMoney, parseMoney } from "./money";

describe("formatMoney (Req 5.2, 5.5)", () => {
  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [100, "$1.00"],
    [99999, "$999.99"],
    [100000, "$1,000.00"],
    [123456789, "$1,234,567.89"],
  ])("formats %i pennies as %s", (pennies, expected) => {
    expect(formatMoney(pennies)).toBe(expected);
  });

  it("formats Number.MAX_SAFE_INTEGER without floating point loss", () => {
    expect(formatMoney(Number.MAX_SAFE_INTEGER)).toBe("$90,071,992,547,409.91");
  });
});

describe("parseMoney (Req 5.2, 5.5, 8.1)", () => {
  it.each([
    ["$1,234.56", 123456],
    ["1234.56", 123456],
    ["1234", 123400],
    ["1234.5", 123450],
    ["1234.", 123400],
    [".5", 50],
    ["0", 0],
    ["$0.00", 0],
  ])("parses %s as %i pennies", (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });

  it.each([
    [""],
    ["   "],
    ["$"],
    ["."],
    ["abc"],
    ["-5.00"],
    ["1.2.3"],
    ["1.234"],
    ["$1,23.00"],
    ["1e5"],
  ])("returns null for %j", (text) => {
    expect(parseMoney(text)).toBeNull();
  });

  it("returns null when the value exceeds the safe integer range", () => {
    expect(parseMoney("99999999999999999999")).toBeNull();
  });
});
