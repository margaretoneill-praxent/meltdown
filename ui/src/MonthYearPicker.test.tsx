import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthYearPicker } from "./MonthYearPicker";

type MY = { month: number; year: number } | null;

const NOW = new Date(2026, 4, 15); // May 2026

function setup(initial?: MY) {
  const onChange = vi.fn<(v: MY) => void>();
  const view = render(
    <MonthYearPicker
      label="Reference month"
      value={initial}
      onChange={onChange}
      now={NOW}
    />,
  );
  const field = screen.getByLabelText("Reference month") as HTMLInputElement;
  return { onChange, field, ...view };
}

const calendarButton = () =>
  screen.getByRole("button", { name: "Choose month and year" });

describe("MonthYearPicker is one masked field (Req 7.1)", () => {
  it("renders a single labeled text field with the MM/YYYY placeholder and no native month input", () => {
    const { field, container } = setup();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(field.type).toBe("text");
    expect(field).toHaveAttribute("placeholder", "MM/YYYY");
    expect(field).toHaveAttribute("inputmode", "numeric");
    expect(container.querySelector('input[type="month"]')).toBeNull();
    expect(screen.queryByLabelText(/or type/i)).toBeNull();
    expect(screen.getByText("Reference month").tagName).toBe("LABEL");
  });

  it("has a calendar button named 'Choose month and year' (Req 7.1)", () => {
    setup();
    expect(calendarButton()).toHaveAttribute("type", "button");
  });

  it("shows the supplied value as MM/YYYY (Req 7.1)", () => {
    const { field } = setup({ month: 7, year: 2031 });
    expect(field.value).toBe("07/2031");
  });
});

describe("MonthYearPicker typing (Req 7.2, 7.6)", () => {
  it("formats key by key: 0, 03/, 03/2, 03/20, 03/202, 03/2027 (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.click(field);
    const steps: Array<[string, string]> = [
      ["0", "0"],
      ["3", "03/"],
      ["2", "03/2"],
      ["0", "03/20"],
      ["2", "03/202"],
      ["7", "03/2027"],
    ];
    for (const [key, expected] of steps) {
      await user.keyboard(key);
      expect(field.value).toBe(expected);
    }
  });

  it("turns a first digit 2 to 9 into 0N/ (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "3");
    expect(field.value).toBe("03/");
  });

  it("ignores letters, extra digits, and a doubled slash (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "03a/");
    expect(field.value).toBe("03/");
    await user.type(field, "20279/x");
    expect(field.value).toBe("03/2027");
  });

  it("emits null while incomplete and the value once complete (Req 7.2, 7.6)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup();
    await user.type(field, "03/202");
    expect(onChange).toHaveBeenLastCalledWith(null);
    await user.type(field, "7");
    expect(onChange).toHaveBeenLastCalledWith({ month: 3, year: 2027 });
  });

  it.each(["3/2027", "03/2027", "032027"])(
    "pastes %j as 03/2027 (Req 7.2)",
    async (pasted) => {
      const user = userEvent.setup();
      const { field, onChange } = setup();
      await user.click(field);
      await user.paste(pasted);
      expect(field.value).toBe("03/2027");
      expect(onChange).toHaveBeenLastCalledWith({ month: 3, year: 2027 });
    },
  );

  it("backspace over the slash deletes the month digit before it (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "03");
    expect(field.value).toBe("03/");
    await user.keyboard("{Backspace}");
    expect(field.value).toBe("0");
  });

  it("backspace over a mid-field slash deletes the month digit and keeps the caret (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup({ month: 3, year: 2027 });
    field.focus();
    field.setSelectionRange(3, 3);
    await user.keyboard("{Backspace}");
    expect(field.value).toBe("02/027");
    expect(field.selectionStart).toBe(1);
  });

  it("keeps the caret after the typed digit when editing mid-field (Req 7.2)", async () => {
    const user = userEvent.setup();
    const { field } = setup({ month: 3, year: 2027 });
    field.focus();
    field.setSelectionRange(5, 5);
    await user.keyboard("9");
    expect(field.value).toBe("03/2092");
    expect(field.selectionStart).toBe(6);
  });
});

