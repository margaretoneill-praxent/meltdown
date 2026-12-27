import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";

beforeEach(() => {
  window.localStorage.clear();
});

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Current loan balance/), "1200");
  await user.type(screen.getByLabelText(/Annual interest rate/), "12");
  await user.type(screen.getByLabelText(/^Total monthly payment/), "400");
}

describe("App tabbed tools (Req 2.3, 2.4)", () => {
  it("shows exactly two tabs, Extra Principal and Lump Sum (Req 2.3)", () => {
    render(<App />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Extra Principal",
      "Lump Sum",
    ]);
  });

  it("shows only the active tab's tool and keeps the shared panel (Req 2.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByLabelText(/Extra principal per month/i)).toBeVisible();
    expect(screen.queryByLabelText(/Lump sum amount/i)).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    expect(screen.getByLabelText(/Lump sum amount/i)).toBeVisible();
    expect(screen.queryByLabelText(/Extra principal per month/i)).toBeNull();
    expect(screen.getByLabelText(/Current loan balance/)).toBeVisible();
  });

  it("preserves each tool's amount across tab switches (Req 2.7)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Extra principal per month/i), "100");
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    await user.type(screen.getByLabelText(/Lump sum amount/i), "2500");
    await user.click(screen.getByRole("tab", { name: "Extra Principal" }));
    expect(screen.getByLabelText(/Extra principal per month/i)).toHaveValue(
      "$100.00",
    );
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    expect(screen.getByLabelText(/Lump sum amount/i)).toHaveValue("$2,500.00");
  });

  it("rejects a minus sign typed into a tool amount (Req 9.1, 10.1)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByLabelText(/Extra principal per month/i);
    await user.type(input, "-50");
    expect(input).toHaveValue("$50");
  });
});

describe("App Calculate (Req 9.4, 9.5, 2.8)", () => {
  it("shows an empty-state prompt before the first Calculate (Req 2.8)", () => {
    render(<App />);
    expect(screen.getByText(/enter your mortgage details/i)).toBeVisible();
  });

  it("keeps Calculate enabled with empty inputs (Req 9.5)", () => {
    render(<App />);
    const button = screen.getByRole("button", { name: "Calculate" });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("warns with the specific problems when inputs are missing (Req 9.4, 9.5)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const tool = screen.getByRole("tabpanel");
    expect(
      within(tool).getByText(/^Please correct the required inputs/),
    ).toBeVisible();
    expect(within(tool).getByText(/loan balance/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled();
    expect(screen.queryByText(/enter your mortgage details/i)).toBeNull();
  });

  it("warns when escrow plus PMI reach the total payment (Req 8.2, 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.type(screen.getByLabelText(/Monthly escrow/), "400");
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByText(/escrow plus PMI/i)).toBeVisible();
  });

  it("shows a friendly message for an insufficient payment (Req 8.10)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Current loan balance/), "100000");
    await user.type(screen.getByLabelText(/Annual interest rate/), "12");
    await user.type(screen.getByLabelText(/^Total monthly payment/), "100");
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(
      screen.getByText(/doesn't cover the monthly interest/i),
    ).toBeVisible();
  });

  it("calculates Extra Principal against a hand-computed fixture (Req 9.2, 9.3)", async () => {
    // $1,200 at 12%, $400 P&I. Baseline: 4 payments, $24.56 interest.
    // With $100 extra: 3 payments, $21.31 interest => $3.25 saved, 1 fewer.
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.type(screen.getByLabelText(/Extra principal per month/i), "100");
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const results = screen.getByTestId("results-area");
    expect(within(results).getByTestId("interest-saved")).toHaveTextContent(
      "$3.25",
    );
    expect(within(results).getByTestId("fewer-payments")).toHaveTextContent(
      "1",
    );
    expect(screen.queryByText(/enter your mortgage details/i)).toBeNull();
  });

  it("falls back to the current month when the Start Month is emptied (Req 2.9)", async () => {
    const user = userEvent.setup();
    render(<App now={() => new Date(2031, 3, 15)} />);
    await fillValid(user);
    await user.clear(screen.getByLabelText("Start month for the new payment"));
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    // Baseline pays off in 4 payments, the first in the injected month (Apr 2031).
    expect(screen.getByTestId("payoff-date")).toHaveTextContent(
      "Payoff: July 2031",
    );
  });
  it("counts the payoff date from the prefilled current month (Req 2.9)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const now = new Date();
    // Baseline pays off in 4 payments, the first falling in the reference month.
    const payoff = new Date(now.getFullYear(), now.getMonth() + 3, 1);
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    expect(screen.getByTestId("payoff-date")).toHaveTextContent(
      `Payoff: ${months[payoff.getMonth()]} ${payoff.getFullYear()}`,
    );
  });

  it("calculates the Lump Sum tool (Req 10.3)", async () => {
    // $800 lump on $1,200 at 12%, $400 P&I: payment 1 has $12.00 interest and
    // leaves $12.00; payment 2 adds $0.12 interest and closes. 2 payments,
    // $12.12 interest => $24.56 - $12.12 = $12.44 saved, 2 fewer payments.
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    await user.type(screen.getByLabelText(/Lump sum amount/i), "800");
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByTestId("fewer-payments")).toHaveTextContent("2");
    expect(screen.getByTestId("interest-saved")).toHaveTextContent("$12.44");
  });

  it("clears results when an input changes (Req 2.8)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByTestId("results-area")).toBeVisible();
    await user.type(screen.getByLabelText(/Current loan balance/), "1");
    expect(screen.queryByTestId("results-area")).toBeNull();
    expect(screen.getByText(/enter your mortgage details/i)).toBeVisible();
  });

  it("clears results when the active tab changes (Req 2.8)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    expect(screen.queryByTestId("results-area")).toBeNull();
    expect(screen.getByText(/enter your mortgage details/i)).toBeVisible();
  });

  it("clears results and the warning on Clear all inputs (Req 2.6, 2.8)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    await user.click(screen.getByRole("button", { name: /clear all inputs/i }));
    expect(screen.queryByTestId("results-area")).toBeNull();
    expect(screen.getByText(/enter your mortgage details/i)).toBeVisible();
  });
});

