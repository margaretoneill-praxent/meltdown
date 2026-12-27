/**
 * Shared helpers for the E2E suite. Expected figures come from calling the
 * engine directly with the same inputs the test types into the page, so no
 * number is hard-coded (Req 16.8).
 */
import { buildSchedule } from "@meltdown/engine";
import type { EngineInput, EngineOkResult } from "@meltdown/engine";
import type { Page } from "@playwright/test";
import {
  formatFewerPayments,
  formatFewerPaymentsDuration,
  formatMonthYear,
} from "../src/calc/formatResults";

export const STORAGE_KEY = "meltdown:inputs";

/** Dollar-and-percent values typed into the page. */
export interface Scenario {
  balance: number;
  ratePercent: number;
  total: number;
  escrow?: number;
  pmi?: number;
  homeValue?: number;
  loanTermMonths?: number;
  refMonth: number;
  refYear: number;
}

/** Balance over 80% of home value, with escrow and PMI inside the total. */
export const BASE: Scenario = {
  balance: 250000,
  ratePercent: 6.5,
  total: 2000,
  escrow: 300,
  pmi: 100,
  homeValue: 300000,
  refMonth: 1,
  refYear: 2025,
};

/**
 * Same as BASE but with no home value and no loan term, so PMI is charged on
 * every scheduled payment (Req 8.13) and PMI Avoided is above zero.
 */
export const NO_HOME_VALUE: Scenario = { ...BASE, homeValue: undefined };

export function usd(pennies: number): string {
  const cents = pennies % 100;
  const dollars = (pennies - cents) / 100;
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${grouped}.${String(cents).padStart(2, "0")}`;
}

/** Engine input the app should build from the scenario (Req 8.2). */
export function engineInputFor(
  s: Scenario,
  tool: "extra" | "lump",
  amountDollars: number,
): EngineInput {
  const input: EngineInput = {
    balancePennies: s.balance * 100,
    piPaymentPennies: (s.total - (s.escrow ?? 0) - (s.pmi ?? 0)) * 100,
    rateTenThousandths: Math.round(s.ratePercent * 10000),
    referenceMonth: s.refMonth,
    referenceYear: s.refYear,
  };
  if (s.escrow !== undefined) input.escrowPennies = s.escrow * 100;
  if (s.pmi !== undefined) input.pmiPennies = s.pmi * 100;
  if (s.homeValue !== undefined) {
    input.originalHomeValuePennies = s.homeValue * 100;
  }
  if (s.loanTermMonths !== undefined) input.loanTermMonths = s.loanTermMonths;
  if (tool === "extra") input.extraPrincipalPennies = amountDollars * 100;
  else input.lumpSumPennies = amountDollars * 100;
  return input;
}

export function expectedResult(
  s: Scenario,
  tool: "extra" | "lump",
  amountDollars: number,
): EngineOkResult {
  const result = buildSchedule(engineInputFor(s, tool, amountDollars));
  if (!result.ok) throw new Error(`Engine error ${result.error}`);
  return result;
}

export { formatFewerPayments, formatFewerPaymentsDuration, formatMonthYear };

/** Accessible label of the Start Month field (Req 2.9). */
export const START_MONTH_LABEL = "Start month for the new payment";

/** Fills the shared inputs panel from a scenario. */
export async function fillShared(page: Page, s: Scenario): Promise<void> {
  await page.getByLabel(/Current loan balance/).fill(String(s.balance));
  await page.getByLabel(/Annual interest rate/).fill(String(s.ratePercent));
  await page.getByLabel(/Total monthly payment/).fill(String(s.total));
  if (s.escrow !== undefined) {
    await page.getByLabel(/Monthly escrow/).fill(String(s.escrow));
  }
  if (s.pmi !== undefined) {
    await page.getByLabel(/Monthly PMI/).fill(String(s.pmi));
  }
  if (s.homeValue !== undefined) {
    await page.getByLabel(/Original home value/).fill(String(s.homeValue));
  }
  if (s.loanTermMonths !== undefined) {
    await page.getByLabel(/Loan term in months/).fill(String(s.loanTermMonths));
  }
  await page
    .getByLabel(START_MONTH_LABEL, { exact: true })
    .fill(`${String(s.refMonth).padStart(2, "0")}/${String(s.refYear)}`);
}

export async function fillExtra(page: Page, dollars: number): Promise<void> {
  await page.getByLabel("Extra principal per month").fill(String(dollars));
}

export async function fillLump(page: Page, dollars: number): Promise<void> {
  await page.getByLabel(/Lump sum amount/).fill(String(dollars));
}

export async function calculate(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Calculate" }).click();
}
