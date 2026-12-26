/**
 * Pure helpers for the masked `MM/YYYY` field: masking, formatting, parsing,
 * and caret mapping. (Req 7.1, 7.2, 7.6)
 */

export type MonthYear = { month: number; year: number };

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

const COMPLETE_PATTERN = /^(\d{1,2})\/(\d{4})$/;
const DIGITS_PATTERN = /^(\d{2})(\d{4})$/;

function inRange(month: number, year: number): boolean {
  return month >= 1 && month <= 12 && year >= MIN_YEAR && year <= MAX_YEAR;
}

/** Parses `mm/yyyy`, `m/yyyy`, or `mmyyyy`; null when incomplete, malformed, or out of range. */
export function parseMonthYear(text: string): MonthYear | null {
  const trimmed = text.trim();
  const match = COMPLETE_PATTERN.exec(trimmed) ?? DIGITS_PATTERN.exec(trimmed);
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  return inRange(month, year) ? { month, year } : null;
}

/** Formats as `MM/YYYY` with a zero-padded month. */
export function formatMonthYear({ month, year }: MonthYear): string {
  return `${String(month).padStart(2, "0")}/${year}`;
}

function digitsOf(text: string): string {
  return text.replace(/\D/g, "");
}

interface Masked {
  digits: string;
  /** A zero was inserted ahead of the typed digits (first digit 2 to 9, or `m/`). */
  padded: boolean;
}

function maskDigits(raw: string): Masked {
  let digits: string;
  const slash = raw.indexOf("/");
  const before = slash === -1 ? "" : digitsOf(raw.slice(0, slash));
  if (slash !== -1 && before.length === 1 && before !== "0") {
    digits = `0${before}${digitsOf(raw.slice(slash + 1))}`;
    return { digits: digits.slice(0, 6), padded: true };
  }
  digits = digitsOf(raw);
  const padded = /^[2-9]/.test(digits);
  if (padded) digits = `0${digits}`;
  return { digits: digits.slice(0, 6), padded };
}

function withSlash(digits: string): string {
  return digits.length < 2
    ? digits
    : `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/**
 * Masks typed or pasted text as `MM/YYYY`: digits only (at most six), the
 * slash inserted after the month, and a first digit 2 to 9 turned into `0N`.
 * Masking the output again changes nothing. (Req 7.2)
 */
export function maskMonthYear(raw: string): string {
  return withSlash(maskDigits(raw).digits);
}

export interface MonthYearLiveResult {
  text: string;
  caret: number;
}

/** Masks `raw` and maps `caret` by counting the digits to its left. (Req 7.2) */
export function maskMonthYearLive(
  raw: string,
  caret: number = raw.length,
): MonthYearLiveResult {
  const { digits, padded } = maskDigits(raw);
  const text = withSlash(digits);
  if (caret >= raw.length) return { text, caret: text.length };
  const before = digitsOf(raw.slice(0, caret)).length;
  const count = Math.min(
    before + (padded && before > 0 ? 1 : 0),
    digits.length,
  );
  const position = count < 2 ? count : count + 1;
  return { text, caret: Math.min(position, text.length) };
}
