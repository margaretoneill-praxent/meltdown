import { describe, expect, it } from "vitest";
import {
  countSignificantBefore,
  formatMoneyLive,
  formatPercentLive,
  restoreCaret,
} from "./liveFormat";

/** Formats text typed at the end, as a user typing key by key would. */
function typeAtEnd(raw: string) {
  return formatMoneyLive(raw, raw.length);
}

describe("formatMoneyLive formats on every keystroke (Req 5.1)", () => {
  it.each([
    ["1", "$1"],
    ["12", "$12"],
    ["123", "$123"],
    ["1234", "$1,234"],
    ["12345", "$12,345"],
    ["123456", "$123,456"],
    ["1234567", "$1,234,567"],
  ])("typing %s shows %s", (raw, text) => {
    expect(typeAtEnd(raw)).toEqual({ text, caret: text.length });
  });

  it("shows a trailing decimal point while typing", () => {
    expect(typeAtEnd("1234.")).toEqual({ text: "$1,234.", caret: 7 });
  });

  it("shows partial decimals", () => {
    expect(typeAtEnd("1234.5").text).toBe("$1,234.5");
    expect(typeAtEnd("1234.56").text).toBe("$1,234.56");
  });

  it("returns empty text for empty input", () => {
    expect(formatMoneyLive("", 0)).toEqual({ text: "", caret: 0 });
  });

  it("shows a lone decimal point after the dollar sign", () => {
    expect(typeAtEnd(".").text).toBe("$.");
  });

  it("drops leading zeros that are followed by another integer digit", () => {
    expect(typeAtEnd("0").text).toBe("$0");
    expect(typeAtEnd("007").text).toBe("$7");
    expect(typeAtEnd("0.5").text).toBe("$0.5");
  });
});

describe("formatMoneyLive ignores invalid characters (Req 5.1)", () => {
  it("ignores letters", () => {
    expect(typeAtEnd("12ab3").text).toBe("$123");
  });

  it("ignores a minus sign", () => {
    expect(typeAtEnd("-12").text).toBe("$12");
  });

  it("ignores a second decimal point", () => {
    expect(typeAtEnd("1.2.").text).toBe("$1.2");
  });

  it("ignores a third decimal digit", () => {
    expect(typeAtEnd("1.234").text).toBe("$1.23");
  });
});

describe("formatMoneyLive handles pasted text (Req 5.1, 5.2)", () => {
  it("formats a pasted formatted amount", () => {
    expect(typeAtEnd("$1,234.56").text).toBe("$1,234.56");
  });

  it("formats a pasted plain amount", () => {
    expect(typeAtEnd("1234.56").text).toBe("$1,234.56");
  });
});

describe("formatMoneyLive caret preservation (Req 5.1)", () => {
  it("keeps the caret at the end when typing at the end", () => {
    const result = typeAtEnd("$1,2345");
    expect(result.text).toBe("$12,345");
    expect(result.caret).toBe(7);
  });

  it("keeps the caret right after a digit inserted mid-string", () => {
    // "$1,234" with a 9 typed after the 1 -> "$19,234"
    const result = formatMoneyLive("$19,234", 3);
    expect(result.text).toBe("$19,234");
    expect(result.caret).toBe(3);
  });

  it("keeps the caret after the inserted digit when a comma is added", () => {
    // "$123,456" with a 9 typed after the 3 -> "$1,239,456"
    const result = formatMoneyLive("$1239,456", 5);
    expect(result.text).toBe("$1,239,456");
    expect(result.caret).toBe(6);
  });

  it("keeps the caret after the deleted position when a comma is removed", () => {
    // "$1,234" with the 1 deleted -> raw "$,234" caret 1 -> "$234"
    const result = formatMoneyLive("$,234", 1);
    expect(result.text).toBe("$234");
    expect(result.caret).toBe(1);
  });

  it("places the caret after the inserted digit in the cents", () => {
    const result = formatMoneyLive("$1.295", 4);
    expect(result.text).toBe("$1.29");
    expect(result.caret).toBe(4);
  });

  it("counts significant characters left of the caret (digits and decimal point)", () => {
    expect(countSignificantBefore("$1,234.5", 6)).toBe(4);
    expect(countSignificantBefore("$1,234.5", 7)).toBe(5);
  });
});

