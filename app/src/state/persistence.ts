import { initialState } from "./mortgageInputs";
import type { MortgageInputs, StartMonth } from "./mortgageInputs";

/** The single localStorage key holding the scrubbed inputs payload (Req 1.3). */
export const STORAGE_KEY = "meltdown:inputs";

const MAX_RATE_SCALED = 300000; // 30% (Req 6.3)
const MIN_TERM_MONTHS = 1;
const MAX_TERM_MONTHS = 600;
const MAX_LOAN_NAME_LENGTH = 100;
const MIN_YEAR = 1900;
const MAX_YEAR = 3000;

const MONEY_FIELDS = [
  "balancePennies",
  "totalPaymentPennies",
  "escrowPennies",
  "pmiPennies",
  "originalHomeValuePennies",
  "extraPrincipalPennies",
  "lumpSumPennies",
] as const;

/** True when the text holds a run of five or more digits (Req 14.2). */
export function hasAccountNumberLikeDigits(text: string): boolean {
  return /\d{5,}/.test(text);
}

function isMoney(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isStartMonth(value: unknown): value is StartMonth {
  if (typeof value !== "object" || value === null) return false;
  const { month, year } = value as Record<string, unknown>;
  return (
    typeof month === "number" &&
    typeof year === "number" &&
    Number.isInteger(month) &&
    Number.isInteger(year) &&
    month >= 1 &&
    month <= 12 &&
    year >= MIN_YEAR &&
    year <= MAX_YEAR
  );
}

/**
 * Whitelists the persistable fields (Req 14.1, 14.3). A loan name with an
 * account-number-like digit run is omitted (Req 14.2). Null and invalid values
 * are kept as `null` so the payload shape stays stable.
 */
export function scrubForStorage(
  inputs: MortgageInputs,
): Partial<MortgageInputs> {
  const out: Partial<MortgageInputs> = {};
  for (const key of Object.keys(initialState) as (keyof MortgageInputs)[]) {
    if (key === "loanName") {
      const name = inputs.loanName;
      if (typeof name === "string" && !hasAccountNumberLikeDigits(name)) {
        out.loanName = name.slice(0, MAX_LOAN_NAME_LENGTH);
      }
    } else if (key === "startMonth") {
      out.startMonth = isStartMonth(inputs.startMonth)
        ? { month: inputs.startMonth.month, year: inputs.startMonth.year }
        : null;
    } else {
      (out as Record<string, unknown>)[key] = inputs[key] ?? null;
    }
  }
  return out;
}

/** Field-by-field validation of untrusted parsed JSON (Req 1.2, 14.3). */
function validate(raw: unknown): Partial<MortgageInputs> {
  const result: Partial<MortgageInputs> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return result;
  }
  const data = raw as Record<string, unknown>;

  if (
    typeof data.loanName === "string" &&
    data.loanName.length <= MAX_LOAN_NAME_LENGTH &&
    !hasAccountNumberLikeDigits(data.loanName)
  ) {
    result.loanName = data.loanName;
  }
  for (const field of MONEY_FIELDS) {
    if (isMoney(data[field])) result[field] = data[field];
  }
  const rate = data.ratePercentScaled;
  if (isMoney(rate) && rate <= MAX_RATE_SCALED) {
    result.ratePercentScaled = rate;
  }
  const term = data.loanTermMonths;
  if (
    typeof term === "number" &&
    Number.isInteger(term) &&
    term >= MIN_TERM_MONTHS &&
    term <= MAX_TERM_MONTHS
  ) {
    result.loanTermMonths = term;
  }
  // `reference` is the legacy key for the Start Month; `startMonth` wins (Req 2.9).
  const savedStart = isStartMonth(data.startMonth)
    ? data.startMonth
    : isStartMonth(data.reference)
      ? data.reference
      : null;
  if (savedStart) {
    result.startMonth = { month: savedStart.month, year: savedStart.year };
  }
  return result;
}

/** Resolves the default storage; a throwing getter or absence yields null. */
function defaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? (window.localStorage ?? null) : null;
  } catch {
    return null;
  }
}

/** Reads and validates saved inputs. Never throws (Req 1.5). */
export function loadInputs(
  storage: Storage | null = defaultStorage(),
): Partial<MortgageInputs> | null {
  try {
    if (!storage) return null;
    const text = storage.getItem(STORAGE_KEY);
    if (text === null) return null;
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null;
    }
    return validate(parsed);
  } catch {
    return null;
  }
}

/** Writes the scrubbed payload to localStorage only. Never throws (Req 1.5). */
export function saveInputs(
  inputs: MortgageInputs,
  storage: Storage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(scrubForStorage(inputs)));
  } catch {
    // Quota or private-mode failure: continue without persistence (Req 1.5).
  }
}

/** Removes the persisted payload. Never throws (Req 1.5, 2.6). */
export function clearInputs(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Silent by design (Req 1.5).
  }
}
