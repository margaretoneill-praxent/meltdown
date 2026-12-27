import {
  STORAGE_KEY,
  clearInputs,
  hasAccountNumberLikeDigits,
  loadInputs,
  saveInputs,
  scrubForStorage,
} from "./persistence";
import { initialState } from "./mortgageInputs";
import type { MortgageInputs } from "./mortgageInputs";

/** A real in-memory Storage implementation. */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

/** A real Storage whose every operation throws, like private mode or a full quota. */
class ThrowingStorage implements Storage {
  get length(): number {
    throw new DOMException("denied", "SecurityError");
  }
  clear(): void {
    throw new DOMException("denied", "SecurityError");
  }
  getItem(): string | null {
    throw new DOMException("denied", "SecurityError");
  }
  key(): string | null {
    throw new DOMException("denied", "SecurityError");
  }
  removeItem(): void {
    throw new DOMException("denied", "SecurityError");
  }
  setItem(): void {
    throw new DOMException("full", "QuotaExceededError");
  }
}

const full: MortgageInputs = {
  loanName: "Main house",
  balancePennies: 25000000,
  totalPaymentPennies: 180050,
  escrowPennies: 30000,
  pmiPennies: 7500,
  ratePercentScaled: 51250,
  originalHomeValuePennies: 30000000,
  loanTermMonths: 360,
  startMonth: { month: 3, year: 2026 },
  extraPrincipalPennies: 10000,
  lumpSumPennies: 500000,
};

describe("persistence round trip (Req 1.2, 1.3)", () => {
  it("restores what was saved, including both tab amounts (Req 1.2, 1.3)", () => {
    const storage = new MemoryStorage();
    saveInputs(full, storage);
    expect(loadInputs(storage)).toEqual(full);
  });

  it("returns null when nothing is stored (Req 1.2)", () => {
    expect(loadInputs(new MemoryStorage())).toBeNull();
  });

  it("uses a single storage key (Req 1.3)", () => {
    const storage = new MemoryStorage();
    saveInputs(full, storage);
    expect(storage.length).toBe(1);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("clearInputs removes the persisted payload (Req 2.6)", () => {
    const storage = new MemoryStorage();
    saveInputs(full, storage);
    clearInputs(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadInputs(storage)).toBeNull();
  });
});

describe("storage failures are silent (Req 1.5)", () => {
  it("does not throw when every storage call throws (Req 1.5)", () => {
    const storage = new ThrowingStorage();
    expect(() => saveInputs(full, storage)).not.toThrow();
    expect(() => clearInputs(storage)).not.toThrow();
    expect(loadInputs(storage)).toBeNull();
  });

  it("returns null for malformed JSON (Req 1.5)", () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadInputs(storage)).toBeNull();
  });

  it("returns null for JSON that is not an object (Req 1.5)", () => {
    const storage = new MemoryStorage();
    for (const raw of ["null", "42", '"text"', "[1,2]"]) {
      storage.setItem(STORAGE_KEY, raw);
      expect(loadInputs(storage)).toBeNull();
    }
  });

  it("does not throw when localStorage is missing or its getter throws (Req 1.5)", () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
    try {
      expect(() => saveInputs(full)).not.toThrow();
      expect(() => clearInputs()).not.toThrow();
      expect(loadInputs()).toBeNull();
    } finally {
      if (original) Object.defineProperty(window, "localStorage", original);
    }
  });
});

