import type { ChartRow } from "./PayoffChart";

/**
 * Story fixtures: month-by-month amortization using integer pennies and
 * round-half-up interest, the same rule as the engine (Req 8.3). `ui` does not
 * depend on `@meltdown/engine`, so the stories carry this small mirror.
 */
export interface FixtureLoan {
  balancePennies: number;
  annualRatePercent: number;
  termMonths: number;
  startYear: number;
  startMonth: number;
  extraPennies?: number;
  lumpSumPennies?: number;
}

const MONTHS_PER_YEAR = 12;
const PERCENT = 100;

function paymentPennies(loan: FixtureLoan): number {
  const monthlyRate = loan.annualRatePercent / PERCENT / MONTHS_PER_YEAR;
  const factor = monthlyRate / (1 - (1 + monthlyRate) ** -loan.termMonths);
  return Math.round(loan.balancePennies * factor);
}

export function buildFixtureSchedule(loan: FixtureLoan): ChartRow[] {
  const monthlyRate = loan.annualRatePercent / PERCENT / MONTHS_PER_YEAR;
  const payment = paymentPennies(loan) + (loan.extraPennies ?? 0);
  const rows: ChartRow[] = [];
  let balance = loan.balancePennies - (loan.lumpSumPennies ?? 0);
  for (let i = 0; balance > 0 && i < loan.termMonths; i += 1) {
    const interest = Math.round(balance * monthlyRate);
    // The rounded payment can leave a few dollars at the end; the final
    // scheduled payment absorbs that residue, as a real servicer's does.
    const isFinalMonth = i === loan.termMonths - 1;
    const principal = isFinalMonth
      ? balance
      : Math.min(balance, payment - interest);
    balance -= principal;
    const index = loan.startMonth - 1 + i;
    rows.push({
      monthIndex: i + 1,
      calendarMonth: (index % MONTHS_PER_YEAR) + 1,
      calendarYear: loan.startYear + Math.floor(index / MONTHS_PER_YEAR),
      endBalancePennies: balance,
    });
  }
  return rows;
}

const DOLLAR = 100;

export const twentyYearLoan: FixtureLoan = {
  balancePennies: 240 * 1000 * DOLLAR,
  annualRatePercent: 6.5,
  termMonths: 240,
  startYear: 2026,
  startMonth: 3,
};

export const thirtyYearLoan: FixtureLoan = {
  balancePennies: 300 * 1000 * DOLLAR,
  annualRatePercent: 6.75,
  termMonths: 360,
  startYear: 2026,
  startMonth: 1,
};

export const shortLoan: FixtureLoan = {
  balancePennies: 18 * 1000 * DOLLAR,
  annualRatePercent: 7,
  termMonths: 36,
  startYear: 2026,
  startMonth: 6,
};
