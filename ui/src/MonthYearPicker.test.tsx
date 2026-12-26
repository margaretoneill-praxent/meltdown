import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fc from "fast-check";
import { MonthYearPicker, parseMonthYear } from "./MonthYearPicker";

type MY = { month: number; year: number } | null;

function setup(initial?: MY) {
  const onChange = vi.fn<(v: MY) => void>();
  render(
    <MonthYearPicker
      label="Reference month"
      value={initial}
      onChange={onChange}
    />,
  );
  const native = screen.getByLabelText("Reference month") as HTMLInputElement;
  const typed = screen.getByLabelText(/or type mm\/yyyy/i) as HTMLInputElement;
  return { onChange, native, typed };
}

describe("parseMonthYear (Req 7.2, 7.3, 7.4)", () => {
  it("accepts mm/yyyy and m/yyyy", () => {
    expect(parseMonthYear("03/2026")).toEqual({ month: 3, year: 2026 });
    expect(parseMonthYear("3/2026")).toEqual({ month: 3, year: 2026 });
    expect(parseMonthYear(" 12/1900 ")).toEqual({ month: 12, year: 1900 });
    expect(parseMonthYear("1/2200")).toEqual({ month: 1, year: 2200 });
  });

  it("rejects out-of-range and malformed text", () => {
    for (const bad of [
      "",
      "13/2026",
      "0/2026",
      "00/2026",
      "3/26",
      "3/1899",
      "3/2201",
      "3-2026",
      "ab/cdef",
      "3/20266",
      "003/2026",
    ]) {
      expect(parseMonthYear(bad)).toBeNull();
    }
  });

  it("round-trips every valid month and year (Req 7.4)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1900, max: 2200 }),
        (month, year) => {
          const text = `${String(month).padStart(2, "0")}/${year}`;
          expect(parseMonthYear(text)).toEqual({ month, year });
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("MonthYearPicker native control (Req 7.1)", () => {
  it("renders a labeled native input of type month", () => {
    const { native } = setup();
    expect(native.type).toBe("month");
    expect(screen.getByText("Reference month").tagName).toBe("LABEL");
  });

  it("emits a month/year object when a month is selected (Req 7.4)", () => {
    const { native, onChange } = setup();
    fireEvent.change(native, { target: { value: "2026-03" } });
    expect(onChange).toHaveBeenLastCalledWith({ month: 3, year: 2026 });
  });

  it("emits null without an error when the native value is cleared", () => {
    const { native, onChange } = setup({ month: 3, year: 2026 });
    fireEvent.change(native, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows the supplied value in both controls", () => {
    const { native, typed } = setup({ month: 7, year: 2031 });
    expect(native.value).toBe("2031-07");
    expect(typed.value).toBe("07/2031");
  });
});

describe("MonthYearPicker typed entry (Req 7.2, 7.4)", () => {
  it("treats typed mm/yyyy like a native selection and syncs the native control", async () => {
    const user = userEvent.setup();
    const { native, typed, onChange } = setup();
    await user.type(typed, "03/2026");
    expect(onChange).toHaveBeenLastCalledWith({ month: 3, year: 2026 });
    expect(native.value).toBe("2026-03");
  });

  it("accepts m/yyyy", async () => {
    const user = userEvent.setup();
    const { typed, onChange } = setup();
    await user.type(typed, "3/2026");
    expect(onChange).toHaveBeenLastCalledWith({ month: 3, year: 2026 });
  });

  it("syncs the typed control when the native control changes", () => {
    const { native, typed } = setup();
    fireEvent.change(native, { target: { value: "2027-11" } });
    expect(typed.value).toBe("11/2027");
  });
});

describe("MonthYearPicker error state (Req 7.3)", () => {
  it("flags an invalid typed entry, links the message, and emits null", async () => {
    const user = userEvent.setup();
    const { typed, native, onChange } = setup();
    await user.type(typed, "13/2026");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(typed).toHaveAttribute("aria-invalid", "true");
    expect(native).toHaveAttribute("aria-invalid", "true");
    const list = screen.getByRole("list");
    expect(list).toHaveTextContent(/month/i);
    expect(typed.getAttribute("aria-describedby")).toBe(list.id);
    expect(native.getAttribute("aria-describedby")).toBe(list.id);
  });

  it("rejects years outside 1900 to 2200", async () => {
    const user = userEvent.setup();
    const { typed, onChange } = setup();
    await user.type(typed, "03/2300");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("list")).toBeInTheDocument();
  });

  it("clears the error once the entry becomes valid", async () => {
    const user = userEvent.setup();
    const { typed, onChange } = setup();
    await user.type(typed, "13/2026");
    await user.clear(typed);
    await user.type(typed, "12/2026");
    expect(screen.queryByRole("list")).toBeNull();
    expect(typed).not.toHaveAttribute("aria-invalid", "true");
    expect(onChange).toHaveBeenLastCalledWith({ month: 12, year: 2026 });
  });

  it("clears the error when a month is picked natively", async () => {
    const user = userEvent.setup();
    const { typed, native } = setup();
    await user.type(typed, "99/2026");
    fireEvent.change(native, { target: { value: "2026-05" } });
    expect(screen.queryByRole("list")).toBeNull();
    expect(typed.value).toBe("05/2026");
  });

  it("does not flag an empty typed entry", async () => {
    const user = userEvent.setup();
    const { typed, onChange } = setup();
    await user.type(typed, "3");
    await user.clear(typed);
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("MonthYearPicker controlled value (Req 7.4)", () => {
  it("follows value changes from the parent", () => {
    function Host() {
      const [v, setV] = useState<MY>(null);
      return (
        <>
          <button onClick={() => setV({ month: 2, year: 2030 })}>set</button>
          <MonthYearPicker label="Reference month" value={v} onChange={setV} />
        </>
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByText("set"));
    expect(
      (screen.getByLabelText("Reference month") as HTMLInputElement).value,
    ).toBe("2030-02");
    expect(
      (screen.getByLabelText(/or type mm\/yyyy/i) as HTMLInputElement).value,
    ).toBe("02/2030");
  });
});

describe("MonthYearPicker controlled reset (Req 2.6, 7.4)", () => {
  function Host() {
    const [v, setV] = useState<MY>({ month: 2, year: 2030 });
    return (
      <>
        <button onClick={() => setV(null)}>reset</button>
        <MonthYearPicker label="Reference month" value={v} onChange={setV} />
      </>
    );
  }
  it("clears both controls when the parent sets value to null", () => {
    render(<Host />);
    fireEvent.click(screen.getByText("reset"));
    expect(
      (screen.getByLabelText("Reference month") as HTMLInputElement).value,
    ).toBe("");
    expect(
      (screen.getByLabelText(/or type mm\/yyyy/i) as HTMLInputElement).value,
    ).toBe("");
  });
  it("keeps an in-progress typed draft when uncontrolled", async () => {
    const user = userEvent.setup();
    const { typed } = setup();
    await user.type(typed, "02/2030");
    expect(typed.value).toBe("02/2030");
  });
});
