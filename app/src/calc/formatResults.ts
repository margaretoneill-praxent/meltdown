/** Pure display formatters for the results area (Req 9.3, 10.3, 11.1). */

const MONTHS = [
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

/** Full English name for a 1-based calendar month. */
export function monthName(month: number): string {
  const name = MONTHS[month - 1];
  if (name === undefined) throw new RangeError(`Invalid month: ${month}`);
  return name;
}

/** "March 2041". */
export function formatMonthYear(month: number, year: number): string {
  return `${monthName(month)} ${year}`;
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** "2 years, 10 months"; omits a zero part. */
export function formatDuration(totalMonths: number): string {
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(plural(years, "year"));
  if (months > 0) parts.push(plural(months, "month"));
  return parts.join(", ");
}

/** "137 fewer payments", "1 fewer payment", or "No change" (Req 3.16). */
export function formatFewerPayments(count: number): string {
  if (count <= 0) return "No change";
  return plural(count, "fewer payment");
}

/** "11 years, 5 months" for the fewer-payments count, or null when there is no change (Req 3.16). */
export function formatFewerPaymentsDuration(count: number): string | null {
  return count <= 0 ? null : formatDuration(count);
}
