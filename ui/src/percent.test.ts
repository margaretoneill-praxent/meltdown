import { describe, expect, it } from "vitest";
import { formatPercent, parsePercent } from "./percent";

describe("parsePercent scales by ten thousand (Req 6.2, 6.4, 6.5)", () => {
  it("parses decimals with and without a percent sign", () => {
    expect(parsePercent("5.125")).toBe(51250);
    expect(parsePercent("5.125%")).toBe(51250);
    expect(parsePercent("6")).toBe(60000);
    expect(parsePercent("0.0001")).toBe(1);
    expect(parsePercent("30")).toBe(300000);
    expect(parsePercent(".5")).toBe(5000);
    expect(parsePercent("6.")).toBe(60000);
  });

  it("accepts zero (Req 6.5)", () => {
    expect(parsePercent("0")).toBe(0);
    expect(parsePercent("0.0000")).toBe(0);
    expect(parsePercent("0%")).toBe(0);
  });

  it("returns null for empty, negative, or malformed text", () => {
    for (const s of [
      "",
      " ",
      "%",
      ".",
      "-1",
      "-0.5",
      "abc",
      "1.2.3",
      "1,5",
      "5.12345",
      "%5",
    ]) {
      expect(parsePercent(s), s).toBeNull();
    }
  });
});

describe("formatPercent trims trailing zeros (Req 6.2, 6.4)", () => {
  it("formats scaled integers", () => {
    expect(formatPercent(51250)).toBe("5.125%");
    expect(formatPercent(60000)).toBe("6%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(1)).toBe("0.0001%");
    expect(formatPercent(300000)).toBe("30%");
  });
});
