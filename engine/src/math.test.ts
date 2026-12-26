import { describe, expect, it } from "vitest";
import { monthlyInterestPennies, roundHalfUp } from "./math.js";

/**
 * Smoke tests for the exact money-math helpers. The full engine unit and
 * property suites (including the BigInt interest reference model of
 * Property 5) land with task 2.2; these sanity checks pin the scaffolding.
 */

describe("roundHalfUp divides BigInt quotients half-up (Req 8.3)", () => {
  it("rounds exact quotients without adjustment", () => {
    expect(roundHalfUp(120n, 10n)).toBe(12);
    expect(roundHalfUp(0n, 7n)).toBe(0);
  });

  it("rounds remainders below one half down", () => {
    expect(roundHalfUp(4n, 10n)).toBe(0);
    expect(roundHalfUp(14n, 10n)).toBe(1);
  });

  it("rounds halves and above up", () => {
    expect(roundHalfUp(5n, 10n)).toBe(1);
    expect(roundHalfUp(15n, 10n)).toBe(2);
  });

  it("carries the sign of the numerator", () => {
    expect(roundHalfUp(-5n, 10n)).toBe(-1);
    expect(roundHalfUp(-4n, 10n)).toBe(0);
  });
});

describe("monthlyInterestPennies computes exact rounded interest (Req 8.3, 8.18)", () => {
  it("computes a servicer-style example: $3,000 at 5.125% for one month", () => {
    // $3,000 balance * 0.05125 / 12 = $12.8125 -> half-up -> $12.81 -> 1281 pennies.
    expect(monthlyInterestPennies(300_000, 51_250)).toBe(1281);
  });

  it("computes whole-penny interest exactly", () => {
    // $2,000 at 6%: $2,000 * 0.06 / 12 = $10.00 -> 1000 pennies.
    expect(monthlyInterestPennies(200_000, 60_000)).toBe(1000);
  });

  it("rounds sub-penny fractional interest half-up", () => {
    // 20 pennies * rate 200000 (20%) / 12,000,000 = 0.333 pennies -> 0.
    expect(monthlyInterestPennies(20, 200_000)).toBe(0);
    // 30 pennies at the same rate = 0.5 pennies -> rounds up to 1.
    expect(monthlyInterestPennies(30, 200_000)).toBe(1);
    // 45 pennies at the same rate = 0.75 pennies -> 1.
    expect(monthlyInterestPennies(45, 200_000)).toBe(1);
  });

  it("yields zero interest for a zero rate at any balance (Req 8.18)", () => {
    expect(monthlyInterestPennies(912_345_678, 0)).toBe(0);
  });
});
