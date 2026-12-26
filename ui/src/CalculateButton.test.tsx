import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CalculateButton } from "./CalculateButton";

describe("CalculateButton is never disabled (Req 9.5)", () => {
  it("is a native button of type button with no disabled attributes", () => {
    render(<CalculateButton onClick={() => {}} />);
    const button = screen.getByRole("button", { name: "Calculate" });
    expect(button.tagName).toBe("BUTTON");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("disabled");
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("invokes onClick on every activation, including repeats", async () => {
    const onClick = vi.fn();
    render(<CalculateButton onClick={onClick} />);
    const user = userEvent.setup();
    const button = screen.getByRole("button");
    await user.click(button);
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("activates from the keyboard", async () => {
    const onClick = vi.fn();
    render(<CalculateButton onClick={onClick} />);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("accepts custom children as the label", () => {
    render(<CalculateButton onClick={() => {}}>Run numbers</CalculateButton>);
    expect(
      screen.getByRole("button", { name: "Run numbers" }),
    ).toBeInTheDocument();
  });
});
