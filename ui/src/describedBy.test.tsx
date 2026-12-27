import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MoneyInput } from "./MoneyInput";
import { MonthYearPicker } from "./MonthYearPicker";
import { joinDescribedBy } from "./describedBy";

describe("joinDescribedBy (Req 3.7, 2.9)", () => {
  it("joins ids in order, drops empties and duplicates, and returns undefined when nothing is left", () => {
    expect(joinDescribedBy("a", "b")).toBe("a b");
    expect(joinDescribedBy("  a  b ", undefined, "a", "", "c")).toBe("a b c");
    expect(joinDescribedBy(undefined, "")).toBeUndefined();
    expect(joinDescribedBy("   ")).toBeUndefined();
  });
});

describe("MoneyInput describedBy (Req 3.7, 2.9)", () => {
  const noop = () => {};

  it("uses the caller id alone when there are no errors (Req 3.7)", () => {
    render(<MoneyInput label="Balance" onChange={noop} describedBy="help-1" />);
    expect(screen.getByLabelText("Balance")).toHaveAttribute(
      "aria-describedby",
      "help-1",
    );
  });

  it("lists the caller id then the error list id when errors show (Req 3.7)", () => {
    render(
      <MoneyInput
        label="Balance"
        onChange={noop}
        describedBy="help-1"
        errors={["Too small"]}
      />,
    );
    const input = screen.getByLabelText("Balance");
    const list = screen.getByRole("list");
    expect(input.getAttribute("aria-describedby")).toBe(`help-1 ${list.id}`);
  });

  it("uses only the error list id when errors show and no describedBy is given (Req 3.7)", () => {
    render(<MoneyInput label="Balance" onChange={noop} errors={["Too odd"]} />);
    const input = screen.getByLabelText("Balance");
    expect(input.getAttribute("aria-describedby")).toBe(
      screen.getByRole("list").id,
    );
  });

  it("omits aria-describedby with no describedBy and no errors (Req 3.7)", () => {
    render(<MoneyInput label="Balance" onChange={noop} />);
    expect(screen.getByLabelText("Balance")).not.toHaveAttribute(
      "aria-describedby",
    );
  });

  it("exposes the help text as the accessible description (Req 2.9)", () => {
    render(
      <>
        <p id="help-1">Only used for PMI.</p>
        <MoneyInput label="Balance" onChange={noop} describedBy="help-1" />
      </>,
    );
    expect(screen.getByLabelText("Balance")).toHaveAccessibleDescription(
      "Only used for PMI.",
    );
  });
});

describe("MonthYearPicker describedBy (Req 3.7, 2.9)", () => {
  const noop = () => {};
  const field = () => screen.getByLabelText("Start month");

  it("uses the caller id alone when there are no errors (Req 3.7)", () => {
    render(
      <MonthYearPicker label="Start month" onChange={noop} describedBy="h1" />,
    );
    expect(field()).toHaveAttribute("aria-describedby", "h1");
  });

  it("lists the caller id then the error list id when the entry is invalid (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(
      <MonthYearPicker label="Start month" onChange={noop} describedBy="h1" />,
    );
    await user.type(field(), "13/2026");
    const list = screen.getByRole("list");
    expect(field().getAttribute("aria-describedby")).toBe(`h1 ${list.id}`);
  });

  it("uses only the error list id when invalid and no describedBy is given (Req 3.7)", async () => {
    const user = userEvent.setup();
    render(<MonthYearPicker label="Start month" onChange={noop} />);
    await user.type(field(), "13/2026");
    expect(field().getAttribute("aria-describedby")).toBe(
      screen.getByRole("list").id,
    );
  });

  it("omits aria-describedby with no describedBy and no errors (Req 3.7)", () => {
    render(<MonthYearPicker label="Start month" onChange={noop} />);
    expect(field()).not.toHaveAttribute("aria-describedby");
  });

  it("puts the description on the text field only and keeps the calendar button name (Req 3.7, 2.9)", () => {
    render(
      <>
        <p id="h1">Counted from this month.</p>
        <MonthYearPicker label="Start month" onChange={noop} describedBy="h1" />
      </>,
    );
    expect(field()).toHaveAccessibleDescription("Counted from this month.");
    const button = screen.getByRole("button", {
      name: "Choose month and year",
    });
    expect(button).not.toHaveAttribute("aria-describedby");
  });
});
