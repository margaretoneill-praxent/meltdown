import { render, screen } from "@testing-library/react";
import { DisclaimerFooter } from "./DisclaimerFooter";

describe("DisclaimerFooter (Req 15.1)", () => {
  it("is a contentinfo landmark stating results are estimates (Req 15.1)", () => {
    render(<DisclaimerFooter />);
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent(/estimates only/i);
    expect(footer).toHaveTextContent(
      /verify all numbers with your lender or servicer/i,
    );
  });
});
