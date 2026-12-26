import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorList } from "./ErrorList";

describe("ErrorList (Req 9.4)", () => {
  it("renders nothing when there are no messages", () => {
    const { container } = render(<ErrorList messages={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders each message as a list item", () => {
    render(
      <ErrorList
        messages={["Please correct the required inputs", "Rate too high"]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual([
      "Please correct the required inputs",
      "Rate too high",
    ]);
  });

  it("applies the id so an input can reference it via aria-describedby", () => {
    render(<ErrorList id="balance-errors" messages={["Invalid"]} />);
    expect(screen.getByRole("list")).toHaveAttribute("id", "balance-errors");
  });

  it("appears directly below the input it follows (Req 5.3 placement)", () => {
    render(
      <div data-testid="wrap">
        <input aria-label="field" />
        <ErrorList messages={["Invalid"]} />
      </div>,
    );
    const input = screen.getByLabelText("field");
    expect(input.nextElementSibling).toBe(screen.getByRole("list"));
  });
});
