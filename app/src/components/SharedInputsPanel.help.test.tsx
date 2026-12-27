import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../App";

describe("help text is linked to the fields it describes (Req 3.7, 2.9)", () => {
  it("the Start Month field's description includes its help text (Req 2.9)", () => {
    render(<App />);
    expect(
      screen.getByLabelText("Start month for the new payment"),
    ).toHaveAccessibleDescription(/Payoff dates are counted from this month/);
  });

  it("the Original home value field's description includes the PMI help text (Req 3.7)", () => {
    render(<App />);
    expect(
      screen.getByLabelText(/Original home value/),
    ).toHaveAccessibleDescription(/only used for PMI/);
  });

  it("the Loan term field keeps the PMI help text (Req 3.7)", () => {
    render(<App />);
    expect(
      screen.getByLabelText(/Loan term in months/),
    ).toHaveAccessibleDescription(/only used for PMI/);
  });
});