describe("MonthYearPicker error state (Req 7.5)", () => {
  it("flags an incomplete entry on blur through the shared ErrorList (Req 7.5)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "03/20");
    expect(screen.queryByRole("list")).toBeNull();
    await user.tab();
    await user.tab();
    const list = screen.getByRole("list");
    expect(list).toHaveClass("meltdown-error-list");
    expect(list).toHaveTextContent(/month/i);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field.getAttribute("aria-describedby")).toBe(list.id);
  });

  it.each(["00/2026", "13/2026", "03/1899", "03/2201"])(
    "flags %j as invalid and emits null (Req 7.5, 7.6)",
    async (text) => {
      const user = userEvent.setup();
      const { field, onChange } = setup();
      await user.type(field, text);
      await user.tab();
      expect(onChange).toHaveBeenLastCalledWith(null);
      expect(screen.getByRole("list")).toBeInTheDocument();
      expect(field).toHaveAttribute("aria-invalid", "true");
    },
  );

  it("clears the error once the entry becomes valid (Req 7.5)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup();
    await user.type(field, "13/2026");
    await user.clear(field);
    await user.type(field, "12/2026");
    expect(screen.queryByRole("list")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid", "true");
    expect(onChange).toHaveBeenLastCalledWith({ month: 12, year: 2026 });
  });

  it("does not flag an empty field on blur (Req 7.5)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.click(field);
    await user.tab();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("MonthYearPicker popover (Req 7.3, 7.4)", () => {
  it("toggles a non-modal dialog from the calendar button (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calendarButton()).toHaveAttribute("aria-expanded", "false");
    await user.click(calendarButton());
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "false");
    expect(dialog).toHaveAccessibleName();
    expect(calendarButton()).toHaveAttribute("aria-expanded", "true");
    await user.click(calendarButton());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows year navigation and twelve month buttons named with month and year (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    expect(screen.getByText("2027")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Previous year" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Next year" }),
    ).toBeInTheDocument();
    const months = screen
      .getAllByRole("button", { name: /\d{4}$/ })
      .filter((b) => b.closest("[role=dialog]"));
    expect(months).toHaveLength(12);
    expect(screen.getByRole("button", { name: "March 2027" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "April 2027" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("opens on the field's value and focuses the selected month (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    expect(screen.getByRole("button", { name: "March 2027" })).toHaveFocus();
  });

  it("opens on the injected current month when the field is empty or invalid (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.click(calendarButton());
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "May 2026" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await user.type(field, "13/2027");
    await user.click(calendarButton());
    expect(screen.getByRole("button", { name: "May 2026" })).toHaveFocus();
  });

  it("moves between years with the previous and next buttons (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.click(screen.getByRole("button", { name: "Next year" }));
    expect(screen.getByRole("button", { name: "March 2028" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Previous year" }));
    await user.click(screen.getByRole("button", { name: "Previous year" }));
    expect(screen.getByRole("button", { name: "March 2026" })).toBeVisible();
  });

  it("picking a month by mouse fills the field, emits, closes, and returns focus (Req 7.3, 7.6)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.click(screen.getByRole("button", { name: "June 2027" }));
    expect(field.value).toBe("06/2027");
    expect(onChange).toHaveBeenLastCalledWith({ month: 6, year: 2027 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field).toHaveFocus();
  });

  it("picks a month in another year after using the next-year button (Req 7.3)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.click(calendarButton());
    await user.click(screen.getByRole("button", { name: "Next year" }));
    await user.click(screen.getByRole("button", { name: "January 2027" }));
    expect(field.value).toBe("01/2027");
  });

  it("arrow keys move one month left and right and four months up and down (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup({ month: 6, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "July 2027" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("button", { name: "May 2027" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("button", { name: "September 2027" }),
    ).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: "May 2027" })).toHaveFocus();
  });

  it("arrow keys wrap into the previous and next year at the edges (Req 7.4)", async () => {
    const user = userEvent.setup();
    setup({ month: 1, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "December 2026" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "January 2027" })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(
      screen.getByRole("button", { name: "September 2026" }),
    ).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(
      screen.getByRole("button", { name: "September 2027" }),
    ).toHaveFocus();
  });

  it("Enter picks the focused month (Req 7.3, 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(field.value).toBe("07/2027");
    expect(onChange).toHaveBeenLastCalledWith({ month: 7, year: 2027 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field).toHaveFocus();
  });

  it("Space picks the focused month (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field } = setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowRight} ");
    expect(field.value).toBe("04/2027");
  });

  it("Escape closes without changing the value and returns focus to the field (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowRight}{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field.value).toBe("03/2027");
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveFocus();
  });

  it("clicking outside closes the popover and returns focus to the field (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setup({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field.value).toBe("03/2027");
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveFocus();
  });

  it("picking a month clears an earlier error (Req 7.3, 7.5)", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "13/2027");
    expect(screen.getByRole("list")).toBeInTheDocument();
    await user.click(calendarButton());
    await user.click(screen.getByRole("button", { name: "May 2026" }));
    expect(screen.queryByRole("list")).toBeNull();
    expect(field.value).toBe("05/2026");
  });
});

