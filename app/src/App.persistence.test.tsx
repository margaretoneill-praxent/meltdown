import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { STORAGE_KEY } from "./state/persistence";

beforeEach(() => {
  window.localStorage.clear();
});

const START_LABEL = "Start month for the new payment";
const NOW = () => new Date(2031, 3, 15);

function stored(): Record<string, unknown> | null {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

describe("App persistence wiring (Req 1.2, 1.3)", () => {
  it("saves every change to localStorage only (Req 1.3)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Current loan balance/), "1000");
    expect(stored()).toMatchObject({ balancePennies: 100000 });
  });

  it("restores saved inputs on mount (Req 1.2)", async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.type(screen.getByLabelText(/Loan name/), "Main house");
    await user.type(screen.getByLabelText(/Annual interest rate/), "5.125");
    first.unmount();

    render(<App />);
    expect(screen.getByLabelText(/Loan name/)).toHaveValue("Main house");
    expect(screen.getByLabelText(/Annual interest rate/)).toHaveValue("5.125%");
  });

  it("writes nothing on a fresh load with no saved inputs, even though the Start Month is prefilled (Req 2.6, 2.9)", () => {
    render(<App now={NOW} />);
    expect(screen.getByLabelText(START_LABEL)).toHaveValue("04/2031");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("prefills the Start Month with the injected current month and year (Req 2.9)", () => {
    render(<App now={NOW} />);
    expect(screen.getByLabelText(START_LABEL)).toHaveValue("04/2031");
  });

  it("restores a saved Start Month over the prefill (Req 1.2, 2.9)", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ startMonth: { month: 9, year: 2029 } }),
    );
    render(<App now={NOW} />);
    expect(screen.getByLabelText(START_LABEL)).toHaveValue("09/2029");
  });

  it("restores a Start Month saved under the legacy `reference` key (Req 1.2, 2.9)", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ reference: { month: 11, year: 2028 } }),
    );
    render(<App now={NOW} />);
    expect(screen.getByLabelText(START_LABEL)).toHaveValue("11/2028");
  });

  it("persists a changed Start Month (Req 1.3, 2.9)", async () => {
    const user = userEvent.setup();
    render(<App now={NOW} />);
    const field = screen.getByLabelText(START_LABEL);
    await user.clear(field);
    await user.type(field, "062030");
    expect(stored()).toMatchObject({ startMonth: { month: 6, year: 2030 } });
  });
  it("restores tab amounts held in storage (Req 1.2)", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ extraPrincipalPennies: 10000, lumpSumPennies: 5000 }),
    );
    render(<App />);
    expect(stored()).toMatchObject({
      extraPrincipalPennies: 10000,
      lumpSumPennies: 5000,
    });
  });

  it("never persists a loan name with five or more digits (Req 14.2)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Current loan balance/), "1000");
    await user.type(screen.getByLabelText(/Loan name/), "Acct 987654");
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain("987654");
  });

  it("keeps working when storage rejects writes (Req 1.5)", async () => {
    const user = userEvent.setup();
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      render(<App />);
      const balance = screen.getByLabelText(/Current loan balance/);
      await user.type(balance, "1000");
      expect(balance).toHaveValue("$1,000");
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});

describe("App Clear/Reset (Req 2.6)", () => {
  it("empties the fields and removes persisted inputs (Req 2.6)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Current loan balance/), "1000");
    await user.type(screen.getByLabelText(/Monthly escrow/), ".");
    expect(stored()).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /clear all inputs/i }));

    expect(screen.getByLabelText(/Current loan balance/)).toHaveValue("");
    expect(screen.getByLabelText(/Monthly escrow/)).toHaveValue("");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it.each([
    ["Extra Principal", "Extra principal per month", null],
    ["Lump Sum", "Lump sum amount", "Lump Sum"],
  ])(
    "clears an unparseable draft and a valid amount in the %s tool (Req 2.6, review W5)",
    async (_name, label, tab) => {
      const user = userEvent.setup();
      render(<App />);
      if (tab) await user.click(screen.getByRole("tab", { name: tab }));
      const field = screen.getByLabelText(new RegExp(label));

      await user.type(field, ".");
      expect(field).toHaveValue("$.");
      await user.click(
        screen.getByRole("button", { name: /clear all inputs/i }),
      );
      expect(screen.getByLabelText(new RegExp(label))).toHaveValue("");

      await user.type(screen.getByLabelText(new RegExp(label)), "250");
      expect(screen.getByLabelText(new RegExp(label))).toHaveValue("$250");
      await user.click(
        screen.getByRole("button", { name: /clear all inputs/i }),
      );
      expect(screen.getByLabelText(new RegExp(label))).toHaveValue("");
    },
  );

  it("restores the Start Month to the current month, not empty, and clears storage (Req 2.6, 2.9)", async () => {
    const user = userEvent.setup();
    render(<App now={NOW} />);
    const field = screen.getByLabelText(START_LABEL);
    await user.clear(field);
    await user.type(field, "062030");
    expect(field).toHaveValue("06/2030");
    expect(stored()).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /clear all inputs/i }));

    expect(screen.getByLabelText(START_LABEL)).toHaveValue("04/2031");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