describe("loaded payload is validated field by field (Req 1.2, 14.3)", () => {
  function loadRaw(payload: unknown) {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return loadInputs(storage);
  }

  it("drops fields with the wrong type and keeps valid ones (Req 1.2)", () => {
    const loaded = loadRaw({
      loanName: 42,
      balancePennies: "250000",
      totalPaymentPennies: 180050,
      loanTermMonths: "360",
      startMonth: "03/2026",
    });
    expect(loaded).toEqual({ totalPaymentPennies: 180050 });
  });

  it("drops negative, fractional, and unsafe money values (Req 1.2)", () => {
    const loaded = loadRaw({
      balancePennies: -1,
      totalPaymentPennies: 10.5,
      escrowPennies: Number.MAX_SAFE_INTEGER + 2,
      pmiPennies: 7500,
    });
    expect(loaded).toEqual({ pmiPennies: 7500 });
  });

  it("drops out-of-range rate, term, and Start Month values (Req 1.2)", () => {
    const loaded = loadRaw({
      ratePercentScaled: 300001,
      loanTermMonths: 601,
      startMonth: { month: 13, year: 2026 },
    });
    expect(loaded).toEqual({});
  });
  it("loads a previously saved legacy `reference` key as the Start Month (Req 1.2, 2.9)", () => {
    const loaded = loadRaw({ reference: { month: 7, year: 2028 } });
    expect(loaded).toEqual({ startMonth: { month: 7, year: 2028 } });
  });
  it("prefers `startMonth` over a legacy `reference` key (Req 2.9)", () => {
    const loaded = loadRaw({
      startMonth: { month: 2, year: 2031 },
      reference: { month: 7, year: 2028 },
    });
    expect(loaded).toEqual({ startMonth: { month: 2, year: 2031 } });
  });
  it("saves the Start Month under `startMonth`, not the legacy key (Req 2.9, 14.3)", () => {
    const storage = new MemoryStorage();
    saveInputs(full, storage);
    const payload = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    expect(payload.startMonth).toEqual({ month: 3, year: 2026 });
    expect(payload).not.toHaveProperty("reference");
  });

  it("drops unknown fields (Req 14.3)", () => {
    const loaded = loadRaw({ pmiPennies: 7500, ssn: "x", result: { a: 1 } });
    expect(loaded).toEqual({ pmiPennies: 7500 });
  });

  it("drops a stored loan name containing an account-number-like digit run (Req 14.2)", () => {
    expect(loadRaw({ loanName: "Acct 12345" })).toEqual({});
  });
});

describe("hasAccountNumberLikeDigits (Req 14.2)", () => {
  it("is true for five or more consecutive digits", () => {
    expect(hasAccountNumberLikeDigits("12345")).toBe(true);
    expect(hasAccountNumberLikeDigits("loan 0000000 x")).toBe(true);
  });

  it("is false for short or separated digit runs", () => {
    expect(hasAccountNumberLikeDigits("1234")).toBe(false);
    expect(hasAccountNumberLikeDigits("12 34 5")).toBe(false);
    expect(hasAccountNumberLikeDigits("Main house")).toBe(false);
    expect(hasAccountNumberLikeDigits("")).toBe(false);
  });
});

describe("scrubForStorage (Req 14.1, 14.2, 14.3)", () => {
  it("keeps exactly the whitelisted input fields (Req 14.3)", () => {
    expect(scrubForStorage(full)).toEqual(full);
  });

  it("omits a loan name with five or more consecutive digits (Req 14.2)", () => {
    const scrubbed = scrubForStorage({ ...full, loanName: "Acct 123456789" });
    expect(scrubbed).not.toHaveProperty("loanName");
    expect(JSON.stringify(scrubbed)).not.toContain("123456789");
  });

  it("never writes a digit-run loan name to storage (Req 14.2)", () => {
    const storage = new MemoryStorage();
    saveInputs({ ...full, loanName: "12345" }, storage);
    expect(storage.getItem(STORAGE_KEY)).not.toContain("12345");
    expect(loadInputs(storage)?.loanName).toBeUndefined();
  });

  it("excludes extra and derived fields passed in (Req 14.3)", () => {
    const polluted = {
      ...full,
      interestSavedPennies: 123,
      payoffMonth: 5,
      schedule: [{ monthIndex: 1 }],
      contactNote: "synthetic-extra-field",
    } as MortgageInputs;
    const scrubbed = scrubForStorage(polluted);
    expect(Object.keys(scrubbed).sort()).toEqual(
      Object.keys(initialState).sort(),
    );
    const storage = new MemoryStorage();
    saveInputs(polluted, storage);
    const raw = storage.getItem(STORAGE_KEY) ?? "";
    for (const leaked of [
      "interestSaved",
      "payoffMonth",
      "schedule",
      "contactNote",
    ]) {
      expect(raw).not.toContain(leaked);
    }
  });
});
