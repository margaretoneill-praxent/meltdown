import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { App } from "./App";

describe("no outbound network requests (Req 1.1, 1.4)", () => {
  it("makes no fetch, XHR, or beacon calls across a full flow (Req 1.4)", async () => {
    localStorage.clear();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const xhrSpy = vi.spyOn(XMLHttpRequest.prototype, "open");
    const beaconSpy = vi.fn();
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: beaconSpy,
    });
    try {
      const user = userEvent.setup();
      render(<App />);
      await user.type(screen.getByLabelText(/current loan balance/i), "120000");
      await user.type(screen.getByLabelText(/annual interest rate/i), "6");
      await user.type(screen.getByLabelText(/^total monthly payment/i), "1000");
      await user.type(
        screen.getByLabelText(/extra principal per month/i),
        "100",
      );
      await user.click(screen.getByRole("button", { name: "Calculate" }));
      await screen.findByTestId("results-area");
      await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
      await user.type(screen.getByLabelText(/lump sum amount/i), "5000");
      await user.click(screen.getByRole("button", { name: "Calculate" }));
      await screen.findByTestId("results-area");
      await user.click(
        screen.getByRole("button", { name: /clear all inputs/i }),
      );
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(xhrSpy).not.toHaveBeenCalled();
      expect(beaconSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      xhrSpy.mockRestore();
      Reflect.deleteProperty(navigator, "sendBeacon");
    }
  });
});
