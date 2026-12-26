import { describe, expect, it } from "vitest";
import {
  formatMonthYear,
  maskMonthYear,
  maskMonthYearLive,
  parseMonthYear,
} from "./monthYear";

describe("maskMonthYear inserts the slash as you type (Req 7.2)", () => {
  it.each([
    ["", ""],
    ["0", "0"],
    ["1", "1"],
    ["03", "03/"],
    ["032", "03/2"],
    ["0320", "03/20"],
    ["032027", "03/2027"],
  ])("masks %j as %j", (raw, expected) => {
    expect(maskMonthYear(raw)).toBe(expected);
  });

  it.each([
    ["2", "02/"],
    ["3", "03/"],
    ["9", "09/"],
  ])("turns a first digit 2 to 9 into 0N/ (%j)", (raw, expected) => {
    expect(maskMonthYear(raw)).toBe(expected);
  });

  it("keeps at most six digits, ignores letters, and never doubles the slash (Req 7.2)", () => {
    expect(maskMonthYear("0320279")).toBe("03/2027");
    expect(maskMonthYear("a0b3c")).toBe("03/");
    expect(maskMonthYear("03//2027")).toBe("03/2027");
    expect(maskMonthYear("03/")).toBe("03/");
    expect(maskMonthYear("/")).toBe("");
  });

  it("normalizes pasted values to MM/YYYY (Req 7.2)", () => {
    expect(maskMonthYear("3/2027")).toBe("03/2027");
    expect(maskMonthYear("03/2027")).toBe("03/2027");
    expect(maskMonthYear("032027")).toBe("03/2027");
    expect(maskMonthYear("1/")).toBe("01/");
  });
});

describe("maskMonthYearLive maps the caret (Req 7.2)", () => {
  it("puts the caret at the end when it was at the end of the raw text", () => {
    expect(maskMonthYearLive("03", 2)).toEqual({ text: "03/", caret: 3 });
    expect(maskMonthYearLive("3", 1)).toEqual({ text: "03/", caret: 3 });
  });

  it("keeps the caret after the digit being edited mid-field", () => {
    expect(maskMonthYearLive("032027", 1)).toEqual({
      text: "03/2027",
      caret: 1,
    });
    expect(maskMonthYearLive("03/12027", 5)).toEqual({
      text: "03/1202",
      caret: 5,
    });
  });
});

describe("formatMonthYear (Req 7.1)", () => {
  it("zero-pads the month", () => {
    expect(formatMonthYear({ month: 3, year: 2027 })).toBe("03/2027");
    expect(formatMonthYear({ month: 12, year: 1900 })).toBe("12/1900");
  });
});

describe("parseMonthYear (Req 7.2, 7.5, 7.6)", () => {
  it("accepts mm/yyyy, m/yyyy, and mmyyyy", () => {
    expect(parseMonthYear("03/2026")).toEqual({ month: 3, year: 2026 });
    expect(parseMonthYear("3/2026")).toEqual({ month: 3, year: 2026 });
    expect(parseMonthYear("032026")).toEqual({ month: 3, year: 2026 });
    expect(parseMonthYear(" 12/1900 ")).toEqual({ month: 12, year: 1900 });
    expect(parseMonthYear("1/2200")).toEqual({ month: 1, year: 2200 });
  });

  it("rejects incomplete, out-of-range, and malformed text (Req 7.5)", () => {
    for (const bad of [
      "",
      "0",
      "03/",
      "03/202",
      "13/2026",
      "00/2026",
      "0/2026",
      "3/26",
      "03/1899",
      "03/2201",
      "3-2026",
      "ab/cdef",
      "3/20266",
      "003/2026",
    ]) {
      expect(parseMonthYear(bad), bad).toBeNull();
    }
  });
});