describe("MonthYearPicker closes when focus leaves it (Req 7.4)", () => {
  function setupWithNeighbors(initial?: MY) {
    const onChange = vi.fn<(v: MY) => void>();
    render(
      <>
        <button>before</button>
        <MonthYearPicker
          label="Reference month"
          value={initial}
          onChange={onChange}
          now={NOW}
        />
        <button>after</button>
      </>,
    );
    const field = screen.getByLabelText("Reference month") as HTMLInputElement;
    return { onChange, field };
  }

  it("Tab past the last popover control closes it and focus lands on the next page element (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    expect(screen.getByRole("button", { name: "March 2027" })).toHaveFocus();
    await user.tab();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
    expect(field.value).toBe("03/2027");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Shift+Tab from the first popover control stays open on the calendar button and field, then closes on the element before the picker (Req 7.4)", async () => {
    const user = userEvent.setup();
    setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    screen.getByRole("button", { name: "Previous year" }).focus();
    await user.tab({ shift: true });
    expect(calendarButton()).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.tab({ shift: true });
    expect(screen.getByLabelText("Reference month")).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.tab({ shift: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "before" })).toHaveFocus();
  });

  it("Tab within the popover keeps it open (Req 7.4)", async () => {
    const user = userEvent.setup();
    setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    screen.getByRole("button", { name: "Previous year" }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Next year" })).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole("button", { name: "March 2027" })).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Tab from the calendar button into the popover keeps it open (Req 7.4)", async () => {
    const user = userEvent.setup();
    setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    calendarButton().focus();
    await user.tab();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous year" })).toHaveFocus();
  });

  it("programmatic focus elsewhere closes it without pulling focus back (Req 7.4)", async () => {
    const user = userEvent.setup();
    setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    const before = screen.getByRole("button", { name: "before" });
    before.focus();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(before).toHaveFocus();
  });

  it("a month click still picks and closes when focus briefly lands on null (Req 7.3, 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    const june = screen.getByRole("button", { name: "June 2027" });
    // Safari and Chromium can blur with relatedTarget null mid-click.
    fireEvent.blur(screen.getByRole("button", { name: "March 2027" }), {
      relatedTarget: null,
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(june);
    expect(field.value).toBe("06/2027");
    expect(onChange).toHaveBeenLastCalledWith({ month: 6, year: 2027 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field).toHaveFocus();
  });

  it("tabbing out leaves the value unchanged (Req 7.4)", async () => {
    const user = userEvent.setup();
    const { field, onChange } = setupWithNeighbors({ month: 3, year: 2027 });
    await user.click(calendarButton());
    await user.keyboard("{ArrowRight}");
    await user.tab();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field.value).toBe("03/2027");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("MonthYearPicker controlled value (Req 2.6, 7.6)", () => {
  function Host({ start = null }: { start?: MY }) {
    const [v, setV] = useState<MY>(start);
    return (
      <>
        <button onClick={() => setV({ month: 2, year: 2030 })}>set</button>
        <button onClick={() => setV(null)}>reset</button>
        <MonthYearPicker
          label="Reference month"
          value={v}
          onChange={setV}
          now={NOW}
        />
      </>
    );
  }

  it("follows value changes from the parent", () => {
    render(<Host />);
    fireEvent.click(screen.getByText("set"));
    expect(
      (screen.getByLabelText("Reference month") as HTMLInputElement).value,
    ).toBe("02/2030");
  });

  it("clears the field when the parent sets value to null", () => {
    render(<Host start={{ month: 2, year: 2030 }} />);
    fireEvent.click(screen.getByText("reset"));
    expect(
      (screen.getByLabelText("Reference month") as HTMLInputElement).value,
    ).toBe("");
  });

  it("keeps an in-progress draft when the parent keeps the value null", async () => {
    const user = userEvent.setup();
    render(<Host />);
    const field = screen.getByLabelText("Reference month") as HTMLInputElement;
    await user.type(field, "03/20");
    expect(field.value).toBe("03/20");
  });

  it("keeps an uncontrolled draft", async () => {
    const user = userEvent.setup();
    const { field } = setup();
    await user.type(field, "02/2030");
    expect(field.value).toBe("02/2030");
  });
});
