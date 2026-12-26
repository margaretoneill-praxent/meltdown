import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("App layout (Req 2.1)", () => {
  it("renders the Shared Inputs Panel before the tool region in DOM order", () => {
    render(<App />);
    const panel = screen.getByRole("region", { name: /your mortgage/i });
    const tools = screen.getByTestId("tool-region");
    expect(
      panel.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("does not nest the panel inside the tool region (Req 2.1)", () => {
    render(<App />);
    const panel = screen.getByRole("region", { name: /your mortgage/i });
    expect(screen.getByTestId("tool-region")).not.toContainElement(panel);
  });
});