describe("restoreCaret is generic over the formatted text (Req 5.1)", () => {
  it("places the caret after the nth significant character", () => {
    expect(restoreCaret("$1,234", 1)).toBe(2);
    expect(restoreCaret("$1,234", 2)).toBe(4);
    expect(restoreCaret("$1,234", 4)).toBe(6);
  });

  it("places the caret after the prefix when no significant characters precede it", () => {
    expect(restoreCaret("$1,234", 0)).toBe(1);
  });

  it("stays before a trailing percent sign", () => {
    expect(restoreCaret("6.5%", 3)).toBe(3);
  });
});

/** Formats percent text typed at the end, as a user typing key by key would. */
function typePercent(raw: string) {
  return formatPercentLive(raw, raw.length);
}

describe("formatPercentLive formats on every keystroke (Req 6.1, 6.4)", () => {
  it.each([
    ["6", "6%"],
    ["6.", "6.%"],
    ["6.1", "6.1%"],
    ["6.12", "6.12%"],
    ["6.125", "6.125%"],
    ["6.1250", "6.1250%"],
    ["0", "0%"],
    [".", ".%"],
  ])("typing %s shows %s", (raw, text) => {
    const result = typePercent(raw);
    expect(result.text).toBe(text);
    expect(result.caret).toBe(text.length - 1);
  });

  it("returns empty text and no lone percent sign for empty input", () => {
    expect(formatPercentLive("", 0)).toEqual({ text: "", caret: 0 });
    expect(formatPercentLive("%", 1)).toEqual({ text: "", caret: 0 });
  });

  it("drops leading zeros followed by another integer digit", () => {
    expect(typePercent("007").text).toBe("7%");
    expect(typePercent("0.5").text).toBe("0.5%");
  });
});

describe("formatPercentLive ignores invalid characters (Req 6.1)", () => {
  it("ignores a fifth decimal digit", () => {
    expect(typePercent("6.12345").text).toBe("6.1234%");
  });

  it("ignores letters and a minus sign", () => {
    expect(typePercent("-6a.1b").text).toBe("6.1%");
  });

  it("ignores a second decimal point", () => {
    expect(typePercent("6.1.2").text).toBe("6.12%");
  });

  it("ignores typed percent signs", () => {
    expect(typePercent("6%%").text).toBe("6%");
    expect(typePercent("6%5").text).toBe("65%");
  });
});

describe("formatPercentLive handles pasted text (Req 6.1, 6.4)", () => {
  it("formats a pasted value with a percent sign", () => {
    expect(typePercent("6.125%").text).toBe("6.125%");
  });

  it("formats a pasted value without a percent sign", () => {
    expect(typePercent("6.125").text).toBe("6.125%");
  });
});

describe("formatPercentLive caret preservation (Req 6.1)", () => {
  it("keeps the caret just before the percent sign when typing at the end", () => {
    expect(formatPercentLive("6.1%2", 5)).toEqual({ text: "6.12%", caret: 4 });
  });

  it("moves a caret that landed after the percent sign to just before it", () => {
    expect(formatPercentLive("6.5%", 4)).toEqual({ text: "6.5%", caret: 3 });
  });

  it("keeps the caret right after a digit inserted mid-string", () => {
    expect(formatPercentLive("69.5%", 2)).toEqual({ text: "69.5%", caret: 2 });
  });

  it("keeps the caret after the inserted digit when the last decimal is dropped", () => {
    expect(formatPercentLive("6.12345%", 4)).toEqual({
      text: "6.1234%",
      caret: 4,
    });
  });

  it("places the caret at the start when it was before every digit", () => {
    expect(formatPercentLive("6.5%", 0)).toEqual({ text: "6.5%", caret: 0 });
  });
});