describe("App results live region (Req 3.10)", () => {
  it("is mounted before Calculate and announces the summary after (Req 3.10, 9.2)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const live = screen.getByTestId("results-live");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("");
    await fillValid(user);
    await user.type(screen.getByLabelText(/Extra principal per month/i), "100");
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByTestId("results-live")).toBe(live);
    expect(live).toHaveTextContent(
      /With \$100\.00 extra each month you save \$3\.25 in interest and pay off in \w+ \d{4}\./,
    );
  });

  it("announces validation warnings through an alert region (Req 3.10, 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Please correct the required inputs/,
    );
  });
});

describe("App moves focus to the warning after Calculate (Req 9.4)", () => {
  const warning = () => within(screen.getByRole("tabpanel")).getByRole("alert");

  it("focuses the warning when Calculate finds a required input empty (Req 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(warning()).toHaveFocus();
    expect(warning()).toHaveTextContent(/^Please correct the required inputs/);
    expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled();
  });

  it("does the same on the Lump Sum tab (Req 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(warning()).toHaveFocus();
    expect(warning()).toHaveTextContent(/^Please correct the required inputs/);
  });

  it("does not steal focus while the user types afterwards (Req 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    const balance = screen.getByLabelText(/Current loan balance/);
    await user.click(balance);
    await user.type(balance, "12");
    expect(balance).toHaveFocus();
  });

  it("leaves focus on Calculate after a valid calculation (Req 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await fillValid(user);
    const button = screen.getByRole("button", { name: "Calculate" });
    await user.click(button);
    expect(button).toHaveFocus();
  });

  it("refocuses the warning on a second invalid Calculate (Req 9.4)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const button = screen.getByRole("button", { name: "Calculate" });
    await user.click(button);
    expect(warning()).toHaveFocus();
    await user.click(button);
    expect(warning()).toHaveFocus();
  });

  it("is focusable by script but not in the Tab order (Req 9.4)", () => {
    render(<App />);
    expect(warning()).toHaveAttribute("tabindex", "-1");
  });
});
