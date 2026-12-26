import {
  formatDuration,
  formatFewerPayments,
  formatMonthYear,
  monthName,
} from "./formatResults";

describe("monthName (Req 9.3)", () => {
  it("names all twelve months", () => {
    expect(monthName(1)).toBe("January");
    expect(monthName(3)).toBe("March");
    expect(monthName(12)).toBe("December");
  });
  it("throws on an out-of-range month", () => {
    expect(() => monthName(0)).toThrow();
    expect(() => monthName(13)).toThrow();
  });
});

describe("formatMonthYear (Req 9.3, 10.3, 11.1)", () => {
  it("joins the month name and year", () => {
    expect(formatMonthYear(3, 2041)).toBe("March 2041");
  });
});

describe("formatDuration pluralization (Req 9.3)", () => {
  it.each([
    [1, "1 month"],
    [5, "5 months"],
    [12, "1 year"],
    [13, "1 year, 1 month"],
    [24, "2 years"],
    [34, "2 years, 10 months"],
  ])("%i months -> %s", (months, text) => {
    expect(formatDuration(months)).toBe(text);
  });
});

describe("formatFewerPayments (Req 9.3, 10.3)", () => {
  it("reports no change for zero", () => {
    expect(formatFewerPayments(0)).toBe("No change");
  });
  it("uses the singular for one payment", () => {
    expect(formatFewerPayments(1)).toBe("1 fewer payment (1 month)");
  });
  it("shows months and years for many payments", () => {
    expect(formatFewerPayments(34)).toBe(
      "34 fewer payments (2 years, 10 months)",
    );
    expect(formatFewerPayments(12)).toBe("12 fewer payments (1 year)");
    expect(formatFewerPayments(5)).toBe("5 fewer payments (5 months)");
  });
});
